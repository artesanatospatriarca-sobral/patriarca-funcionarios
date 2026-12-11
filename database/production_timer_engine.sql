begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
CREATE OR REPLACE FUNCTION private.timer_action(p_action text, p_session uuid, p_employee uuid, p_service uuid, p_quantity integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); t timestamptz; s public.production_sessions%rowtype; r public.service_rates%rowtype; h numeric; secs numeric; sid uuid; eid uuid; m date;
begin
if u is null or not exists(select 1 from public.app_users where id=u and role in ('admin','gestor')) then raise exception 'Acesso negado'; end if;
if p_action='start' then eid:=p_employee; else select employee_id into eid from public.production_sessions where id=p_session; end if;
if eid is null then raise exception 'Funcionário ou atividade inválida'; end if;
perform pg_advisory_xact_lock(hashtextextended(eid::text,0));
t:=clock_timestamp();
if p_action='start' then
if not exists(select 1 from public.employees where id=eid and active) or not exists(select 1 from public.services where id=p_service and active) then raise exception 'Funcionário ou serviço inativo'; end if;
select * into r from public.service_rates where service_id=p_service and effective_at<=t order by effective_at desc limit 1;
select hourly_cost into h from public.cost_settings where id=true;
if r.id is null or h is null then raise exception 'Configure a meta e o custo antes de iniciar'; end if;
insert into public.production_sessions(employee_id,service_id,created_by,started_at) values(eid,p_service,u,t) returning id into sid;
insert into public.production_intervals(session_id,started_at) values(sid,t);
insert into public.production_results(session_id,target_per_hour,hourly_cost,bonus_positive,bonus_negative) values(sid,r.target_per_hour,h,r.bonus_positive,r.bonus_negative);
else
select * into s from public.production_sessions where id=p_session for update;
if s.id is null or s.status='finished' then raise exception 'Atividade encerrada ou inexistente'; end if;
sid:=s.id;
if p_action='pause' and s.status='running' then
update public.production_intervals set ended_at=t where session_id=sid and ended_at is null;
update public.production_sessions set status='paused' where id=sid;
elsif p_action='resume' and s.status='paused' then
if not exists(select 1 from public.employees where id=eid and active) then raise exception 'Funcionário inativo'; end if;
update public.production_sessions set status='running' where id=sid;
insert into public.production_intervals(session_id,started_at) values(sid,t);
elsif p_action='finish' and p_quantity is not null and p_quantity>=0 then
m:=date_trunc('month',t at time zone 'America/Fortaleza')::date;
perform pg_advisory_xact_lock(hashtextextended(m::text,1));
if exists(select 1 from public.monthly_closings where month=m and status<>'open') then raise exception 'Período fechado'; end if;
update public.production_intervals set ended_at=t where session_id=sid and ended_at is null;
select coalesce(sum(extract(epoch from ended_at-started_at)),0) into secs from public.production_intervals where session_id=sid;
if secs<=0 then raise exception 'Tempo inválido'; end if;
update public.production_sessions set status='finished',finished_at=t,quantity=p_quantity where id=sid;
update public.production_results set effective_seconds=secs,bonus_amount=round((p_quantity-secs*target_per_hour/3600)*case when p_quantity>=secs*target_per_hour/3600 then bonus_positive else bonus_negative end,2) where session_id=sid;
else raise exception 'Operação inválida'; end if;
end if;
insert into public.audit_log(actor,action,details) values(u,'timer_'||p_action,jsonb_build_object('session_id',sid,'at',t));
return sid;
end $function$
;
revoke all on function private.timer_action(text,uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function private.timer_action(text,uuid,uuid,uuid,integer) to authenticated;
CREATE OR REPLACE FUNCTION public.timer_action(p_action text, p_session uuid DEFAULT NULL::uuid, p_employee uuid DEFAULT NULL::uuid, p_service uuid DEFAULT NULL::uuid, p_quantity integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$select private.timer_action(p_action,p_session,p_employee,p_service,p_quantity)$function$
;
revoke all on function public.timer_action(text,uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.timer_action(text,uuid,uuid,uuid,integer) to authenticated;
commit;
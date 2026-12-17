set local lock_timeout='4s';
alter table public.services add column uses_press boolean not null default false;
update public.services set uses_press=true where upper(trim(name)) in ('QUEBRA SIMPLES OU REQUEBRA','REQUEBRA DUPLO','QUEBRA CAMPINA','QUEBRAR ABA DE CHAPÉU');
alter table public.production_intervals add column press_count smallint not null default 1 check(press_count between 1 and 3);
alter table public.production_sessions add column press_count smallint not null default 1 check(press_count between 1 and 3);
alter table public.production_results add column machine_seconds numeric;
alter table public.production_results alter column target_quantity set expression as (floor(coalesce(machine_seconds,effective_seconds)*target_per_hour/3600));
drop index public.one_running_per_employee;
create unique index running_employee_service on public.production_sessions(employee_id,service_id) where status='running';
create index if not exists patriarch_sessions_by_worker on public.production_sessions(employee_id,finished_at);
create index if not exists patriarch_segments_by_session on public.production_intervals(session_id);
create function private.guard_press_mode() returns trigger language plpgsql set search_path='' security definer as $$
begin
 if old.uses_press<>new.uses_press and exists(select from public.production_sessions where service_id=new.id and status in ('running','paused')) then raise exception 'Finalize as atividades deste serviço antes de alterar o uso de prensas.';end if;
 return new;
end $$;
revoke all on function private.guard_press_mode() from public,anon,authenticated;
create trigger guard_press_mode before update of uses_press on public.services for each row execute function private.guard_press_mode();
create function private.press_capacity(e uuid,sv uuid,sid uuid,n integer) returns void language plpgsql security definer set search_path='' as $$
declare press boolean; occupied integer; ordinary boolean;
begin
 select uses_press into press from public.services where id=sv for share;
 if n is null or n not between 1 and 3 or (not press and n<>1) then raise exception 'Quantidade de prensas inválida.';end if;
 if exists(select from public.production_sessions where employee_id=e and service_id=sv and status in ('running','paused') and id is distinct from sid) then raise exception 'Esse serviço já está aberto. Ajuste as prensas ou retome a atividade.'; end if;
 select coalesce(sum(p.press_count),0),bool_or(not v.uses_press) into occupied,ordinary from public.production_sessions p join public.services v on v.id=p.service_id where p.employee_id=e and p.status='running' and p.id is distinct from sid;
 if occupied>0 and (not press or ordinary) then raise exception 'Pause o outro serviço. Apenas serviços de prensa podem funcionar juntos.'; end if;
 if occupied+n>3 then raise exception 'Limite de três prensas simultâneas por funcionário.';end if;
end $$;
revoke all on function private.press_capacity(uuid,uuid,uuid,integer) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION private.press_timer(p_action text, p_session uuid, p_employee uuid, p_service uuid, p_quantity integer, p_presses integer, p_expected integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); t timestamptz; s public.production_sessions%rowtype; r public.service_rates%rowtype; h numeric; secs numeric; machine numeric; sid uuid; eid uuid; m date;
begin
if u is null or not exists(select 1 from public.app_users where id=u and role in ('admin','gestor')) then raise exception 'Acesso negado'; end if;
if p_action='start' then eid:=p_employee; else select employee_id into eid from public.production_sessions where id=p_session; end if;
if eid is null then raise exception 'Funcionário ou atividade inválida'; end if;
perform pg_advisory_xact_lock(hashtextextended(eid::text,0));
t:=clock_timestamp();
if p_action='start' then
if not exists(select 1 from public.employees where id=eid and active) or not exists(select 1 from public.services where id=p_service and active) then raise exception 'Funcionário ou serviço inativo'; end if;
perform private.press_capacity(eid,p_service,null,coalesce(p_presses,1));
select * into r from public.service_rates where service_id=p_service and effective_at<=t order by effective_at desc limit 1;
select hourly_cost into h from public.cost_settings where id=true;
if r.id is null or h is null then raise exception 'Configure a meta e o custo antes de iniciar'; end if;
insert into public.production_sessions(employee_id,service_id,created_by,started_at,press_count) values(eid,p_service,u,t,coalesce(p_presses,1)) returning id into sid;
insert into public.production_intervals(session_id,started_at,press_count) values(sid,t,coalesce(p_presses,1));
insert into public.production_results(session_id,target_per_hour,hourly_cost,bonus_positive,bonus_negative) values(sid,r.target_per_hour,h,r.bonus_positive,r.bonus_negative);
else
select * into s from public.production_sessions where id=p_session for update;
if s.id is null or s.status='finished' then raise exception 'Atividade encerrada ou inexistente'; end if;
sid:=s.id;
if p_action='presses' and s.status='running' then
 if p_expected is distinct from s.press_count then raise exception 'Quantidade alterada em outra tela. Atualize as atividades.';end if;
 if not exists(select from public.services where id=s.service_id and uses_press) or p_presses=s.press_count then raise exception 'Ajuste de prensas inválido';end if;
 perform private.press_capacity(eid,s.service_id,sid,p_presses);
 update public.production_intervals set ended_at=t where session_id=sid and ended_at is null;
 insert into public.production_intervals(session_id,started_at,press_count) values(sid,t,p_presses);
 update public.production_sessions set press_count=p_presses where id=sid;
elsif p_action='pause' and s.status='running' then
update public.production_intervals set ended_at=t where session_id=sid and ended_at is null;
update public.production_sessions set status='paused' where id=sid;
elsif p_action='resume' and s.status='paused' then
if not exists(select 1 from public.employees where id=eid and active) then raise exception 'Funcionário inativo'; end if;
perform private.press_capacity(eid,s.service_id,sid,coalesce(p_presses,s.press_count));
update public.production_sessions set status='running',press_count=coalesce(p_presses,s.press_count) where id=sid;
insert into public.production_intervals(session_id,started_at,press_count) values(sid,t,coalesce(p_presses,s.press_count));
elsif p_action='finish' and p_quantity is not null and p_quantity>=0 then
m:=date_trunc('month',t at time zone 'America/Fortaleza')::date;
perform pg_advisory_xact_lock(hashtextextended(m::text,1));
if exists(select 1 from public.monthly_closings where month=m and status<>'open') then raise exception 'Período fechado'; end if;
update public.production_intervals set ended_at=t where session_id=sid and ended_at is null;
select coalesce(sum(extract(epoch from ended_at-started_at)),0),sum(extract(epoch from ended_at-started_at)*press_count) into secs,machine from public.production_intervals where session_id=sid;
if secs<=0 then raise exception 'Tempo inválido'; end if;
update public.production_sessions set status='finished',finished_at=t,quantity=p_quantity where id=sid;
update public.production_results set effective_seconds=secs,machine_seconds=machine,bonus_amount=round((p_quantity-floor(machine*target_per_hour/3600))*case when p_quantity>=floor(machine*target_per_hour/3600) then bonus_positive else bonus_negative end,2) where session_id=sid;
else raise exception 'Operação inválida'; end if;
end if;
insert into public.audit_log(actor,action,details) values(u,'timer_'||p_action,jsonb_build_object('session_id',sid,'at',t,'presses',p_presses));
return sid;
end $function$
;
revoke all on function private.press_timer(text,uuid,uuid,uuid,integer,integer,integer) from public,anon,authenticated;
create or replace function private.timer_action(p_action text,p_session uuid,p_employee uuid,p_service uuid,p_quantity integer) returns uuid language sql security definer set search_path='' as $$ select private.press_timer(p_action,p_session,p_employee,p_service,p_quantity,null,null) $$;
create function public.press_timer(p_action text,p_session uuid default null,p_employee uuid default null,p_service uuid default null,p_quantity integer default null,p_presses integer default null,p_expected integer default null) returns uuid language sql security definer set search_path='' as $$ select private.press_timer(p_action,p_session,p_employee,p_service,p_quantity,p_presses,p_expected) $$;
revoke all on function public.press_timer(text,uuid,uuid,uuid,integer,integer,integer) from public,anon;
grant execute on function public.press_timer(text,uuid,uuid,uuid,integer,integer,integer) to authenticated;
create function public.labor_seconds(p public.production_sessions) returns numeric language sql stable security invoker set search_path='' as $$
 with own as (select id,started_at,ended_at,press_count from public.production_intervals where session_id=p.id and ended_at is not null),
 overlaps_by_worker as (
 select i.id, greatest(i.started_at,j.started_at) a,least(i.ended_at,j.ended_at) b,j.press_count n
 from own i join public.production_sessions s on s.employee_id=p.employee_id and s.status='finished' and s.cancelled_at is null and s.finished_at>=i.started_at and s.started_at<i.ended_at
 join public.production_intervals j on j.session_id=s.id and j.ended_at>i.started_at and j.started_at<i.ended_at
 ), changes as (
 select id,a t,n delta from overlaps_by_worker union all select id,b,-n from overlaps_by_worker
 ), segments as (
 select id,t,lead(t) over(partition by id order by t) stop_at,sum(sum(delta)) over(partition by id order by t) running from changes group by id,t
 )
 select sum(extract(epoch from stop_at-t)*own.press_count/nullif(running,0)) from segments join own using(id) where stop_at>t
$$;
revoke all on function public.labor_seconds(public.production_sessions) from public,anon;
grant execute on function public.labor_seconds(public.production_sessions) to authenticated;
notify pgrst,'reload schema';
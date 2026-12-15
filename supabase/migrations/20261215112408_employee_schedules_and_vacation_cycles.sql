CREATE OR REPLACE FUNCTION private.save_employee(p_id uuid, p_name text, p_admitted date, p_salary numeric, p_effective date, p_terminated date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); eid uuid:=p_id; old_salary numeric; latest date; today date:=(now() at time zone 'America/Fortaleza')::date;
begin
if u is null or not exists(select 1 from public.app_users where id=u and role='admin') then raise exception 'Acesso negado'; end if;
if p_name is null or btrim(p_name)='' or p_admitted is null or p_salary is null or p_salary<0 or p_effective is null or p_effective<p_admitted or (eid is null and p_effective<>p_admitted) or p_admitted>today or (p_terminated is not null and (p_terminated<p_admitted or p_terminated>today or p_effective>p_terminated)) then raise exception 'Dados inválidos'; end if;
if eid is null then insert into public.employees(name,active) values(btrim(p_name),p_terminated is null) returning id into eid;
else perform pg_advisory_xact_lock(hashtextextended(eid::text,0)); perform 1 from public.employees where id=eid for update; if not found then raise exception 'Funcionário inexistente'; end if;
if p_terminated is not null and exists(select 1 from public.production_sessions where employee_id=eid and status<>'finished') then raise exception 'Finalize as atividades antes do desligamento'; end if;
update public.employees set name=btrim(p_name),active=p_terminated is null where id=eid;
end if;
select salary into old_salary from public.salary_history where employee_id=eid and effective_on<=today order by effective_on desc limit 1;
if old_salary is null then select salary into old_salary from public.employee_details where employee_id=eid; end if;
if exists(select from public.employee_details d where d.employee_id=eid and d.admitted_on<>p_admitted) and exists(select from public.employee_events where employee_id=eid and kind='vacation') then raise exception 'Revise as férias vinculadas antes de mudar a admissão'; end if;
if p_terminated is not null and exists(select from public.employee_events where employee_id=eid and kind='vacation' and end_date>p_terminated) then raise exception 'Revise as férias posteriores ao desligamento'; end if;
select max(effective_on) into latest from public.salary_history where employee_id=eid;
if exists(select 1 from public.salary_history where employee_id=eid and (effective_on<p_admitted or (p_terminated is not null and effective_on>p_terminated))) then raise exception 'Datas incompatíveis com histórico'; end if;
if old_salary is distinct from p_salary or latest is null then
if latest is not null and p_effective<=latest then raise exception 'A vigência deve ser posterior ao último reajuste'; end if;
insert into public.salary_history(employee_id,effective_on,salary) values(eid,p_effective,p_salary);
end if;
insert into public.employee_details(employee_id,admitted_on,terminated_on,salary) values(eid,p_admitted,p_terminated,case when p_effective>today then old_salary else p_salary end) on conflict(employee_id) do update set admitted_on=excluded.admitted_on,terminated_on=excluded.terminated_on,salary=excluded.salary;
insert into public.audit_log(actor,action,details) values(u,'save_employee',jsonb_build_object('employee_id',eid,'previous_salary',old_salary,'salary',p_salary,'effective_on',p_effective,'terminated_on',p_terminated));
return eid;
end $function$
;
create extension if not exists pg_cron;
create function private.apply_due_salary() returns void language sql set search_path='' as $$
 update public.employee_details d set salary=h.salary from (
 select distinct on(employee_id) employee_id,salary from public.salary_history
 where effective_on<=(now() at time zone 'America/Fortaleza')::date order by employee_id,effective_on desc
 ) h where d.employee_id=h.employee_id and d.salary is distinct from h.salary
 and exists(select 1 from public.salary_history s where s.employee_id=d.employee_id and s.effective_on>=date '2026-12-15' and s.effective_on<=(now() at time zone 'America/Fortaleza')::date)
$$;
revoke all on function private.apply_due_salary() from public,anon,authenticated;
select cron.schedule('patriarca_salarios','0 3 * * *','select private.apply_due_salary()');
create function public.cancel_future_salary(p_employee uuid,p_date date) returns void language plpgsql security definer set search_path='' as $$
declare previous numeric;
begin
 if not exists(select from public.app_users where id=auth.uid() and role='admin') then raise exception 'Acesso negado'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_employee::text,0));
 delete from public.salary_history where employee_id=p_employee and effective_on=p_date and effective_on>(now() at time zone 'America/Fortaleza')::date returning salary into previous;
 if not found then raise exception 'Agendamento indisponível'; end if;
 insert into public.audit_log(actor,action,details) values(auth.uid(),'cancel_future_salary',jsonb_build_object('employee_id',p_employee,'effective_on',p_date,'salary',previous));
end $$;
revoke all on function public.cancel_future_salary(uuid,date) from public,anon;
grant execute on function public.cancel_future_salary(uuid,date) to authenticated;
alter table public.employee_events add column acquisition_start date, add column vacation_days integer;
create function private.check_vacation() returns trigger language plpgsql security definer set search_path='' as $$
declare admitted date; terminated date; y int; used int; parts int; longest int; allowance int; days int; remaining int;
begin
 if new.kind<>'vacation' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.employee_id::text,0));
 select admitted_on,terminated_on into admitted,terminated from public.employee_details where employee_id=new.employee_id;
 y:=extract(year from new.acquisition_start)-extract(year from admitted);
 if admitted is null or y is null or y<0 or new.acquisition_start<>(admitted+make_interval(years=>y))::date then raise exception 'Escolha o período aquisitivo no painel Férias'; end if;
 if new.end_date is null or new.start_date<(admitted+make_interval(years=>y+1))::date or new.end_date>terminated or new.vacation_status is null then raise exception 'Confira as datas e a situação das férias'; end if;
 if new.vacation_status='taken' and new.end_date>(now() at time zone 'America/Fortaleza')::date then raise exception 'Aguarde o fim das férias para marcar como gozadas'; end if;
 if exists(select from public.employee_events where employee_id=new.employee_id and kind='vacation' and id<>new.id and start_date<=new.end_date and end_date>=new.start_date) then raise exception 'Já existem férias nessas datas'; end if;
 select coalesce(sum(end_date-start_date+1),0),count(*),coalesce(max(end_date-start_date+1),0),max(vacation_days) into used,parts,longest,allowance from public.employee_events where employee_id=new.employee_id and kind='vacation' and acquisition_start=new.acquisition_start and id<>new.id;
 if new.vacation_days is null or new.vacation_days not between 1 and 30 or new.vacation_days<>allowance then raise exception 'Confira o direito informado para o período'; end if;
 days:=new.end_date-new.start_date+1; remaining:=new.vacation_days-used-days;
 if days<1 or remaining<0 or parts>=3 or (parts=2 and remaining>0) then raise exception 'Saldo ou número de períodos excedido'; end if;
 if parts>0 or remaining>0 then
 if days<5 or remaining between 1 and 4 or greatest(longest,days,remaining)<14 then raise exception 'Confira o fracionamento e o saldo restante'; end if;
 end if;
 return new;
end $$;
revoke all on function private.check_vacation() from public,anon,authenticated;
create trigger check_vacation before insert or update on public.employee_events for each row execute function private.check_vacation();
notify pgrst,'reload schema';
begin;
CREATE OR REPLACE FUNCTION private.save_employee(p_id uuid, p_name text, p_admitted date, p_salary numeric, p_effective date, p_terminated date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); eid uuid:=p_id; old_salary numeric; latest date; today date:=(now() at time zone 'America/Fortaleza')::date;
begin
if u is null or not exists(select 1 from public.app_users where id=u and role='admin') then raise exception 'Acesso negado'; end if;
if p_name is null or btrim(p_name)='' or p_admitted is null or p_salary is null or p_salary<0 or p_effective is null or p_effective<p_admitted or p_effective>today or p_admitted>today or (p_terminated is not null and (p_terminated<p_admitted or p_terminated>today or p_effective>p_terminated)) then raise exception 'Dados inválidos'; end if;
if eid is null then insert into public.employees(name,active) values(btrim(p_name),p_terminated is null) returning id into eid;
else perform pg_advisory_xact_lock(hashtextextended(eid::text,0)); perform 1 from public.employees where id=eid for update; if not found then raise exception 'Funcionário inexistente'; end if;
if p_terminated is not null and exists(select 1 from public.production_sessions where employee_id=eid and status<>'finished') then raise exception 'Finalize as atividades antes do desligamento'; end if;
update public.employees set name=btrim(p_name),active=p_terminated is null where id=eid;
end if;
select salary into old_salary from public.employee_details where employee_id=eid;
select max(effective_on) into latest from public.salary_history where employee_id=eid;
if exists(select 1 from public.salary_history where employee_id=eid and (effective_on<p_admitted or (p_terminated is not null and effective_on>p_terminated))) then raise exception 'Datas incompatíveis com histórico'; end if;
if old_salary is distinct from p_salary or latest is null then
if latest is not null and p_effective<=latest then raise exception 'A vigência deve ser posterior ao último reajuste'; end if;
insert into public.salary_history(employee_id,effective_on,salary) values(eid,p_effective,p_salary);
end if;
insert into public.employee_details(employee_id,admitted_on,terminated_on,salary) values(eid,p_admitted,p_terminated,p_salary) on conflict(employee_id) do update set admitted_on=excluded.admitted_on,terminated_on=excluded.terminated_on,salary=excluded.salary;
insert into public.audit_log(actor,action,details) values(u,'save_employee',jsonb_build_object('employee_id',eid,'previous_salary',old_salary,'salary',p_salary,'effective_on',p_effective,'terminated_on',p_terminated));
return eid;
end $function$
;
revoke all on function private.save_employee(uuid,text,date,numeric,date,date) from public,anon,authenticated;
grant execute on function private.save_employee(uuid,text,date,numeric,date,date) to authenticated;
CREATE OR REPLACE FUNCTION public.save_employee(p_id uuid, p_name text, p_admitted date, p_salary numeric, p_effective date, p_terminated date)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$select private.save_employee(p_id,p_name,p_admitted,p_salary,p_effective,p_terminated)$function$
;
revoke all on function public.save_employee(uuid,text,date,numeric,date,date) from public,anon,authenticated;
grant execute on function public.save_employee(uuid,text,date,numeric,date,date) to authenticated;
revoke insert,update on public.employees,public.employee_details,public.salary_history from authenticated;
commit;
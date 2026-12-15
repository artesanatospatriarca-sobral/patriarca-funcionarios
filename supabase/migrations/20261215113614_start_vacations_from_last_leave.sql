alter table public.employee_details add column vacation_control_from date;
create function public.save_employee_with_vacation(p_id uuid,p_name text,p_admitted date,p_salary numeric,p_effective date,p_terminated date,p_start date,p_end date)
returns uuid language plpgsql security definer set search_path='' as $$
declare eid uuid; y int; first_day date;
begin
 if not exists(select from public.app_users where id=auth.uid() and role='admin') then raise exception 'Acesso negado'; end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>=30 or p_end>(now() at time zone 'America/Fortaleza')::date then raise exception 'Informe as datas de férias já gozadas, de até 30 dias.'; end if;
 y:=extract(year from p_start)-extract(year from p_admitted);
 if (p_admitted+make_interval(years=>y))::date>p_start then y:=y-1; end if;
 if y<1 then raise exception 'As primeiras férias informadas precisam começar após o primeiro ano de admissão.'; end if;
 first_day:=(p_admitted+make_interval(years=>y-1))::date;
 eid:=private.save_employee(p_id,p_name,p_admitted,p_salary,p_effective,p_terminated);
 if exists(select from public.employee_events where employee_id=eid and kind='vacation' and (vacation_status='taken' or acquisition_start<=first_day)) then raise exception 'Já existem férias para esse período ou histórico iniciado. Confira o painel.'; end if;
 update public.employee_details set vacation_control_from=first_day where employee_id=eid;
 insert into public.employee_events(employee_id,kind,start_date,end_date,acquisition_start,vacation_days,vacation_status,notes)
 values(eid,'vacation',p_start,p_end,first_day,30,'taken','Início do controle · período estimado pela data de admissão');
 return eid;
end $$;
revoke all on function public.save_employee_with_vacation(uuid,text,date,numeric,date,date,date,date) from public,anon;
grant execute on function public.save_employee_with_vacation(uuid,text,date,numeric,date,date,date,date) to authenticated;
notify pgrst,'reload schema';
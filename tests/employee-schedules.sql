begin;
do $t$
declare e uuid; a uuid; d date:=(now() at time zone 'America/Fortaleza')::date; v uuid;
begin
select id into strict a from public.app_users where role='admin' limit 1;
perform set_config('request.jwt.claim.sub',a::text,true);
e:=private.save_employee(null,gen_random_uuid()::text,'2020-01-01',1600,'2020-01-01',null);
perform private.save_employee(e,e::text,'2020-01-01',1900,d+1,null);
if (select salary from public.employee_details where employee_id=e)<>1600 or (select count(*) from public.salary_history where employee_id=e)<>2 then raise exception 'agendamento'; end if;
perform public.cancel_future_salary(e,d+1);
perform private.save_employee(e,e::text,'2020-01-01',1900,d+1,null);
update public.salary_history set effective_on=d where employee_id=e and effective_on=d+1;
perform private.apply_due_salary();
if (select salary from public.employee_details where employee_id=e)<>1900 then raise exception 'vigência'; end if;
insert into public.employee_events(employee_id,kind,start_date,end_date,acquisition_start,vacation_days,vacation_status) values(e,'vacation','2021-02-01','2021-03-02','2020-01-01',30,'scheduled') returning id into v;
update public.employee_events set vacation_status='taken' where id=v;
begin
insert into public.employee_events(employee_id,kind,start_date,end_date,acquisition_start,vacation_days,vacation_status) values(e,'vacation','2021-05-01','2021-05-05','2020-01-01',30,'scheduled');
raise exception 'faltou trava'; exception when others then if sqlerrm not like 'Saldo%' then raise; end if; end;
insert into public.employee_events(employee_id,kind,start_date,end_date,acquisition_start,vacation_days,vacation_status) values(e,'vacation','2022-01-03','2022-01-17','2021-01-01',30,'taken'),(e,'vacation','2022-05-02','2022-05-16','2021-01-01',30,'taken');
end $t$;
rollback;
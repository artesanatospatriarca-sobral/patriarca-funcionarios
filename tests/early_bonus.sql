-- Run on a disposable test database with an admin account.
begin;
do $test$
declare e uuid:=gen_random_uuid(); d date:='1999-03-01'; a uuid; cmd text; sid uuid:=gen_random_uuid(); sv uuid:=gen_random_uuid();
begin
select id into strict a from public.app_users where role='admin' limit 1;
perform set_config('request.jwt.claim.sub',a::text,true);
if exists(select from public.monthly_closings where month=d) then raise exception 'Mês ocupado'; end if;
insert into public.employees(id,name,active) values(e,e::text,false);
insert into public.employee_details(employee_id,admitted_on,terminated_on,salary) values(e,d,d+1,0);
insert into public.employee_events(employee_id,kind,start_date,amount) values(e,'spontaneous_bonus',d,50);
insert into public.services(id,name) values(sv,sv::text);
insert into public.production_sessions(id,employee_id,service_id,created_by,started_at,finished_at,status,quantity) values(sid,e,sv,a,d+time '10:00',d+time '11:00','finished',100);
insert into public.production_results(session_id,target_per_hour,hourly_cost,bonus_positive,bonus_negative,effective_seconds,bonus_amount) values(sid,100,10,1,1,3600,0);
begin perform public.pay_early_bonus(d,e,49); raise exception 'erro teste'; exception when others then if sqlerrm not like 'Valor divergente%' then raise; end if; end;
perform public.pay_early_bonus(d,e,50);
begin perform public.pay_early_bonus(d,e,50); raise exception 'erro teste'; exception when others then if sqlerrm not like 'Quitação já%' then raise; end if; end;
perform private.close_bonus_month(d);
if not exists(select from public.monthly_balances where employee_id=e and early_paid=50) then raise exception 'saldo'; end if;
perform private.reopen_bonus_month(d,'Teste isolado sem persistência');
foreach cmd in array array['update public.production_sessions set quantity=150 where employee_id=$1','update public.production_results set bonus_amount=5 where session_id=$3','update public.employee_events set amount=90 where employee_id=$1','delete from public.employee_events where employee_id=$1','insert into public.employee_events(employee_id,kind,start_date,amount) values($1,''spontaneous_bonus'',$2,10)'] loop
begin execute cmd using e,d,sid; raise exception 'faltou bloqueio'; exception when others then if sqlerrm not like 'Bonificação já quitada%' then raise; end if; end;
end loop;
insert into public.employee_events(employee_id,kind,start_date,amount) values(e,'spontaneous_bonus',d+32,10);
perform private.close_bonus_month(d);
perform private.pay_bonus_month(d);
end $test$;
rollback;
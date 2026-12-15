begin;
do $test$
declare eid uuid; a uuid;
begin
 select id into strict a from public.app_users where role='admin' limit 1;
 perform set_config('request.jwt.claim.sub',a::text,true);
 set local role authenticated;
 eid:=public.save_employee_with_vacation(null,gen_random_uuid()::text,'2015-02-01',1600,'2015-02-01',null,'2026-01-02','2026-01-31');
 if not exists(select from public.employee_details where employee_id=eid and vacation_control_from='2024-02-01') then raise exception 'ciclo';end if;
 if (select count(*) from public.employee_events where employee_id=eid and vacation_status='taken')<>1 then raise exception 'férias';end if;
 begin perform public.save_employee_with_vacation(eid,eid::text,'2015-02-01',1600,'2015-02-01',null,'2026-01-02','2026-01-31');raise exception 'duplicidade';exception when others then if sqlerrm not like 'Já existem%' then raise;end if;end;
 reset role;
end $test$;
rollback;
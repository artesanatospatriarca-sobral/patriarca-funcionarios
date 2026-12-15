begin;
do $test$
declare u uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); sv uuid; sid uuid;
begin
insert into auth.users(id) values(u);
insert into public.app_users(id,role) values(u,'gestor');
insert into public.employees(id,name) values(e,e::text);
select id into strict sv from public.services where active and exists(select from public.service_rates where service_id=services.id) limit 1;
perform set_config('request.jwt.claim.sub',u::text,true);
set local role authenticated;
if not exists(select from public.services where id=sv) or not exists(select from public.employees where id=e) then raise exception 'falta leitura'; end if;
if exists(select from public.service_rates) or exists(select from public.employee_details) or exists(select from public.salary_history) then raise exception 'exposição';end if;
begin insert into public.services(name) values(u::text);raise exception 'escrita';exception when insufficient_privilege then null;end;
sid:=public.timer_action('start',null,e,sv,null);
perform public.timer_action('pause',sid);
perform public.timer_action('resume',sid);
perform public.timer_action('finish',sid,null,null,10);
if not exists(select from public.production_sessions where id=sid and status='finished' and quantity=10) then raise exception 'produção'; end if;
reset role;
end $test$;
select 'OK' gestor;
rollback;
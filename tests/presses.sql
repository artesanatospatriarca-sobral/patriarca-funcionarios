-- Execute em base de teste com gestor e custo por hora configurados.
begin;
do $test$
declare e uuid:=gen_random_uuid(); sv uuid; ids uuid[]:='{}'; a uuid; b uuid; c uuid; manager uuid; t timestamptz:=now()-interval '2 hours'; total numeric;
begin
 select id into strict manager from public.app_users where role='gestor' limit 1;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 insert into public.employees(id,name)values(e,e::text);
 for i in 1..4 loop
 sv:=gen_random_uuid();
 insert into public.services(id,name,uses_press)values(sv,sv::text,i<4);
 insert into public.service_rates(service_id,target_per_hour,bonus_positive,bonus_negative)values(sv,100,0.15,1);
 ids:=array_append(ids,sv);
 end loop;
 set local role authenticated;
 a:=public.press_timer('start',null,e,ids[1],null,2);
 b:=public.press_timer('start',null,e,ids[2],null,1);
 begin perform public.press_timer('start',null,e,ids[3]);raise exception 'limite';exception when others then if sqlerrm not like 'Limite%' then raise;end if;end;
 begin perform public.timer_action('start',null,e,ids[1]);raise exception 'duplicado';exception when others then if sqlerrm not like 'Esse serviço%' then raise;end if;end;
 begin perform public.timer_action('start',null,e,ids[4]);raise exception 'manual';exception when others then if sqlerrm not like 'Pause%' then raise;end if;end;
 perform public.press_timer('presses',a,null,null,null,1,2);
 c:=public.press_timer('start',null,e,ids[3]);
 perform public.timer_action('pause',c);
 perform public.press_timer('presses',b,null,null,null,2,1);
 begin perform public.timer_action('resume',c);raise exception 'retomar';exception when others then if sqlerrm not like 'Limite%' then raise;end if;end;
 perform public.timer_action('pause',a);perform public.timer_action('pause',b);
 reset role;
 update public.production_sessions set started_at=t where id in(a,b);
 update public.production_intervals set started_at=case when (session_id=a and press_count=2) or (session_id=b and press_count=1) then t else t+interval '1 hour' end,ended_at=case when (session_id=a and press_count=2) or (session_id=b and press_count=1) then t+interval '1 hour' else t+interval '2 hours' end where session_id in(a,b);
 perform public.timer_action('finish',a,null,null,330);
 perform public.timer_action('finish',b,null,null,300);
 if not exists(select from public.production_results where session_id=a and target_quantity=300 and effective_seconds=7200 and machine_seconds=10800 and bonus_amount=4.50) then raise exception 'meta';end if;
 select sum(public.labor_seconds(p)) into total from public.production_sessions p where p.id in(a,b);
 if abs(total-7200)>0.001 or total is null then raise exception 'custo %',total;end if;
end $test$;
rollback;
begin;
do $test$
declare a uuid; u uuid:=gen_random_uuid();
begin
 select id into strict a from public.app_users where role='admin' limit 1;
 insert into auth.users(id,raw_app_meta_data) values(u,jsonb_build_object('patriarca_account',jsonb_build_object('created_by',a,'role','gestor','name','Teste')));
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if not exists(select from public.patriarca_accounts() where id=u and profile='gestor' and active) then raise exception 'cadastro';end if;
 begin perform public.patriarca_access(a,false);raise exception 'autobloqueio';exception when others then if sqlerrm<>'Operação não permitida' then raise;end if;end;
 perform public.patriarca_access(u,false);
 perform set_config('request.jwt.claim.sub',u::text,true);
 if exists(select from public.employees) or exists(select from public.services) then raise exception 'leitura'; end if;
 begin perform public.timer_action('start');raise exception 'atividade';exception when others then if sqlerrm<>'Acesso negado' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.patriarca_access(u,true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 if not exists(select from public.app_users where role='gestor' and id=u) then raise exception 'reativação'; end if;
 begin perform public.patriarca_accounts();raise exception 'gestor';exception when others then if sqlerrm<>'Acesso negado' then raise;end if;end;
 reset role;
end $test$;
rollback;
begin;
do $test$
declare u uuid:=gen_random_uuid(); a uuid; meta jsonb;
begin
 select id into strict a from public.app_users where role='admin' limit 1;
 meta:=jsonb_build_object('patriarca_account',jsonb_build_object('created_by',a,'role','gestor','name','Teste'));
 insert into auth.users(id) values(u);
 update auth.users set raw_app_meta_data=meta where id=u;
 if not exists(select from public.app_users where id=u and role='gestor') then raise exception 'perfil ausente';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.patriarca_access(u,false);
 update auth.users set raw_app_meta_data=jsonb_set(meta,'{patriarca_account,name}','"Teste 2"') where id=u;
 if not exists(select from public.app_users where id=u and role='blocked') then raise exception 'bloqueio';end if;
end $test$;
rollback;
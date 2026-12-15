alter table public.app_users add column display_name text,add column blocked_role text;
alter table public.app_users drop constraint app_users_role_check,
 add constraint app_users_role_check check ((role in ('admin','gestor') and blocked_role is null) or (role='blocked' and blocked_role is not null and blocked_role in ('admin','gestor')));
create function private.enroll_patriarca_user() returns trigger language plpgsql security definer set search_path='' as $$
declare profile jsonb:=new.raw_app_meta_data->'patriarca_account'; actor_id uuid; label text; kind text;
begin
 if profile is null then return new; end if;
 actor_id:=(profile->>'created_by')::uuid;
 label:=nullif(trim(profile->>'name'),''); kind:=profile->>'role';
 perform 1 from public.app_users where id=actor_id and role='admin' for share;
 if not found or label is null or length(label)>100 or kind is null or kind not in ('admin','gestor') then raise exception 'Cadastro não autorizado'; end if;
 insert into public.app_users(id,role,display_name) values(new.id,kind,label);
 insert into public.audit_log(actor,action,details) values(actor_id,'account_create',jsonb_build_object('user_id',new.id,'role',kind));
 return new;
end $$;
revoke all on function private.enroll_patriarca_user() from public,anon,authenticated;
create trigger enroll_patriarca_user after insert on auth.users for each row when (new.raw_app_meta_data ? 'patriarca_account') execute function private.enroll_patriarca_user();
create function public.patriarca_accounts() returns table(id uuid,display_name text,email text,profile text,active boolean,own_account boolean)
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.app_users a where a.id=auth.uid() and a.role='admin') then raise exception 'Acesso negado'; end if;
 return query select a.id,a.display_name,u.email::text,coalesce(a.blocked_role,a.role),a.role<>'blocked',a.id=auth.uid() from public.app_users a join auth.users u on a.id=u.id order by a.display_name,u.email;
end $$;
create function public.patriarca_access(p_user uuid,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('patriarca_account_change',0));
 if p_active is null or p_user=auth.uid() or not exists(select from public.app_users where id=auth.uid() and role='admin') then raise exception 'Operação não permitida'; end if;
 update public.app_users set role=case when p_active then blocked_role else 'blocked' end,
 blocked_role=case when p_active then null else role end where id=p_user and (role='blocked')=p_active;
 if not found then raise exception 'Situação já alterada. Atualize a lista.';end if;
 insert into public.audit_log(actor,action,details) values(auth.uid(),'account_access',jsonb_build_object('user_id',p_user,'active',p_active));
end $$;
revoke all on function public.patriarca_accounts(),public.patriarca_access(uuid,boolean) from public,anon;
grant execute on function public.patriarca_accounts(),public.patriarca_access(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
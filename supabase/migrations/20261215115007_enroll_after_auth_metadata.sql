CREATE OR REPLACE FUNCTION private.enroll_patriarca_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare profile jsonb:=new.raw_app_meta_data->'patriarca_account'; actor_id uuid; label text; kind text;
begin
 if profile is null then return new; end if;
 actor_id:=(profile->>'created_by')::uuid;
 label:=nullif(trim(profile->>'name'),''); kind:=profile->>'role';
 perform 1 from public.app_users where id=actor_id and role='admin' for share;
 if not found or label is null or length(label)>100 or kind is null or kind not in ('admin','gestor') then raise exception 'Cadastro não autorizado'; end if;
 insert into public.app_users(id,role,display_name) values(new.id,kind,label) on conflict(id) do nothing;
 if not found then return new; end if;
 insert into public.audit_log(actor,action,details) values(actor_id,'account_create',jsonb_build_object('user_id',new.id,'role',kind));
 return new;
end $function$
;
create trigger enroll_patriarca_after_metadata after update of raw_app_meta_data on auth.users
for each row when (new.raw_app_meta_data ? 'patriarca_account' and old.raw_app_meta_data->'patriarca_account' is distinct from new.raw_app_meta_data->'patriarca_account')
execute function private.enroll_patriarca_user();
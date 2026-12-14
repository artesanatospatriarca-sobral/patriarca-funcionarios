create function private.guard_settled_bonus() returns trigger language plpgsql security definer set search_path='' as $$
declare item jsonb; emp uuid; m date;
begin
for item in select v from unnest(array[to_jsonb(old),to_jsonb(new)]) v where v is not null loop
 emp:=(item->>'employee_id')::uuid;
 if tg_table_name='employee_events' then
   if item->>'kind'<>'spontaneous_bonus' then continue; end if;
   m:=date_trunc('month',(item->>'start_date')::date::timestamp)::date;
 elsif tg_table_name='production_sessions' then
   m:=date_trunc('month',(item->>'finished_at')::timestamptz at time zone 'America/Fortaleza')::date;
 else
   select employee_id,date_trunc('month',finished_at at time zone 'America/Fortaleza')::date into emp,m from public.production_sessions where id=(item->>'session_id')::uuid;
 end if;
 if m is null then continue; end if;
 perform pg_advisory_xact_lock(hashtextextended(m::text,1));
 if exists(select from public.early_bonus_payments where month=m and employee_id=emp) then
   raise exception 'Bonificação já quitada antecipadamente. Alteração bloqueada.';
 end if;
end loop;
if tg_op='DELETE' then return old; end if;
return new;
end $$;
revoke all on function private.guard_settled_bonus() from public,anon,authenticated;
create trigger guard_settled_bonus before insert or update or delete on public.employee_events for each row execute function private.guard_settled_bonus();
create trigger guard_settled_bonus before insert or update or delete on public.production_sessions for each row execute function private.guard_settled_bonus();
create trigger guard_settled_bonus before insert or update or delete on public.production_results for each row execute function private.guard_settled_bonus();
create trigger guard_settled_bonus before insert or update or delete on public.production_intervals for each row execute function private.guard_settled_bonus();
create function public.pay_early_bonus(p_month date,p_employee uuid,p_expected numeric) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.app_users where id=auth.uid() and role='admin') then raise exception 'Acesso negado'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_employee::text,0));
 perform pg_advisory_xact_lock(hashtextextended(p_month::text,1));
 if exists(select from public.production_sessions s left join public.production_results r on r.session_id=s.id where s.employee_id=p_employee and s.status='finished' and s.cancelled_at is null and date_trunc('month',s.finished_at at time zone 'America/Fortaleza')::date=p_month and r.bonus_amount is null) then raise exception 'Atividade sem resultado'; end if;
 perform private.pay_early_bonus(p_month,p_employee);
 if p_expected is null or p_expected<=0 or not exists(select from public.early_bonus_payments where month=p_month and employee_id=p_employee and payable=p_expected) then raise exception 'Valor divergente ou sem saldo. Consulte novamente.'; end if;
end $$;
revoke all on function public.pay_early_bonus(date,uuid,numeric) from public,anon;
grant execute on function public.pay_early_bonus(date,uuid,numeric) to authenticated;
create or replace function private.close_bonus_month(p_month date) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); next_month date; 
begin
if u is null or not exists(select 1 from public.app_users where id=u and role='admin') then raise exception 'Acesso negado'; end if;
if p_month is null or extract(day from p_month)<>1 or (p_month+interval '1 month'-interval '1 day')::date > (now() at time zone 'America/Fortaleza')::date then raise exception 'Fechamento disponível a partir do último dia do mês'; end if;
next_month:=(p_month+interval '1 month')::date;
perform pg_advisory_xact_lock(hashtextextended(p_month::text,1));
if exists(select 1 from public.monthly_closings where month=p_month and status<>'open') then raise exception 'Mês já fechado'; end if;
if exists(select 1 from public.production_sessions s left join public.production_results r on r.session_id=s.id where s.status='finished' and s.cancelled_at is null and s.finished_at >= p_month::timestamp at time zone 'America/Fortaleza' and s.finished_at < next_month::timestamp at time zone 'America/Fortaleza' and r.bonus_amount is null) then raise exception 'Atividade sem resultado'; end if;
if exists(select 1 from public.production_sessions where status in ('running','paused') and started_at < next_month::timestamp at time zone 'America/Fortaleza') then raise exception 'Finalize as atividades em andamento ou pausadas antes de fechar o mês'; end if;
insert into public.monthly_closings(month,status) values(p_month,'open') on conflict(month) do nothing;
delete from public.monthly_balances where month=p_month;
insert into public.monthly_balances(month,employee_id,positive,negative,spontaneous)
select p_month,employee_id,sum(pos),sum(neg),sum(extra) from (
select s.employee_id,greatest(round(r.bonus_amount,2),0) pos,greatest(-round(r.bonus_amount,2),0) neg,0::numeric extra from public.production_sessions s join public.production_results r on r.session_id=s.id where s.status='finished' and s.cancelled_at is null and s.finished_at >= p_month::timestamp at time zone 'America/Fortaleza' and s.finished_at < next_month::timestamp at time zone 'America/Fortaleza'
union all select employee_id,0,0,round(amount,2) from public.employee_events where kind='spontaneous_bonus' and start_date>=p_month and start_date<next_month
) x group by employee_id;
update public.monthly_balances b set early_paid=e.payable from public.early_bonus_payments e where b.month=p_month and e.month=b.month and e.employee_id=b.employee_id;
if exists(select 1 from public.early_bonus_payments e left join public.monthly_balances b on b.month=e.month and b.employee_id=e.employee_id where e.month=p_month and (b.employee_id is null or b.positive<>e.positive or b.negative<>e.negative or b.spontaneous<>e.spontaneous)) then raise exception 'Divergência em quitação antecipada'; end if;
update public.monthly_closings set status='closed',closed_at=now(),paid_at=null where month=p_month;
insert into public.audit_log(actor,action,details) values(u,'monthly_close',jsonb_build_object('month',p_month));
end $$;
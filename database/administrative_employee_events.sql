-- Registros anteriores permanecem com situação de férias não informada.
alter table public.employee_events
  add column vacation_status text,
  add constraint employee_events_vacation_status_check
  check (
    vacation_status is null or
    (kind = 'vacation' and vacation_status in ('scheduled', 'taken'))
  );

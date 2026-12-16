-- Proposed only. Durable server-only receipt state; existing operational logs are not the lock.
create table public.melania_meeting_receipts (
  run_id uuid primary key references public.agent_runs(id) on delete cascade,
  meeting_id uuid not null unique references public.executive_meetings(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  trace_id uuid not null,
  state text not null default 'pending' check (state in ('pending', 'sending', 'confirmed')),
  attempt integer not null default 0 check (attempt >= 0),
  lease_until timestamptz,
  execution_id text,
  http integer,
  created_at timestamptz not null default now(),
  check ((state = 'sending') = (lease_until is not null)),
  check ((state = 'confirmed') = (execution_id is not null)),
  check (execution_id is null or (execution_id ~ '^[0-9]{1,30}$' and http is not null and http = 200))
);
alter table public.melania_meeting_receipts enable row level security;
revoke all on table public.melania_meeting_receipts from public, anon, authenticated;
grant select, insert, update, delete on table public.melania_meeting_receipts to service_role;
create index melania_meeting_receipts_org_state_idx
  on public.melania_meeting_receipts (organization_id, state);

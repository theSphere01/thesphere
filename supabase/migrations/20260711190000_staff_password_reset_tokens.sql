create table if not exists public.staff_password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists staff_password_resets_user_created_idx
  on public.staff_password_resets (user_id, created_at desc);

create index if not exists staff_password_resets_expiry_idx
  on public.staff_password_resets (expires_at)
  where consumed_at is null;

alter table public.staff_password_resets enable row level security;

revoke all on table public.staff_password_resets from public, anon, authenticated;
grant all on table public.staff_password_resets to service_role;

create or replace function public.consume_staff_password_reset(p_token_hash text)
returns table(reset_id uuid, reset_user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.staff_password_resets as reset
  set consumed_at = now()
  where reset.token_hash = p_token_hash
    and reset.consumed_at is null
    and reset.expires_at > now()
  returning reset.id, reset.user_id;
end;
$$;

revoke all on function public.consume_staff_password_reset(text)
  from public, anon, authenticated;
grant execute on function public.consume_staff_password_reset(text)
  to service_role;

comment on table public.staff_password_resets is
  'Single-use staff password reset tokens. Only service-role server routes may access this table.';

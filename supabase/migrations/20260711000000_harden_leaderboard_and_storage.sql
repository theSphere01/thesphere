-- The app reads this view only from a server route using the service role.
-- SECURITY INVOKER keeps the view subject to the caller's RLS context and
-- prevents direct browser clients from using the view owner to bypass RLS.
create or replace view public.public_leaderboard
with (security_invoker = true) as
select
  p.id as profile_id,
  case
    when position(' ' in btrim(p.name)) > 0
      then split_part(btrim(p.name), ' ', 1) || ' '
           || left(split_part(btrim(p.name), ' ', 2), 1) || '.'
    else btrim(p.name)
  end as name,
  p.avatar_url,
  p.total_points,
  p.season_points,
  p.visit_count,
  coalesce(array_length(p.lands_visited, 1), 0) as lands_count,
  p.current_streak
from public.profiles p;

revoke all on public.public_leaderboard from public, anon, authenticated;
grant select on public.public_leaderboard to service_role;

-- Public buckets already allow downloads through their public object URLs.
-- Removing this broad policy prevents anonymous clients from listing every
-- object while preserving public image delivery.
drop policy if exists "public read sphere-media" on storage.objects;

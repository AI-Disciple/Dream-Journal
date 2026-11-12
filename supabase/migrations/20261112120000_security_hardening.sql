-- Security hardening from the backend audit.

-- 1. Signed-in users only need read/write on their rows. TRUNCATE in particular ignores row level security.
revoke truncate, trigger, references on public.profiles, public.dreams, public.insights from authenticated;

-- 2. Supabase's rls_auto_enable() is an event-trigger helper; nobody needs to call it over the API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- 3. Size limits enforced by the database, not only by the input boxes.
--    Helpers live in a schema the API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.items_fit(arr text[], max_len int) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(char_length(x) <= max_len), true) from unnest(arr) as x
$$;
-- The checks run as the writing user, so they need to reach this one helper (and nothing else in the schema).
grant usage on schema private to authenticated;
revoke execute on function private.items_fit(text[], int) from public;
grant execute on function private.items_fit(text[], int) to authenticated;

alter table public.dreams
  add constraint dreams_title_len      check (char_length(title) <= 120),
  add constraint dreams_mood_len       check (char_length(mood) <= 40),
  add constraint dreams_reflection_len check (char_length(reflection) <= 2000),
  add constraint dreams_feelings_items check (private.items_fit(feelings, 40)),
  add constraint dreams_themes_size    check (cardinality(themes) <= 12 and private.items_fit(themes, 40)),
  add constraint dreams_symbols_size   check (cardinality(symbols) <= 12 and private.items_fit(symbols, 40)),
  add constraint dreams_emotions_size  check (cardinality(emotions) <= 12 and private.items_fit(emotions, 40));

alter table public.profiles
  add constraint profiles_display_name_len  check (char_length(display_name) <= 60),
  add constraint profiles_custom_feelings_items check (private.items_fit(custom_feelings, 40));

alter table public.insights
  add constraint insights_content_size check (octet_length(content::text) <= 50000);

-- 4. Per-user AI quota, so one account cannot run up the AI bill.
--    The usage log is not reachable over the API; only consume_ai_quota() touches it.
create table private.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index ai_usage_user_kind_time_idx on private.ai_usage (user_id, kind, created_at desc);
alter table private.ai_usage enable row level security;
revoke all on private.ai_usage from public, anon, authenticated;

-- Returns true and records the call if the signed-in user is under the limit for this kind of request.
create function public.consume_ai_quota(kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  max_calls int;
  win interval;
  used int;
begin
  if uid is null then return false; end if;
  case kind
    when 'feelings' then max_calls := 40; win := interval '1 hour';
    when 'dream'    then max_calls := 30; win := interval '1 hour';
    when 'insights' then max_calls := 10; win := interval '1 day';
    else return false;
  end case;

  -- Serialize concurrent calls from the same user so the count can't be raced.
  perform pg_advisory_xact_lock(hashtextextended(uid::text || kind, 0));

  delete from private.ai_usage u where u.user_id = uid and u.created_at < now() - interval '2 days';
  select count(*) into used from private.ai_usage u
    where u.user_id = uid and u.kind = consume_ai_quota.kind and u.created_at > now() - win;
  if used >= max_calls then return false; end if;

  insert into private.ai_usage (user_id, kind) values (uid, consume_ai_quota.kind);
  return true;
end $$;
revoke execute on function public.consume_ai_quota(text) from public, anon;
grant execute on function public.consume_ai_quota(text) to authenticated;

-- No-account Nocturne: anonymous users are free to make, so the per-person AI limits also get a cap for everyone together.
create index if not exists ai_usage_kind_time_idx on private.ai_usage (kind, created_at desc);

create or replace function public.consume_ai_quota(kind text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  max_calls int;
  win interval;
  overall int;   -- calls per day across all users
  used int;
begin
  if uid is null then return false; end if;
  case kind
    when 'feelings' then max_calls := 40; win := interval '1 hour'; overall := 600;
    when 'dream'    then max_calls := 30; win := interval '1 hour'; overall := 400;
    when 'insights' then max_calls := 10; win := interval '1 day';  overall := 150;
    else return false;
  end case;

  -- One lock per kind for everyone, so neither count can be raced.
  perform pg_advisory_xact_lock(hashtextextended('ai_quota:' || kind, 0));

  delete from private.ai_usage u where u.created_at < now() - interval '2 days';
  select count(*) into used from private.ai_usage u
    where u.kind = consume_ai_quota.kind and u.created_at > now() - interval '1 day';
  if used >= overall then return false; end if;

  select count(*) into used from private.ai_usage u
    where u.user_id = uid and u.kind = consume_ai_quota.kind and u.created_at > now() - win;
  if used >= max_calls then return false; end if;

  insert into private.ai_usage (user_id, kind) values (uid, consume_ai_quota.kind);
  return true;
end $$;

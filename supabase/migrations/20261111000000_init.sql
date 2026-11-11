-- Dream Journal schema. Every table is private to its owner via row level security.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  ai_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.dreams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dream_date date not null default current_date,
  title text,
  body text not null check (char_length(body) between 1 and 20000),
  mood text,
  lucid boolean not null default false,
  themes text[] not null default '{}',
  symbols text[] not null default '{}',
  emotions text[] not null default '{}',
  reflection text,
  analyzed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index dreams_user_date_idx on public.dreams (user_id, dream_date desc);

create table public.insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content jsonb not null,
  dream_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index insights_user_created_idx on public.insights (user_id, created_at desc);

-- Row level security: forced, and scoped to the signed-in owner only.
alter table public.profiles enable row level security;
alter table public.dreams   enable row level security;
alter table public.insights enable row level security;
alter table public.profiles force row level security;
alter table public.dreams   force row level security;
alter table public.insights force row level security;

-- Anonymous visitors get nothing at all.
revoke all on public.profiles, public.dreams, public.insights from anon;
grant select, insert, update, delete on public.profiles, public.dreams, public.insights to authenticated;

create policy "profiles: owner reads"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: owner inserts" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles: owner updates" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles: owner deletes" on public.profiles for delete to authenticated using ((select auth.uid()) = id);

create policy "dreams: owner reads"   on public.dreams for select to authenticated using ((select auth.uid()) = user_id);
create policy "dreams: owner inserts" on public.dreams for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dreams: owner updates" on public.dreams for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dreams: owner deletes" on public.dreams for delete to authenticated using ((select auth.uid()) = user_id);

create policy "insights: owner reads"   on public.insights for select to authenticated using ((select auth.uid()) = user_id);
create policy "insights: owner inserts" on public.insights for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "insights: owner deletes" on public.insights for delete to authenticated using ((select auth.uid()) = user_id);

-- Keep updated_at honest.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger dreams_touch   before update on public.dreams   for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- Create a profile row when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name')
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Lets a user erase their own account and, by cascade, every dream and insight.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

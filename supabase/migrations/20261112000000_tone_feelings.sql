-- How a dream felt (0 = nightmare … 100 = beautiful), how the dreamer woke, and their own feeling words.
alter table public.dreams
  add column if not exists tone smallint check (tone between 0 and 100),
  add column if not exists feelings text[] not null default '{}' check (cardinality(feelings) <= 12);

alter table public.profiles
  add column if not exists custom_feelings text[] not null default '{}' check (cardinality(custom_feelings) <= 40);

-- Carry the single "woke feeling" from earlier entries into the new list.
update public.dreams set feelings = array[mood] where mood is not null and cardinality(feelings) = 0;

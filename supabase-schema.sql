create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, business_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'business_name', ''))
  on conflict (id) do update
    set business_name = excluded.business_name;

  return new;
end;
$$;

drop trigger if exists create_profile_after_auth_signup on auth.users;

create trigger create_profile_after_auth_signup
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

create table if not exists customers (
  id text primary key,
  owner_id uuid default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  phone text not null default '',
  address text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists jobs (
  id text primary key,
  owner_id uuid default auth.uid() references auth.users(id) on delete cascade,
  customer_id text not null references customers(id) on delete cascade,
  service_type text not null,
  scheduled_date date not null,
  price numeric not null default 0,
  status text not null check (status in ('scheduled', 'completed', 'canceled')),
  paid boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table customers add column if not exists owner_id uuid default auth.uid() references auth.users(id) on delete cascade;
alter table jobs add column if not exists owner_id uuid default auth.uid() references auth.users(id) on delete cascade;

alter table profiles enable row level security;
alter table customers enable row level security;
alter table jobs enable row level security;

drop policy if exists "Profiles are private to owner" on profiles;
drop policy if exists "Customers are private to owner" on customers;
drop policy if exists "Customers can be created by owner" on customers;
drop policy if exists "Jobs are private to owner" on jobs;
drop policy if exists "Jobs can be created by owner" on jobs;

create policy "Profiles are private to owner"
on profiles
for all
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "Customers are private to owner"
on customers
for all
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

create policy "Jobs are private to owner"
on jobs
for all
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

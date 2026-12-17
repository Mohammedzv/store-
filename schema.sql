-- ELALMY STORE: run this entire script in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','customer')) default 'customer',
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('windows','android','code','web')),
  description text not null default '',
  price numeric(10,2) not null default 0 check (price >= 0),
  file_path text not null,
  file_name text not null default '',
  image_url text,
  image_path text,
  downloads bigint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique(user_id, product_id)
);

create or replace function public.is_store_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.user_roles where user_id = auth.uid() and role='admin'); $$;

alter table public.user_roles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;

drop policy if exists "role owner or admin read" on public.user_roles;
create policy "role owner or admin read" on public.user_roles for select to authenticated
using (user_id=auth.uid() or public.is_store_admin());
drop policy if exists "admin manages roles" on public.user_roles;
create policy "admin manages roles" on public.user_roles for all to authenticated
using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists "public reads active products" on public.products;
create policy "public reads active products" on public.products for select to anon, authenticated using (active=true or public.is_store_admin());
drop policy if exists "admin manages products" on public.products;
create policy "admin manages products" on public.products for all to authenticated
using (public.is_store_admin()) with check (public.is_store_admin());

drop policy if exists "customer reads own orders" on public.orders;
create policy "customer reads own orders" on public.orders for select to authenticated
using (user_id=auth.uid() or public.is_store_admin());
drop policy if exists "customer creates own orders" on public.orders;
create policy "customer creates own orders" on public.orders for insert to authenticated
with check (user_id=auth.uid() and status='pending');
drop policy if exists "admin updates orders" on public.orders;
create policy "admin updates orders" on public.orders for update to authenticated
using (public.is_store_admin()) with check (public.is_store_admin());

-- Buckets: private product files; public product images.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-files','product-files',false,52428800,null)
on conflict (id) do update set public=false,file_size_limit=52428800;
insert into storage.buckets (id,name,public,file_size_limit)
values ('product-images','product-images',true,5242880)
on conflict (id) do update set public=true,file_size_limit=5242880;

drop policy if exists "admin uploads product files" on storage.objects;
create policy "admin uploads product files" on storage.objects for insert to authenticated
with check (bucket_id='product-files' and public.is_store_admin());
drop policy if exists "admin manages product files" on storage.objects;
create policy "admin manages product files" on storage.objects for all to authenticated
using (bucket_id in ('product-files','product-images') and public.is_store_admin())
with check (bucket_id in ('product-files','product-images') and public.is_store_admin());
drop policy if exists "public reads product images" on storage.objects;
create policy "public reads product images" on storage.objects for select to anon,authenticated
using (bucket_id='product-images');
drop policy if exists "admin uploads product images" on storage.objects;
create policy "admin uploads product images" on storage.objects for insert to authenticated
with check (bucket_id='product-images' and public.is_store_admin());

-- After creating your account in the website, run this statement with your account UUID:
-- insert into public.user_roles(user_id,role) values ('YOUR-AUTH-USER-UUID','admin');

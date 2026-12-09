-- ============================================================================
-- Walco Serviços de Energia Elétrica — Controle de Acesso & Permissões (/app/)
-- Execute este script no SQL Editor do seu projeto Supabase ou via migration.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Perfis de Usuário (espelho seguro de auth.users)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  role text not null default 'cliente'
    check (role in ('admin', 'operador', 'cliente')),
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_profiles_role_active
  on public.user_profiles (role, is_active);

-- 2. Catálogo de Módulos / Aplicações do Portal
create table if not exists public.app_modules (
  slug text primary key,
  name text not null,
  description text not null default '',
  icon text not null default 'layout-dashboard',
  default_min_role text not null default 'operador'
    check (default_min_role in ('admin', 'operador', 'cliente')),
  is_enabled boolean not null default true,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);

-- 3. Matriz de Permissões Granulares por Usuário e Módulo
create table if not exists public.user_module_access (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  module_slug text not null references public.app_modules(slug) on delete cascade,
  can_view boolean not null default true,
  can_edit boolean not null default false,
  granted_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, module_slug)
);

create index if not exists idx_user_module_access_slug
  on public.user_module_access (module_slug);

-- 4. Log Auditável de Ações Administrativas de Acesso
create table if not exists public.access_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.user_profiles(id) on delete set null,
  target_user_id uuid references public.user_profiles(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_access_audit_logs_created_at
  on public.access_audit_logs (created_at desc);

-- ============================================================================
-- Funções & Triggers de Segurança
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_module_access_updated_at on public.user_module_access;
create trigger trg_user_module_access_updated_at
  before update on public.user_module_access
  for each row execute function public.set_updated_at();

-- Helper SECURITY DEFINER para checar se o usuário logado é Admin ativo sem recursão em RLS
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active = true
  );
$$;

revoke all on function public.is_active_admin() from public;
grant execute on function public.is_active_admin() to authenticated;

-- Impede que usuários autenticados não-admin alterem seu próprio papel, status ou e-mail via API
create or replace function public.prevent_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is not null and not public.is_active_admin() then
    if new.role is distinct from old.role
       or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email then
      raise exception 'Permissão insuficiente para alterar papel, status ou e-mail.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_privilege_escalation on public.user_profiles;
create trigger trg_prevent_privilege_escalation
  before update on public.user_profiles
  for each row execute function public.prevent_privilege_escalation();

-- Cria automaticamente o perfil quando uma conta é criada em auth.users
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_name text;
begin
  v_role := coalesce(new.raw_user_meta_data ->> 'role', 'cliente');
  if v_role not in ('admin', 'operador', 'cliente') then
    v_role := 'cliente';
  end if;

  v_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if v_name is null then
    v_name := split_part(coalesce(new.email, ''), '@', 1);
  end if;

  insert into public.user_profiles (id, email, full_name, role, is_active)
  values (new.id, coalesce(new.email, ''), v_name, v_role, true)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- RPC segura para registrar último acesso do próprio usuário autenticado
create or replace function public.record_my_login()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is null then
    return;
  end if;

  update public.user_profiles
  set last_login_at = now()
  where id = (select auth.uid())
    and is_active = true;
end;
$$;

revoke all on function public.record_my_login() from public;
grant execute on function public.record_my_login() to authenticated;

-- ============================================================================
-- Permissões da Data API (sempre protegidas por RLS abaixo)
-- ============================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete
  on public.user_profiles,
     public.app_modules,
     public.user_module_access,
     public.access_audit_logs
  to authenticated;

-- ============================================================================
-- Políticas de Row Level Security (RLS)
-- ============================================================================

alter table public.user_profiles enable row level security;
alter table public.app_modules enable row level security;
alter table public.user_module_access enable row level security;
alter table public.access_audit_logs enable row level security;

-- user_profiles
drop policy if exists "user_profiles_select_self_or_admin" on public.user_profiles;
create policy "user_profiles_select_self_or_admin"
  on public.user_profiles for select
  to authenticated
  using (id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "user_profiles_update_self_or_admin" on public.user_profiles;
create policy "user_profiles_update_self_or_admin"
  on public.user_profiles for update
  to authenticated
  using ((id = (select auth.uid()) and is_active = true) or public.is_active_admin())
  with check ((id = (select auth.uid()) and is_active = true) or public.is_active_admin());

-- app_modules (sem políticas permissivas duplicadas em SELECT)
drop policy if exists "app_modules_select_active_users" on public.app_modules;
create policy "app_modules_select_active_users"
  on public.app_modules for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_profiles up
      where up.id = (select auth.uid()) and up.is_active = true
    )
  );

drop policy if exists "app_modules_admin_all" on public.app_modules;
drop policy if exists "app_modules_admin_insert" on public.app_modules;
create policy "app_modules_admin_insert"
  on public.app_modules for insert
  to authenticated
  with check (public.is_active_admin());

drop policy if exists "app_modules_admin_update" on public.app_modules;
create policy "app_modules_admin_update"
  on public.app_modules for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "app_modules_admin_delete" on public.app_modules;
create policy "app_modules_admin_delete"
  on public.app_modules for delete
  to authenticated
  using (public.is_active_admin());

-- user_module_access (sem políticas permissivas duplicadas em SELECT)
drop policy if exists "user_module_access_select_self_or_admin" on public.user_module_access;
create policy "user_module_access_select_self_or_admin"
  on public.user_module_access for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_active_admin());

drop policy if exists "user_module_access_admin_all" on public.user_module_access;
drop policy if exists "user_module_access_admin_insert" on public.user_module_access;
create policy "user_module_access_admin_insert"
  on public.user_module_access for insert
  to authenticated
  with check (public.is_active_admin());

drop policy if exists "user_module_access_admin_update" on public.user_module_access;
create policy "user_module_access_admin_update"
  on public.user_module_access for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "user_module_access_admin_delete" on public.user_module_access;
create policy "user_module_access_admin_delete"
  on public.user_module_access for delete
  to authenticated
  using (public.is_active_admin());

-- access_audit_logs
drop policy if exists "access_audit_logs_admin_select" on public.access_audit_logs;
create policy "access_audit_logs_admin_select"
  on public.access_audit_logs for select
  to authenticated
  using (public.is_active_admin());

drop policy if exists "access_audit_logs_admin_insert" on public.access_audit_logs;
create policy "access_audit_logs_admin_insert"
  on public.access_audit_logs for insert
  to authenticated
  with check (public.is_active_admin());

-- ============================================================================
-- Seed inicial de módulos do Portal
-- ============================================================================

insert into public.app_modules (slug, name, description, icon, default_min_role, is_enabled, sort_order)
values
  (
    'painel',
    'Visão Geral',
    'Painel inicial do portal interno da Walco com atalhos para os módulos liberados.',
    'layout-dashboard',
    'cliente',
    true,
    10
  ),
  (
    'usuarios',
    'Usuários e Permissões',
    'Cadastro controlado, definição de papéis, bloqueio de contas e matriz de acesso aos módulos.',
    'users',
    'admin',
    true,
    90
  )
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  default_min_role = excluded.default_min_role,
  is_enabled = excluded.is_enabled,
  sort_order = excluded.sort_order;

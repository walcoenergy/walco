-- ============================================================================
-- Walco Serviços de Energia Elétrica — Módulo Calculadora Solar FV (/app/)
-- Execute após 001_walco_access_control.sql e 002_walco_harden_functions_and_indexes.sql.
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 1. Registra o módulo no catálogo de permissões do Portal
insert into public.app_modules (slug, name, description, icon, default_min_role, is_enabled, sort_order)
values (
  'calculadora-solar',
  'Calculadora Solar FV',
  'Estimativa de geração fotovoltaica, overload CC/CA, perda por clipping, sazonalidade e enquadramento na Lei 14.300.',
  'sun',
  'operador',
  true,
  20
)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  default_min_role = excluded.default_min_role,
  is_enabled = excluded.is_enabled,
  sort_order = excluded.sort_order;

-- 2. Função auxiliar no schema private (evita exposição RPC direta no PostgREST)
create or replace function private.has_module_access(
  p_slug text,
  p_require_edit boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select
    private.is_active_admin()
    or (
      exists (
        select 1
        from public.user_profiles up
        where up.id = (select auth.uid())
          and up.is_active = true
      )
      and exists (
        select 1
        from public.user_module_access uma
        where uma.user_id = (select auth.uid())
          and uma.module_slug = p_slug
          and uma.can_view = true
          and (not p_require_edit or uma.can_edit = true)
      )
    );
$$;

revoke all on function private.has_module_access(text, boolean) from public, anon;
grant execute on function private.has_module_access(text, boolean) to authenticated;

-- 3. Tabela de histórico de simulações da Calculadora Solar FV
create table if not exists public.solar_simulations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  project_name text not null,
  client_name text,
  city_key text not null,
  city_label text not null,
  is_custom_hsp boolean not null default false,
  hsp numeric(5,2) not null,
  dc_power_kwp numeric(10,2) not null,
  ac_power_kw numeric(10,2) not null,
  module_power_wp numeric(8,2),
  module_quantity int,
  inverter_unit_kw numeric(10,2),
  inverter_quantity int,
  pr_percent numeric(5,2) not null,
  tariff_brl numeric(8,4) not null,
  overload_percent numeric(8,2) not null,
  clipping_loss_percent numeric(5,2) not null,
  net_pr_percent numeric(5,2) not null,
  daily_kwh numeric(12,2) not null,
  monthly_kwh numeric(12,2) not null,
  annual_kwh numeric(14,2) not null,
  monthly_savings_brl numeric(14,2) not null,
  annual_savings_brl numeric(14,2) not null,
  regulatory_class text not null check (regulatory_class in ('microgeracao', 'minigeracao')),
  created_at timestamptz not null default now()
);

create index if not exists idx_solar_simulations_user_created
  on public.solar_simulations (user_id, created_at desc);

create index if not exists idx_solar_simulations_created
  on public.solar_simulations (created_at desc);

-- 4. Exposição na Data API + Row Level Security (RLS)
grant select, insert, delete on table public.solar_simulations to authenticated;

alter table public.solar_simulations enable row level security;

drop policy if exists "solar_simulations_select_permitted" on public.solar_simulations;
create policy "solar_simulations_select_permitted"
  on public.solar_simulations for select
  to authenticated
  using (
    private.is_active_admin()
    or (
      user_id = (select auth.uid())
      and private.has_module_access('calculadora-solar', false)
    )
  );

drop policy if exists "solar_simulations_insert_permitted" on public.solar_simulations;
create policy "solar_simulations_insert_permitted"
  on public.solar_simulations for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and private.has_module_access('calculadora-solar', true)
  );

drop policy if exists "solar_simulations_delete_permitted" on public.solar_simulations;
create policy "solar_simulations_delete_permitted"
  on public.solar_simulations for delete
  to authenticated
  using (
    private.is_active_admin()
    or (
      user_id = (select auth.uid())
      and private.has_module_access('calculadora-solar', true)
    )
  );

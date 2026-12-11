-- ============================================================================
-- Walco Serviços de Energia Elétrica — Módulo Propostas Comerciais (/app/)
-- Execute após 001_walco_access_control.sql, 002_walco_harden_functions_and_indexes.sql
-- e 003_solar_calculator_module.sql.
-- ============================================================================

-- 1. Registra o módulo no catálogo de permissões do Portal
insert into public.app_modules (slug, name, description, icon, default_min_role, is_enabled, sort_order)
values (
  'propostas',
  'Propostas Comerciais',
  'Emissão, histórico e exportação em PDF de propostas comerciais e técnicas da Walco.',
  'file-text',
  'operador',
  true,
  30
)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  default_min_role = excluded.default_min_role,
  is_enabled = excluded.is_enabled,
  sort_order = excluded.sort_order;

-- 2. Tabela de Propostas Comerciais
create table if not exists public.commercial_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  proposal_number text not null,
  title text not null,
  category text not null
    check (category in ('servicos_eletricos', 'solar_bess', 'projetos_laudos', 'adequacao_rsd', 'infraestrutura')),
  status text not null default 'rascunho'
    check (status in ('rascunho', 'enviada', 'aprovada', 'revisao', 'cancelada')),
  client_name text not null,
  client_contact text,
  client_document text,
  client_phone text,
  client_email text,
  client_address text,
  issue_date date not null default current_date,
  valid_until date,
  pricing_mode text not null default 'grouped'
    check (pricing_mode in ('grouped', 'itemized')),
  subtotal_brl numeric(14,2) not null default 0,
  discount_brl numeric(14,2) not null default 0,
  total_brl numeric(14,2) not null default 0,
  payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_commercial_proposals_updated_at on public.commercial_proposals;
create trigger trg_commercial_proposals_updated_at
  before update on public.commercial_proposals
  for each row execute function public.set_updated_at();

create index if not exists idx_commercial_proposals_user_updated
  on public.commercial_proposals (user_id, updated_at desc);

create index if not exists idx_commercial_proposals_status_updated
  on public.commercial_proposals (status, updated_at desc);

-- 3. Exposição na Data API + Row Level Security (RLS)
grant select, insert, update, delete on table public.commercial_proposals to authenticated;

alter table public.commercial_proposals enable row level security;

drop policy if exists "commercial_proposals_select_permitted" on public.commercial_proposals;
create policy "commercial_proposals_select_permitted"
  on public.commercial_proposals for select
  to authenticated
  using (
    private.is_active_admin()
    or (
      user_id = (select auth.uid())
      and private.has_module_access('propostas', false)
    )
  );

drop policy if exists "commercial_proposals_insert_permitted" on public.commercial_proposals;
create policy "commercial_proposals_insert_permitted"
  on public.commercial_proposals for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and private.has_module_access('propostas', true)
  );

drop policy if exists "commercial_proposals_update_permitted" on public.commercial_proposals;
create policy "commercial_proposals_update_permitted"
  on public.commercial_proposals for update
  to authenticated
  using (
    private.is_active_admin()
    or (
      user_id = (select auth.uid())
      and private.has_module_access('propostas', true)
    )
  )
  with check (
    private.is_active_admin()
    or (
      user_id = (select auth.uid())
      and private.has_module_access('propostas', true)
    )
  );

drop policy if exists "commercial_proposals_delete_permitted" on public.commercial_proposals;
create policy "commercial_proposals_delete_permitted"
  on public.commercial_proposals for delete
  to authenticated
  using (
    private.is_active_admin()
    or (
      user_id = (select auth.uid())
      and private.has_module_access('propostas', true)
    )
  );

-- ============================================================================
-- Walco Serviços de Energia Elétrica — Kanban estilo Trello em Propostas Comerciais
-- Execute após 004_commercial_proposals_module.sql.
-- ============================================================================

-- 1. Tabela dinâmica de colunas do Kanban (gerenciável por Admin)
create table if not exists public.proposal_kanban_stages (
  slug text primary key,
  title text not null,
  color_token text not null default 'slate'
    check (color_token in ('sky', 'indigo', 'violet', 'blue', 'emerald', 'teal', 'cyan', 'amber', 'orange', 'lime', 'rose', 'slate')),
  sort_order integer not null default 100,
  is_loss_stage boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_proposal_kanban_stages_updated_at on public.proposal_kanban_stages;
create trigger trg_proposal_kanban_stages_updated_at
  before update on public.proposal_kanban_stages
  for each row execute function public.set_updated_at();

create index if not exists idx_proposal_kanban_stages_active_order
  on public.proposal_kanban_stages (is_active, sort_order asc);

-- 2. Seed das 11 etapas oficiais do fluxo comercial e operacional
insert into public.proposal_kanban_stages (slug, title, color_token, sort_order, is_loss_stage, is_active)
values
  ('cliente_novo', 'Cliente Novo', 'sky', 10, false, true),
  ('em_orcamento', 'Em Orçamento', 'indigo', 20, false, true),
  ('orcamento_feito', 'Orçamento Feito', 'violet', 30, false, true),
  ('orcamento_enviado', 'Orçamento Enviado', 'blue', 40, false, true),
  ('fechado', 'Fechado', 'emerald', 50, false, true),
  ('faturamento', 'Faturamento', 'teal', 60, false, true),
  ('em_projeto', 'Em Projeto', 'cyan', 70, false, true),
  ('em_transporte', 'Em Transporte', 'amber', 80, false, true),
  ('em_instalacao', 'Em Instalação', 'orange', 90, false, true),
  ('homologacao', 'Homologação', 'lime', 100, false, true),
  ('perdido', 'Perdido', 'rose', 110, true, true)
on conflict (slug) do nothing;

-- 3. Evolução da tabela commercial_proposals preservando 100% dos registros existentes
alter table public.commercial_proposals
  drop constraint if exists commercial_proposals_status_check;

update public.commercial_proposals
set status = case status
  when 'rascunho' then 'em_orcamento'
  when 'revisao' then 'em_orcamento'
  when 'enviada' then 'orcamento_enviado'
  when 'aprovada' then 'fechado'
  when 'cancelada' then 'perdido'
  else status
end
where status in ('rascunho', 'revisao', 'enviada', 'aprovada', 'cancelada');

alter table public.commercial_proposals
  alter column status set default 'cliente_novo';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'commercial_proposals_status_fkey'
      and conrelid = 'public.commercial_proposals'::regclass
  ) then
    alter table public.commercial_proposals
      add constraint commercial_proposals_status_fkey
      foreign key (status)
      references public.proposal_kanban_stages(slug)
      on update cascade;
  end if;
end $$;

alter table public.commercial_proposals
  add column if not exists assigned_to uuid references public.user_profiles(id) on delete set null,
  add column if not exists stage_order integer not null default 0,
  add column if not exists loss_reason text,
  add column if not exists checklist jsonb not null default '[]'::jsonb,
  add column if not exists activity_notes jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'commercial_proposals_checklist_array_check'
      and conrelid = 'public.commercial_proposals'::regclass
  ) then
    alter table public.commercial_proposals
      add constraint commercial_proposals_checklist_array_check
      check (jsonb_typeof(checklist) = 'array');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'commercial_proposals_activity_notes_array_check'
      and conrelid = 'public.commercial_proposals'::regclass
  ) then
    alter table public.commercial_proposals
      add constraint commercial_proposals_activity_notes_array_check
      check (jsonb_typeof(activity_notes) = 'array');
  end if;
end $$;

create index if not exists idx_commercial_proposals_assigned_updated
  on public.commercial_proposals (assigned_to, updated_at desc);

create index if not exists idx_commercial_proposals_stage_order
  on public.commercial_proposals (status, stage_order asc, updated_at desc);

-- 4. RLS & Permissões para proposal_kanban_stages
grant select, insert, update, delete on table public.proposal_kanban_stages to authenticated;

alter table public.proposal_kanban_stages enable row level security;

drop policy if exists "proposal_kanban_stages_select_permitted" on public.proposal_kanban_stages;
create policy "proposal_kanban_stages_select_permitted"
  on public.proposal_kanban_stages for select
  to authenticated
  using (
    private.is_active_admin()
    or private.has_module_access('propostas', false)
  );

drop policy if exists "proposal_kanban_stages_insert_admin" on public.proposal_kanban_stages;
create policy "proposal_kanban_stages_insert_admin"
  on public.proposal_kanban_stages for insert
  to authenticated
  with check (private.is_active_admin());

drop policy if exists "proposal_kanban_stages_update_admin" on public.proposal_kanban_stages;
create policy "proposal_kanban_stages_update_admin"
  on public.proposal_kanban_stages for update
  to authenticated
  using (private.is_active_admin())
  with check (private.is_active_admin());

drop policy if exists "proposal_kanban_stages_delete_admin" on public.proposal_kanban_stages;
create policy "proposal_kanban_stages_delete_admin"
  on public.proposal_kanban_stages for delete
  to authenticated
  using (private.is_active_admin());

-- 5. RLS restrito por responsável para commercial_proposals (Admin vê tudo; Operador vê só os seus ou atribuídos)
drop policy if exists "commercial_proposals_select_permitted" on public.commercial_proposals;
create policy "commercial_proposals_select_permitted"
  on public.commercial_proposals for select
  to authenticated
  using (
    private.is_active_admin()
    or (
      (user_id = (select auth.uid()) or assigned_to = (select auth.uid()))
      and private.has_module_access('propostas', false)
    )
  );

drop policy if exists "commercial_proposals_insert_permitted" on public.commercial_proposals;
create policy "commercial_proposals_insert_permitted"
  on public.commercial_proposals for insert
  to authenticated
  with check (
    private.is_active_admin()
    or (
      user_id = (select auth.uid())
      and private.has_module_access('propostas', true)
    )
  );

drop policy if exists "commercial_proposals_update_permitted" on public.commercial_proposals;
create policy "commercial_proposals_update_permitted"
  on public.commercial_proposals for update
  to authenticated
  using (
    private.is_active_admin()
    or (
      (user_id = (select auth.uid()) or assigned_to = (select auth.uid()))
      and private.has_module_access('propostas', true)
    )
  )
  with check (
    private.is_active_admin()
    or (
      (user_id = (select auth.uid()) or assigned_to = (select auth.uid()))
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

-- 6. RPC segura para listar usuários ativos do Portal disponíveis para atribuição nos cartões
create or replace function public.list_proposal_assignees()
returns table (
  id uuid,
  full_name text,
  email text,
  role text
)
language sql
stable
security definer
set search_path = public, private
as $$
  select
    up.id,
    up.full_name,
    up.email,
    up.role
  from public.user_profiles up
  where up.is_active = true
    and (
      private.is_active_admin()
      or private.has_module_access('propostas', false)
    )
  order by up.full_name asc;
$$;

revoke all on function public.list_proposal_assignees() from public;
grant execute on function public.list_proposal_assignees() to authenticated;

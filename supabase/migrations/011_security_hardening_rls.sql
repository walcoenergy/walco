-- ============================================================================
-- Migration 011: Security Hardening (RLS, Horizontal Isolation, RPC & Trigger)
-- ============================================================================
-- 1. Restringe engineering_catalog_select para impedir vazamento de preços
--    internos do catálogo para usuários com role = 'cliente'.
-- 2. Aplica isolamento horizontal em proposal_cost_sheets e proposal_documents
--    (admin ativo ou operador dono/atribuído na proposta correspondente).
-- 3. Restringe public.list_proposal_assignees() a admin ativo ou operador com
--    acesso ao módulo 'propostas'.
-- 4. Força role = 'cliente' em public.handle_new_auth_user(), ignorando
--    raw_user_meta_data->>'role'.
-- ============================================================================

-- 1) Catálogo de engenharia: impedir acesso de 'cliente' mesmo com grant no módulo
drop policy if exists engineering_catalog_select on public.engineering_catalog_items;
create policy engineering_catalog_select
  on public.engineering_catalog_items for select
  to authenticated
  using (
    (select private.can_view_catalog())
    or (select private.can_manage_proposals())
  );

-- 2) Isolamento horizontal em public.proposal_cost_sheets
drop policy if exists proposal_cost_sheets_select on public.proposal_cost_sheets;
create policy proposal_cost_sheets_select
  on public.proposal_cost_sheets for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_cost_sheets.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

drop policy if exists proposal_cost_sheets_insert on public.proposal_cost_sheets;
create policy proposal_cost_sheets_insert
  on public.proposal_cost_sheets for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_cost_sheets.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

drop policy if exists proposal_cost_sheets_update on public.proposal_cost_sheets;
create policy proposal_cost_sheets_update
  on public.proposal_cost_sheets for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_cost_sheets.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_cost_sheets.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

drop policy if exists proposal_cost_sheets_delete on public.proposal_cost_sheets;
create policy proposal_cost_sheets_delete
  on public.proposal_cost_sheets for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_cost_sheets.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

-- 3) Isolamento horizontal em public.proposal_documents
drop policy if exists proposal_documents_select on public.proposal_documents;
create policy proposal_documents_select
  on public.proposal_documents for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_documents.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

drop policy if exists proposal_documents_insert on public.proposal_documents;
create policy proposal_documents_insert
  on public.proposal_documents for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_documents.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

drop policy if exists proposal_documents_update on public.proposal_documents;
create policy proposal_documents_update
  on public.proposal_documents for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_documents.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_documents.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

drop policy if exists proposal_documents_delete on public.proposal_documents;
create policy proposal_documents_delete
  on public.proposal_documents for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.can_manage_proposals())
      and exists (
        select 1
        from public.commercial_proposals cp
        where cp.id = proposal_documents.proposal_id
          and (
            cp.user_id = (select auth.uid())
            or cp.assigned_to = (select auth.uid())
          )
      )
    )
  );

-- 4) Restringir RPC list_proposal_assignees() a admin ativo ou operador com acesso a propostas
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
      or (
        private.current_user_role() = 'operador'
        and private.has_module_access('propostas', false)
      )
    )
  order by up.full_name asc;
$$;

revoke all on function public.list_proposal_assignees() from public;
grant execute on function public.list_proposal_assignees() to authenticated;

-- 5) Forçar role = 'cliente' em handle_new_auth_user() (ignorar raw_user_meta_data->>'role')
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if v_name is null then
    v_name := split_part(coalesce(new.email, ''), '@', 1);
  end if;

  insert into public.user_profiles (id, email, full_name, role, is_active)
  values (new.id, coalesce(new.email, ''), v_name, 'cliente', true)
  on conflict (id) do nothing;

  return new;
end;
$$;

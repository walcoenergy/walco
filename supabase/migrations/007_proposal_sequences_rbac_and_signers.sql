-- ============================================================================
-- 007: Sequência atômica de numeração de propostas, defaults de assinatura
--      por empresa emissora, vínculo de cliente e RLS estrito para RBAC.
-- ============================================================================

-- 1) Novas colunas em public.issuer_companies
alter table public.issuer_companies
  add column if not exists next_proposal_seq integer not null default 1 check (next_proposal_seq >= 1),
  add column if not exists default_signer_name text not null default '',
  add column if not exists default_signer_role text not null default '',
  add column if not exists default_signer_registration text not null default '';

-- Backfill dos defaults de assinatura da empresa padrão (se ainda vazios)
update public.issuer_companies
set
  default_signer_name = case when trim(default_signer_name) = '' then 'Wesley Costa' else default_signer_name end,
  default_signer_role = case when trim(default_signer_role) = '' then 'Responsável Técnico / Comercial' else default_signer_role end
where is_default = true;

-- Backfill da sequência a partir do maior sufixo numérico existente por empresa
with max_seqs as (
  select
    ic.id as company_id,
    coalesce(
      max(
        case
          when regexp_replace(cp.proposal_number, '-REV(-\d+)?$', '', 'i') ~ '-\d+$'
            then substring(regexp_replace(cp.proposal_number, '-REV(-\d+)?$', '', 'i') from '-(\d+)$')::integer
          else 0
        end
      ),
      0
    ) as max_seq
  from public.issuer_companies ic
  left join public.commercial_proposals cp
    on cp.issuer_company_id = ic.id
    or (
      cp.issuer_company_id is null
      and upper(split_part(cp.proposal_number, '-', 1)) = upper(ic.proposal_prefix)
    )
  group by ic.id
)
update public.issuer_companies ic
set next_proposal_seq = greatest(ic.next_proposal_seq, ms.max_seq + 1)
from max_seqs ms
where ic.id = ms.company_id;

-- 2) Helpers privados para RBAC rigoroso
create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select up.role::text
  from public.user_profiles up
  where up.id = (select auth.uid())
    and up.is_active = true
  limit 1;
$$;

create or replace function private.current_user_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(trim(coalesce(up.email, '')))
  from public.user_profiles up
  where up.id = (select auth.uid())
    and up.is_active = true
  limit 1;
$$;

-- 3) RPC atômica para alocar o próximo número sequencial por empresa emissora
create or replace function public.allocate_proposal_number(p_issuer_company_id uuid default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_prefix text;
  v_seq integer;
  v_date_part text;
begin
  if (select auth.uid()) is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if not (
    private.is_active_admin()
    or (
      private.current_user_role() = 'operador'
      and private.has_module_access('propostas', true)
    )
  ) then
    raise exception 'Permissão negada para gerar número de proposta.';
  end if;

  if p_issuer_company_id is not null then
    select id into v_company_id
    from public.issuer_companies
    where id = p_issuer_company_id
    limit 1;
  end if;

  if v_company_id is null then
    select id into v_company_id
    from public.issuer_companies
    where is_default = true
    limit 1;
  end if;

  if v_company_id is null then
    select id into v_company_id
    from public.issuer_companies
    where is_active = true
    order by sort_order asc, created_at asc
    limit 1;
  end if;

  if v_company_id is null then
    raise exception 'Nenhuma empresa emissora cadastrada.';
  end if;

  update public.issuer_companies
  set next_proposal_seq = greatest(next_proposal_seq, 1) + 1
  where id = v_company_id
  returning upper(proposal_prefix), next_proposal_seq - 1
  into v_prefix, v_seq;

  v_date_part := to_char(timezone('America/Sao_Paulo', now()), 'YYYY-MMDD');

  return format('%s-%s-%s', v_prefix, v_date_part, lpad(v_seq::text, 3, '0'));
end;
$$;

revoke all on function public.allocate_proposal_number(uuid) from public;
grant execute on function public.allocate_proposal_number(uuid) to authenticated;

-- 4) Vínculo explícito opcional de proposta com conta de cliente do portal
alter table public.commercial_proposals
  add column if not exists client_user_id uuid references auth.users(id) on delete set null;

create index if not exists idx_commercial_proposals_client_user_id
  on public.commercial_proposals (client_user_id);

-- 5) RPC segura para listar clientes ativos (sem relaxar RLS de user_profiles)
create or replace function public.list_portal_clients()
returns table (
  id uuid,
  full_name text,
  email text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is null then
    return;
  end if;

  if not (
    private.is_active_admin()
    or (
      private.current_user_role() = 'operador'
      and private.has_module_access('propostas', true)
    )
  ) then
    return;
  end if;

  return query
  select up.id, up.full_name, up.email
  from public.user_profiles up
  where up.role = 'cliente'
    and up.is_active = true
  order by up.full_name asc, up.email asc;
end;
$$;

revoke all on function public.list_portal_clients() from public;
grant execute on function public.list_portal_clients() to authenticated;

-- 6) RLS estrito em public.commercial_proposals
drop policy if exists commercial_proposals_select_permitted on public.commercial_proposals;
create policy commercial_proposals_select_permitted
  on public.commercial_proposals for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('propostas', false))
      and (
        user_id = (select auth.uid())
        or assigned_to = (select auth.uid())
      )
    )
    or (
      (select private.current_user_role()) = 'cliente'
      and (select private.has_module_access('propostas', false))
      and (
        client_user_id = (select auth.uid())
        or (
          coalesce(trim(client_email), '') <> ''
          and coalesce((select private.current_user_email()), '') <> ''
          and lower(trim(client_email)) = (select private.current_user_email())
        )
      )
    )
  );

drop policy if exists commercial_proposals_insert_permitted on public.commercial_proposals;
create policy commercial_proposals_insert_permitted
  on public.commercial_proposals for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('propostas', true))
      and user_id = (select auth.uid())
    )
  );

drop policy if exists commercial_proposals_update_permitted on public.commercial_proposals;
create policy commercial_proposals_update_permitted
  on public.commercial_proposals for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('propostas', true))
      and (
        user_id = (select auth.uid())
        or assigned_to = (select auth.uid())
      )
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('propostas', true))
      and (
        user_id = (select auth.uid())
        or assigned_to = (select auth.uid())
      )
    )
  );

drop policy if exists commercial_proposals_delete_permitted on public.commercial_proposals;
create policy commercial_proposals_delete_permitted
  on public.commercial_proposals for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('propostas', true))
      and user_id = (select auth.uid())
    )
  );

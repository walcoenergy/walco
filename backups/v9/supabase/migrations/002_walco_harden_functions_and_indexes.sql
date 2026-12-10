-- ============================================================================
-- Endurecimento de Segurança (Advisors 0028/0029) e Índices em FKs (0001)
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Helper interno fora do schema public exposto pelo PostgREST
create or replace function private.is_active_admin()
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

revoke all on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_admin() to authenticated;

-- Revoga acesso RPC desnecessário às trigger functions e à função antiga
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.prevent_privilege_escalation() from public, anon, authenticated;
revoke all on function public.record_my_login() from public, anon;
grant execute on function public.record_my_login() to authenticated;

-- Atualiza políticas para apontar para private.is_active_admin()
drop policy if exists "user_profiles_select_self_or_admin" on public.user_profiles;
create policy "user_profiles_select_self_or_admin"
  on public.user_profiles for select
  to authenticated
  using (id = (select auth.uid()) or private.is_active_admin());

drop policy if exists "user_profiles_update_self_or_admin" on public.user_profiles;
create policy "user_profiles_update_self_or_admin"
  on public.user_profiles for update
  to authenticated
  using ((id = (select auth.uid()) and is_active = true) or private.is_active_admin())
  with check ((id = (select auth.uid()) and is_active = true) or private.is_active_admin());

drop policy if exists "app_modules_admin_insert" on public.app_modules;
create policy "app_modules_admin_insert"
  on public.app_modules for insert
  to authenticated
  with check (private.is_active_admin());

drop policy if exists "app_modules_admin_update" on public.app_modules;
create policy "app_modules_admin_update"
  on public.app_modules for update
  to authenticated
  using (private.is_active_admin())
  with check (private.is_active_admin());

drop policy if exists "app_modules_admin_delete" on public.app_modules;
create policy "app_modules_admin_delete"
  on public.app_modules for delete
  to authenticated
  using (private.is_active_admin());

drop policy if exists "user_module_access_select_self_or_admin" on public.user_module_access;
create policy "user_module_access_select_self_or_admin"
  on public.user_module_access for select
  to authenticated
  using (user_id = (select auth.uid()) or private.is_active_admin());

drop policy if exists "user_module_access_admin_insert" on public.user_module_access;
create policy "user_module_access_admin_insert"
  on public.user_module_access for insert
  to authenticated
  with check (private.is_active_admin());

drop policy if exists "user_module_access_admin_update" on public.user_module_access;
create policy "user_module_access_admin_update"
  on public.user_module_access for update
  to authenticated
  using (private.is_active_admin())
  with check (private.is_active_admin());

drop policy if exists "user_module_access_admin_delete" on public.user_module_access;
create policy "user_module_access_admin_delete"
  on public.user_module_access for delete
  to authenticated
  using (private.is_active_admin());

drop policy if exists "access_audit_logs_admin_select" on public.access_audit_logs;
create policy "access_audit_logs_admin_select"
  on public.access_audit_logs for select
  to authenticated
  using (private.is_active_admin());

drop policy if exists "access_audit_logs_admin_insert" on public.access_audit_logs;
create policy "access_audit_logs_admin_insert"
  on public.access_audit_logs for insert
  to authenticated
  with check (private.is_active_admin());

-- Atualiza trigger function para usar private.is_active_admin() e remove versão pública
create or replace function public.prevent_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if (select auth.uid()) is not null and not private.is_active_admin() then
    if new.role is distinct from old.role
       or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email then
      raise exception 'Permissão insuficiente para alterar papel, status ou e-mail.';
    end if;
  end if;
  return new;
end;
$$;

drop function if exists public.is_active_admin();

-- Índices para cobrir todas as Foreign Keys (Performance Advisor 0001)
create index if not exists idx_access_audit_logs_actor_id
  on public.access_audit_logs (actor_id);

create index if not exists idx_access_audit_logs_target_user_id
  on public.access_audit_logs (target_user_id);

create index if not exists idx_user_module_access_granted_by
  on public.user_module_access (granted_by);

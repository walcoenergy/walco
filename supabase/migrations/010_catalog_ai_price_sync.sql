-- ============================================================================
-- 010: Atualização automática quinzenal (15 dias) por IA do Catálogo & Preços
--      com fontes/lojas homologadas, histórico de preços, notificações de
--      leitura no login e agendamento via pg_cron + pg_net.
-- ============================================================================

-- 1) Extensões necessárias para agendamento e chamada HTTP interna
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- 2) Helpers privados de autorização do Catálogo (RBAC estrito — cliente negado)
create or replace function private.can_view_catalog()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    private.is_active_admin()
    or (
      private.current_user_role() = 'operador'
      and private.has_module_access('catalogo', false)
    );
$$;

create or replace function private.can_manage_catalog()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    private.is_active_admin()
    or (
      private.current_user_role() = 'operador'
      and private.has_module_access('catalogo', true)
    );
$$;

-- 3) Tabela de lojas, distribuidores B2B e fabricantes homologados
create table if not exists public.catalog_trusted_sources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (
    kind in (
      'store_local_open',
      'store_national_open',
      'wholesaler_b2b',
      'manufacturer'
    )
  ),
  name text not null,
  domain text not null default '',
  city_state text not null default '',
  categories text[] not null default '{}'::text[],
  priority integer not null default 100,
  is_active boolean not null default true,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catalog_trusted_sources_kind_name_key unique (kind, name)
);

create index if not exists idx_catalog_trusted_sources_kind_active_priority
  on public.catalog_trusted_sources (kind, is_active, priority asc, name asc);

drop trigger if exists trg_catalog_trusted_sources_updated_at on public.catalog_trusted_sources;
create trigger trg_catalog_trusted_sources_updated_at
  before update on public.catalog_trusted_sources
  for each row execute function public.set_updated_at();

alter table public.catalog_trusted_sources enable row level security;

drop policy if exists catalog_trusted_sources_select on public.catalog_trusted_sources;
create policy catalog_trusted_sources_select
  on public.catalog_trusted_sources for select
  to authenticated
  using ((select private.can_view_catalog()));

drop policy if exists catalog_trusted_sources_insert on public.catalog_trusted_sources;
create policy catalog_trusted_sources_insert
  on public.catalog_trusted_sources for insert
  to authenticated
  with check ((select private.can_manage_catalog()));

drop policy if exists catalog_trusted_sources_update on public.catalog_trusted_sources;
create policy catalog_trusted_sources_update
  on public.catalog_trusted_sources for update
  to authenticated
  using ((select private.can_manage_catalog()))
  with check ((select private.can_manage_catalog()));

drop policy if exists catalog_trusted_sources_delete on public.catalog_trusted_sources;
create policy catalog_trusted_sources_delete
  on public.catalog_trusted_sources for delete
  to authenticated
  using ((select private.can_manage_catalog()));

-- Seed completo aprovado de lojas locais/regionais (GO), nacionais, B2B e fabricantes 1ª linha
insert into public.catalog_trusted_sources (kind, name, domain, city_state, categories, priority, notes)
values
  -- Lojas locais / regionais Goiânia-GO com preço aberto
  ('store_local_open', 'Leroy Merlin', 'leroymerlin.com.br', 'Goiânia-GO', '{}'::text[], 10, 'Loja física em Goiânia-GO com preços públicos online.'),
  ('store_local_open', 'Eletro Energia', 'eletroenergia.com.br', 'Goiânia-GO', '{}'::text[], 12, 'Loja especializada em materiais elétricos em Goiânia-GO com e-commerce aberto.'),
  ('store_local_open', 'Corrêa Materiais Elétricos', 'correamte.com.br', 'Goiânia / Aparecida de Goiânia-GO', '{}'::text[], 14, 'Rede regional com estoque técnico e preços online.'),
  ('store_local_open', 'Eletro Transol', 'eletrotransol.com.br', 'Goiânia-GO', '{}'::text[], 16, 'Setor Coimbra — Goiânia-GO, materiais elétricos com preço público.'),
  ('store_local_open', 'Irmãos Soares', 'irmaossoares.com.br', 'Goiânia-GO', '{}'::text[], 20, 'Home center regional de Goiás com preços abertos online.'),
  ('store_local_open', 'Campeão da Construção', 'campeaodaconstrucao.com.br', 'Goiânia-GO', '{}'::text[], 22, 'Rede de Goiás / Centro-Oeste com preços abertos.'),

  -- Lojas nacionais especializadas com preço aberto
  ('store_national_open', 'Loja Elétrica', 'lojaeletrica.com.br', 'Nacional', '{}'::text[], 40, 'Grande distribuidor online de materiais elétricos industriais e prediais.'),
  ('store_national_open', 'Andra Materiais Elétricos', 'andra.com.br', 'Nacional', '{}'::text[], 42, 'E-commerce técnico nacional com preços abertos.'),
  ('store_national_open', 'Santil', 'santil.com.br', 'Nacional', '{}'::text[], 44, 'Referência nacional em materiais elétricos com preço público.'),
  ('store_national_open', 'Dimensional / Sonepar', 'dimensionalstoreb2b.com.br', 'Nacional', '{}'::text[], 48, 'Portal B2B/online com linha industrial de 1ª linha.'),
  ('store_national_open', 'Loja Oficial Clamper', 'lojaclamper.com.br', 'Nacional', array['dps','string_box'], 50, 'Canal oficial do fabricante para DPS e String Box.'),
  ('store_national_open', 'Loja Oficial Prysmian', 'lojaprysmian.com.br', 'Nacional', array['cabo_ca','cabo_cc'], 52, 'Canal oficial do fabricante para cabos CA e solar CC.'),
  ('store_national_open', 'Obramax', 'obramax.com.br', 'Nacional', '{}'::text[], 56, 'Atacarejo técnico da construção civil com preços transparentes.'),
  ('store_national_open', 'EletroAgora', 'eletroagora.com.br', 'Nacional', '{}'::text[], 60, 'E-commerce nacional de materiais elétricos.'),
  ('store_national_open', 'PJNeblina', 'pjneblina.com.br', 'Nacional', '{}'::text[], 62, 'Loja técnica de materiais elétricos online.'),

  -- Distribuidores B2B de Goiânia-GO (referência de cotação PDF/WhatsApp)
  ('wholesaler_b2b', 'Makro Service', 'makroservice.com.br', 'Goiânia-GO', '{}'::text[], 80, 'Distribuidor B2B em Goiânia — cotação sob consulta (PDF/WhatsApp).'),
  ('wholesaler_b2b', 'Ajel Materiais Elétricos', 'ajel.com.br', 'Goiânia-GO', '{}'::text[], 82, 'Atacadista técnico em Goiânia — cotação sob consulta.'),
  ('wholesaler_b2b', 'Portal Distribuidora', 'portaldistribuidora.com.br', 'Goiânia-GO', '{}'::text[], 84, 'Distribuidora em Goiânia — cotação sob consulta.'),
  ('wholesaler_b2b', 'Adeel Materiais Elétricos', 'adeel.com.br', 'Goiânia-GO', '{}'::text[], 86, 'Distribuidor em Goiânia — cotação sob consulta.'),
  ('wholesaler_b2b', 'ALR Elétrica', 'alreletrica.com.br', 'Goiânia-GO', '{}'::text[], 88, 'Distribuidor técnico em Goiânia — cotação sob consulta.'),

  -- Fabricantes 1ª linha homologados (ABNT / INMETRO / Qualifio)
  ('manufacturer', 'Prysmian', '', '1ª Linha', array['cabo_ca','cabo_cc'], 10, 'Cabos 100% cobre CA e solar CC.'),
  ('manufacturer', 'Nexans', '', '1ª Linha', array['cabo_ca','cabo_cc'], 12, 'Cabos 100% cobre CA e solar CC.'),
  ('manufacturer', 'Cobrecom', '', '1ª Linha', array['cabo_ca','cabo_cc'], 14, 'Cabos 100% cobre certificados Qualifio.'),
  ('manufacturer', 'Sil', '', '1ª Linha', array['cabo_ca'], 16, 'Cabos flexíveis 100% cobre ABNT/INMETRO.'),
  ('manufacturer', 'Corfio', '', '1ª Linha', array['cabo_ca'], 18, 'Cabos flexíveis 100% cobre.'),
  ('manufacturer', 'Conduspar', '', '1ª Linha', array['cabo_ca','cabo_cc'], 20, 'Cabos CA e solar CC 100% cobre.'),
  ('manufacturer', 'Stäubli', '', '1ª Linha', array['conector'], 22, 'Conectores fotovoltaicos originais.'),
  ('manufacturer', 'Weidmüller', '', '1ª Linha', array['conector','dps'], 24, 'Conectores e proteções industriais.'),
  ('manufacturer', 'Projoy', '', '1ª Linha', array['conector','string_box'], 26, 'Seccionamento CC, conectores e string box.'),
  ('manufacturer', 'Schneider Electric', '', '1ª Linha', array['disjuntor_ca','dps','quadro'], 28, 'Disjuntores DIN/Caixa Moldada, DPS e quadros.'),
  ('manufacturer', 'ABB', '', '1ª Linha', array['disjuntor_ca','dps','quadro'], 30, 'Disjuntores, DPS e quadros de distribuição.'),
  ('manufacturer', 'Siemens', '', '1ª Linha', array['disjuntor_ca'], 32, 'Disjuntores DIN e Caixa Moldada.'),
  ('manufacturer', 'WEG', '', '1ª Linha', array['disjuntor_ca','dps'], 34, 'Disjuntores e dispositivos de proteção contra surtos.'),
  ('manufacturer', 'Eaton', '', '1ª Linha', array['disjuntor_ca'], 36, 'Disjuntores industriais e residenciais.'),
  ('manufacturer', 'Legrand', '', '1ª Linha', array['disjuntor_ca','quadro'], 38, 'Disjuntores e quadros.'),
  ('manufacturer', 'Cemar Legrand', '', '1ª Linha', array['quadro'], 40, 'Quadros de distribuição e QGBT metálicos.'),
  ('manufacturer', 'Steck', '', '1ª Linha', array['disjuntor_ca','dps','quadro'], 42, 'Linha DIN, DPS e quadros.'),
  ('manufacturer', 'Soprano', '', '1ª Linha', array['disjuntor_ca'], 44, 'Disjuntores DIN certificados.'),
  ('manufacturer', 'Clamper', '', '1ª Linha', array['dps','string_box'], 46, 'DPS CA/CC e String Boxes.'),
  ('manufacturer', 'Phoenix Contact', '', '1ª Linha', array['dps'], 48, 'DPS industrial e solar.'),
  ('manufacturer', 'DEHN', '', '1ª Linha', array['dps'], 50, 'DPS de alta performance.'),
  ('manufacturer', 'Finder', '', '1ª Linha', array['dps'], 52, 'DPS e relés industriais.'),
  ('manufacturer', 'Brum', '', '1ª Linha', array['quadro'], 54, 'Quadros metálicos e de distribuição.'),
  ('manufacturer', 'Tramontina', '', '1ª Linha', array['quadro','eletroduto'], 56, 'Quadros e eletrodutos.'),
  ('manufacturer', 'Tigre', '', '1ª Linha', array['eletroduto'], 58, 'Eletrodutos PVC rígido e corrugado.'),
  ('manufacturer', 'Amanco Wavin', '', '1ª Linha', array['eletroduto'], 60, 'Eletrodutos PVC.'),
  ('manufacturer', 'Krona', '', '1ª Linha', array['eletroduto'], 62, 'Eletrodutos PVC.'),
  ('manufacturer', 'Daisa', '', '1ª Linha', array['eletroduto'], 64, 'Eletrodutos metálicos e acessórios.'),
  ('manufacturer', 'Wetzel', '', '1ª Linha', array['eletroduto'], 66, 'Conduletes e acessórios metálicos.'),
  ('manufacturer', 'Eletropoll', '', '1ª Linha', array['eletroduto'], 68, 'Infraestrutura e eletrodutos metálicos.'),
  ('manufacturer', 'Delga', '', '1ª Linha', array['eletroduto'], 70, 'Eletrodutos galvanizados/zincados.')
on conflict (kind, name) do nothing;

-- 4) Configurações singleton de automação quinzenal por IA
create table if not exists public.catalog_ai_sync_settings (
  id integer primary key default 1 check (id = 1),
  frequency text not null default 'biweekly' check (frequency in ('manual', 'weekly', 'biweekly', 'monthly')),
  interval_days integer not null default 15 check (interval_days between 1 and 90),
  approval_mode text not null default 'auto_within_limit' check (approval_mode in ('auto_within_limit', 'review_all')),
  max_auto_variation_pct numeric(6,2) not null default 25.00 check (max_auto_variation_pct between 1 and 100),
  prioritize_goiania_stores boolean not null default true,
  last_run_id uuid null,
  last_run_at timestamptz null,
  last_run_status text not null default 'idle' check (last_run_status in ('idle', 'running', 'success', 'partial', 'error')),
  last_run_trigger text null check (last_run_trigger in ('cron', 'manual')),
  last_run_updated_count integer not null default 0,
  last_run_suggested_count integer not null default 0,
  last_run_summary jsonb not null default '{}'::jsonb,
  next_run_at timestamptz null default (now() + interval '15 days'),
  updated_by uuid null references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.catalog_ai_sync_settings (id)
values (1)
on conflict (id) do nothing;

drop trigger if exists trg_catalog_ai_sync_settings_updated_at on public.catalog_ai_sync_settings;
create trigger trg_catalog_ai_sync_settings_updated_at
  before update on public.catalog_ai_sync_settings
  for each row execute function public.set_updated_at();

alter table public.catalog_ai_sync_settings enable row level security;

drop policy if exists catalog_ai_sync_settings_select on public.catalog_ai_sync_settings;
create policy catalog_ai_sync_settings_select
  on public.catalog_ai_sync_settings for select
  to authenticated
  using ((select private.can_view_catalog()));

drop policy if exists catalog_ai_sync_settings_update on public.catalog_ai_sync_settings;
create policy catalog_ai_sync_settings_update
  on public.catalog_ai_sync_settings for update
  to authenticated
  using ((select private.can_manage_catalog()))
  with check ((select private.can_manage_catalog()));

-- 5) Colunas de sugestão e auditoria de IA em engineering_catalog_items
alter table public.engineering_catalog_items
  add column if not exists ai_suggested_price_brl numeric(14,2) null,
  add column if not exists ai_suggested_source text null,
  add column if not exists ai_suggested_url text null,
  add column if not exists ai_suggested_brand text null,
  add column if not exists ai_suggested_at timestamptz null,
  add column if not exists ai_confidence text null,
  add column if not exists ai_notes text null,
  add column if not exists last_ai_updated_at timestamptz null;

-- 6) Histórico completo de alterações de preço
create table if not exists public.catalog_price_history (
  id uuid primary key default gen_random_uuid(),
  catalog_item_id uuid null references public.engineering_catalog_items(id) on delete set null,
  item_key text not null,
  item_name text not null,
  previous_price_brl numeric(14,2) not null,
  new_price_brl numeric(14,2) not null,
  variation_pct numeric(8,2) not null default 0,
  origin text not null check (origin in ('manual', 'ia_web', 'cotacao_fornecedor')),
  source_name text not null default '',
  source_url text not null default '',
  brand text not null default '',
  run_id uuid null,
  changed_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_catalog_price_history_created_at
  on public.catalog_price_history (created_at desc);

create index if not exists idx_catalog_price_history_item_created
  on public.catalog_price_history (catalog_item_id, created_at desc);

alter table public.catalog_price_history enable row level security;

drop policy if exists catalog_price_history_select on public.catalog_price_history;
create policy catalog_price_history_select
  on public.catalog_price_history for select
  to authenticated
  using ((select private.can_view_catalog()));

drop policy if exists catalog_price_history_insert on public.catalog_price_history;
create policy catalog_price_history_insert
  on public.catalog_price_history for insert
  to authenticated
  with check ((select private.can_manage_catalog()));

-- 7) Registro por usuário de ciência do último aviso de atualização do catálogo
create table if not exists public.catalog_sync_notification_reads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_run_at timestamptz not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_catalog_sync_notification_reads_updated_at on public.catalog_sync_notification_reads;
create trigger trg_catalog_sync_notification_reads_updated_at
  before update on public.catalog_sync_notification_reads
  for each row execute function public.set_updated_at();

alter table public.catalog_sync_notification_reads enable row level security;

drop policy if exists catalog_sync_notification_reads_select on public.catalog_sync_notification_reads;
create policy catalog_sync_notification_reads_select
  on public.catalog_sync_notification_reads for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists catalog_sync_notification_reads_insert on public.catalog_sync_notification_reads;
create policy catalog_sync_notification_reads_insert
  on public.catalog_sync_notification_reads for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists catalog_sync_notification_reads_update on public.catalog_sync_notification_reads;
create policy catalog_sync_notification_reads_update
  on public.catalog_sync_notification_reads for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 8) Segredo interno no Vault para autenticação do pg_cron na Edge Function
do $$
declare
  v_exists boolean;
begin
  select exists(
    select 1 from vault.secrets where name = 'catalog_ai_sync_cron_secret'
  ) into v_exists;

  if not v_exists then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'catalog_ai_sync_cron_secret',
      'Internal auth secret for pg_cron catalog AI price sync'
    );
  end if;
end;
$$;

create or replace function public.verify_catalog_cron_secret(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  v_secret text;
begin
  if p_token is null or length(trim(p_token)) = 0 then
    return false;
  end if;

  select decrypted_secret
  into v_secret
  from vault.decrypted_secrets
  where name = 'catalog_ai_sync_cron_secret'
  limit 1;

  if v_secret is null then
    return false;
  end if;

  return p_token = v_secret;
end;
$$;

revoke all on function public.verify_catalog_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_catalog_cron_secret(text) to service_role;

-- 9) Dispatcher chamado diariamente pelo pg_cron; dispara a Edge Function quando vence o intervalo (padrão 15 dias)
create or replace function private.dispatch_due_catalog_ai_sync()
returns void
language plpgsql
security definer
set search_path = public, vault, extensions
as $$
declare
  v_settings public.catalog_ai_sync_settings%rowtype;
  v_secret text;
begin
  select * into v_settings
  from public.catalog_ai_sync_settings
  where id = 1
  limit 1;

  if not found then
    return;
  end if;

  if v_settings.frequency = 'manual' then
    return;
  end if;

  if v_settings.last_run_status = 'running' and v_settings.updated_at > (now() - interval '30 minutes') then
    return;
  end if;

  if v_settings.next_run_at is not null and now() < v_settings.next_run_at then
    return;
  end if;

  select decrypted_secret
  into v_secret
  from vault.decrypted_secrets
  where name = 'catalog_ai_sync_cron_secret'
  limit 1;

  if v_secret is null then
    return;
  end if;

  perform net.http_post(
    url := 'https://dvlwhyknkztprfegjrzi.supabase.co/functions/v1/refresh-catalog-prices',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-catalog-cron-secret', v_secret
    ),
    body := jsonb_build_object('trigger', 'cron')
  );
end;
$$;

revoke all on function private.dispatch_due_catalog_ai_sync() from public, anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'walco-catalog-ai-price-sync'
  limit 1;

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'walco-catalog-ai-price-sync',
    '0 7 * * *',
    $cmd$select private.dispatch_due_catalog_ai_sync();$cmd$
  );
end;
$$;

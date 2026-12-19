-- ============================================================================
-- 008: Engenharia de Custos (planilha interna isolada do cliente),
--      Catálogo & Preços, Documentos privados da proposta e módulo 'catalogo'.
-- ============================================================================

-- 1) Helper privado: quem pode gerenciar custos, documentos e orçamentos internos
create or replace function private.can_manage_proposals()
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
      and private.has_module_access('propostas', true)
    );
$$;

-- 2) Módulo separado no Portal: Catálogo & Preços
insert into public.app_modules (slug, name, description, icon, default_min_role, is_enabled, sort_order)
values (
  'catalogo',
  'Catálogo & Preços',
  'Insumos elétricos, mão de obra, rateios, BDI e impostos padrão para composição de custos.',
  'wrench',
  'operador',
  true,
  35
)
on conflict (slug) do nothing;

-- 3) Tabela de catálogo de insumos, mão de obra, rateios e parâmetros
create table if not exists public.engineering_catalog_items (
  id uuid primary key default gen_random_uuid(),
  category text not null check (
    category in (
      'cabo_ca',
      'cabo_cc',
      'disjuntor_ca',
      'dps',
      'quadro',
      'eletroduto',
      'string_box',
      'conector',
      'mao_de_obra',
      'rateio',
      'parametro',
      'insumo_geral'
    )
  ),
  item_key text not null unique,
  name text not null,
  unit text not null default 'un',
  spec jsonb not null default '{}'::jsonb,
  price_brl numeric(14, 2) not null default 0 check (price_brl >= 0),
  supplier text not null default '',
  price_reviewed_at timestamptz null,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_engineering_catalog_category_order
  on public.engineering_catalog_items (category, sort_order asc, name asc);

drop trigger if exists trg_engineering_catalog_items_updated_at on public.engineering_catalog_items;
create trigger trg_engineering_catalog_items_updated_at
  before update on public.engineering_catalog_items
  for each row execute function public.set_updated_at();

alter table public.engineering_catalog_items enable row level security;

drop policy if exists engineering_catalog_select on public.engineering_catalog_items;
create policy engineering_catalog_select
  on public.engineering_catalog_items for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (select private.has_module_access('catalogo', false))
    or (select private.can_manage_proposals())
  );

drop policy if exists engineering_catalog_insert on public.engineering_catalog_items;
create policy engineering_catalog_insert
  on public.engineering_catalog_items for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('catalogo', true))
    )
  );

drop policy if exists engineering_catalog_update on public.engineering_catalog_items;
create policy engineering_catalog_update
  on public.engineering_catalog_items for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('catalogo', true))
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('catalogo', true))
    )
  );

drop policy if exists engineering_catalog_delete on public.engineering_catalog_items;
create policy engineering_catalog_delete
  on public.engineering_catalog_items for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.current_user_role()) = 'operador'
      and (select private.has_module_access('catalogo', true))
    )
  );

-- 4) Seed inicial com preços de referência (price_reviewed_at = null)
insert into public.engineering_catalog_items (category, item_key, name, unit, spec, price_brl, sort_order)
values
  -- Cabos CA
  ('cabo_ca', 'cabo_ca:2.5', 'Cabo Flexível Cobre 0,6/1kV 2,5 mm²', 'm', '{"mm2":2.5}'::jsonb, 3.20, 10),
  ('cabo_ca', 'cabo_ca:4',   'Cabo Flexível Cobre 0,6/1kV 4 mm²',   'm', '{"mm2":4}'::jsonb,   5.00, 20),
  ('cabo_ca', 'cabo_ca:6',   'Cabo Flexível Cobre 0,6/1kV 6 mm²',   'm', '{"mm2":6}'::jsonb,   7.50, 30),
  ('cabo_ca', 'cabo_ca:10',  'Cabo Flexível Cobre 0,6/1kV 10 mm²',  'm', '{"mm2":10}'::jsonb, 12.50, 40),
  ('cabo_ca', 'cabo_ca:16',  'Cabo Flexível Cobre 0,6/1kV 16 mm²',  'm', '{"mm2":16}'::jsonb, 19.00, 50),
  ('cabo_ca', 'cabo_ca:25',  'Cabo Flexível Cobre 0,6/1kV 25 mm²',  'm', '{"mm2":25}'::jsonb, 30.00, 60),
  ('cabo_ca', 'cabo_ca:35',  'Cabo Flexível Cobre 0,6/1kV 35 mm²',  'm', '{"mm2":35}'::jsonb, 41.00, 70),
  ('cabo_ca', 'cabo_ca:50',  'Cabo Flexível Cobre 0,6/1kV 50 mm²',  'm', '{"mm2":50}'::jsonb, 58.00, 80),
  ('cabo_ca', 'cabo_ca:70',  'Cabo Flexível Cobre 0,6/1kV 70 mm²',  'm', '{"mm2":70}'::jsonb, 82.00, 90),
  ('cabo_ca', 'cabo_ca:95',  'Cabo Flexível Cobre 0,6/1kV 95 mm²',  'm', '{"mm2":95}'::jsonb, 112.00, 100),
  ('cabo_ca', 'cabo_ca:120', 'Cabo Flexível Cobre 0,6/1kV 120 mm²', 'm', '{"mm2":120}'::jsonb, 140.00, 110),
  ('cabo_ca', 'cabo_ca:150', 'Cabo Flexível Cobre 0,6/1kV 150 mm²', 'm', '{"mm2":150}'::jsonb, 175.00, 120),
  ('cabo_ca', 'cabo_ca:185', 'Cabo Flexível Cobre 0,6/1kV 185 mm²', 'm', '{"mm2":185}'::jsonb, 215.00, 130),
  ('cabo_ca', 'cabo_ca:240', 'Cabo Flexível Cobre 0,6/1kV 240 mm²', 'm', '{"mm2":240}'::jsonb, 280.00, 140),

  -- Cabos CC & Conectores
  ('cabo_cc',  'cabo_cc:4',       'Cabo Solar CC 1,8kV 4 mm² (UV)', 'm',   '{"mm2":4}'::jsonb, 6.50, 10),
  ('cabo_cc',  'cabo_cc:6',       'Cabo Solar CC 1,8kV 6 mm² (UV)', 'm',   '{"mm2":6}'::jsonb, 8.50, 20),
  ('conector', 'conector:mc4_par','Conector Fotovoltaico (par)',    'par', '{}'::jsonb,       18.00, 10),

  -- Disjuntores DIN Curva C — 2P
  ('disjuntor_ca', 'disjuntor:2P:10',  'Disjuntor DIN Curva C 2P 10A',  'un', '{"poles":2,"amps":10}'::jsonb,  45.00, 10),
  ('disjuntor_ca', 'disjuntor:2P:16',  'Disjuntor DIN Curva C 2P 16A',  'un', '{"poles":2,"amps":16}'::jsonb,  45.00, 20),
  ('disjuntor_ca', 'disjuntor:2P:20',  'Disjuntor DIN Curva C 2P 20A',  'un', '{"poles":2,"amps":20}'::jsonb,  45.00, 30),
  ('disjuntor_ca', 'disjuntor:2P:25',  'Disjuntor DIN Curva C 2P 25A',  'un', '{"poles":2,"amps":25}'::jsonb,  45.00, 40),
  ('disjuntor_ca', 'disjuntor:2P:32',  'Disjuntor DIN Curva C 2P 32A',  'un', '{"poles":2,"amps":32}'::jsonb,  45.00, 50),
  ('disjuntor_ca', 'disjuntor:2P:40',  'Disjuntor DIN Curva C 2P 40A',  'un', '{"poles":2,"amps":40}'::jsonb,  75.00, 60),
  ('disjuntor_ca', 'disjuntor:2P:50',  'Disjuntor DIN Curva C 2P 50A',  'un', '{"poles":2,"amps":50}'::jsonb,  75.00, 70),
  ('disjuntor_ca', 'disjuntor:2P:63',  'Disjuntor DIN Curva C 2P 63A',  'un', '{"poles":2,"amps":63}'::jsonb,  75.00, 80),
  ('disjuntor_ca', 'disjuntor:2P:70',  'Disjuntor DIN Curva C 2P 70A',  'un', '{"poles":2,"amps":70}'::jsonb,  140.00, 90),
  ('disjuntor_ca', 'disjuntor:2P:80',  'Disjuntor DIN Curva C 2P 80A',  'un', '{"poles":2,"amps":80}'::jsonb,  140.00, 100),
  ('disjuntor_ca', 'disjuntor:2P:100', 'Disjuntor DIN Curva C 2P 100A', 'un', '{"poles":2,"amps":100}'::jsonb, 220.00, 110),
  ('disjuntor_ca', 'disjuntor:2P:125', 'Disjuntor DIN Curva C 2P 125A', 'un', '{"poles":2,"amps":125}'::jsonb, 220.00, 120),

  -- Disjuntores DIN Curva C — 3P
  ('disjuntor_ca', 'disjuntor:3P:10',  'Disjuntor DIN Curva C 3P 10A',  'un', '{"poles":3,"amps":10}'::jsonb,  75.00, 210),
  ('disjuntor_ca', 'disjuntor:3P:16',  'Disjuntor DIN Curva C 3P 16A',  'un', '{"poles":3,"amps":16}'::jsonb,  75.00, 220),
  ('disjuntor_ca', 'disjuntor:3P:20',  'Disjuntor DIN Curva C 3P 20A',  'un', '{"poles":3,"amps":20}'::jsonb,  75.00, 230),
  ('disjuntor_ca', 'disjuntor:3P:25',  'Disjuntor DIN Curva C 3P 25A',  'un', '{"poles":3,"amps":25}'::jsonb,  75.00, 240),
  ('disjuntor_ca', 'disjuntor:3P:32',  'Disjuntor DIN Curva C 3P 32A',  'un', '{"poles":3,"amps":32}'::jsonb,  75.00, 250),
  ('disjuntor_ca', 'disjuntor:3P:40',  'Disjuntor DIN Curva C 3P 40A',  'un', '{"poles":3,"amps":40}'::jsonb,  120.00, 260),
  ('disjuntor_ca', 'disjuntor:3P:50',  'Disjuntor DIN Curva C 3P 50A',  'un', '{"poles":3,"amps":50}'::jsonb,  120.00, 270),
  ('disjuntor_ca', 'disjuntor:3P:63',  'Disjuntor DIN Curva C 3P 63A',  'un', '{"poles":3,"amps":63}'::jsonb,  120.00, 280),
  ('disjuntor_ca', 'disjuntor:3P:70',  'Disjuntor DIN Curva C 3P 70A',  'un', '{"poles":3,"amps":70}'::jsonb,  210.00, 290),
  ('disjuntor_ca', 'disjuntor:3P:80',  'Disjuntor DIN Curva C 3P 80A',  'un', '{"poles":3,"amps":80}'::jsonb,  210.00, 300),
  ('disjuntor_ca', 'disjuntor:3P:100', 'Disjuntor DIN Curva C 3P 100A', 'un', '{"poles":3,"amps":100}'::jsonb, 330.00, 310),
  ('disjuntor_ca', 'disjuntor:3P:125', 'Disjuntor DIN Curva C 3P 125A', 'un', '{"poles":3,"amps":125}'::jsonb, 330.00, 320),

  -- Disjuntores Caixa Moldada — 3P
  ('disjuntor_ca', 'disjuntor:3P:150', 'Disjuntor Caixa Moldada 3P 150A', 'un', '{"poles":3,"amps":150}'::jsonb, 900.00, 410),
  ('disjuntor_ca', 'disjuntor:3P:175', 'Disjuntor Caixa Moldada 3P 175A', 'un', '{"poles":3,"amps":175}'::jsonb, 900.00, 420),
  ('disjuntor_ca', 'disjuntor:3P:200', 'Disjuntor Caixa Moldada 3P 200A', 'un', '{"poles":3,"amps":200}'::jsonb, 900.00, 430),
  ('disjuntor_ca', 'disjuntor:3P:225', 'Disjuntor Caixa Moldada 3P 225A', 'un', '{"poles":3,"amps":225}'::jsonb, 900.00, 440),
  ('disjuntor_ca', 'disjuntor:3P:250', 'Disjuntor Caixa Moldada 3P 250A', 'un', '{"poles":3,"amps":250}'::jsonb, 900.00, 450),
  ('disjuntor_ca', 'disjuntor:3P:300', 'Disjuntor Caixa Moldada 3P 300A', 'un', '{"poles":3,"amps":300}'::jsonb, 1900.00, 460),
  ('disjuntor_ca', 'disjuntor:3P:350', 'Disjuntor Caixa Moldada 3P 350A', 'un', '{"poles":3,"amps":350}'::jsonb, 1900.00, 470),
  ('disjuntor_ca', 'disjuntor:3P:400', 'Disjuntor Caixa Moldada 3P 400A', 'un', '{"poles":3,"amps":400}'::jsonb, 1900.00, 480),
  ('disjuntor_ca', 'disjuntor:3P:500', 'Disjuntor Caixa Moldada 3P 500A', 'un', '{"poles":3,"amps":500}'::jsonb, 3800.00, 490),
  ('disjuntor_ca', 'disjuntor:3P:630', 'Disjuntor Caixa Moldada 3P 630A', 'un', '{"poles":3,"amps":630}'::jsonb, 3800.00, 500),

  -- DPS
  ('dps', 'dps:275V',     'DPS Classe II 275V 20kA (por polo)', 'un', '{"voltage":275,"kind":"ac"}'::jsonb,  55.00, 10),
  ('dps', 'dps:440V',     'DPS Classe II 440V 20kA (por polo)', 'un', '{"voltage":440,"kind":"ac"}'::jsonb,  75.00, 20),
  ('dps', 'dps_cc:1000V', 'DPS CC 1000V por MPPT',              'un', '{"voltage":1000,"kind":"dc"}'::jsonb, 160.00, 30),

  -- Quadros & String Box
  ('quadro',     'quadro:12',       'Quadro de Distribuição de Sobrepor 12 módulos DIN', 'un', '{"modules":12}'::jsonb, 180.00, 10),
  ('quadro',     'quadro:24',       'Quadro de Distribuição de Sobrepor 24 módulos DIN', 'un', '{"modules":24}'::jsonb, 320.00, 20),
  ('quadro',     'quadro:36',       'Quadro de Distribuição de Sobrepor 36 módulos DIN', 'un', '{"modules":36}'::jsonb, 480.00, 30),
  ('quadro',     'quadro:48',       'Quadro de Distribuição de Sobrepor 48 módulos DIN', 'un', '{"modules":48}'::jsonb, 650.00, 40),
  ('quadro',     'quadro:72',       'Painel Metálico 72+ módulos',                       'un', '{"modules":72}'::jsonb, 1400.00, 50),
  ('string_box', 'string_box:caixa','Caixa String Box CC (IP65)',                        'un', '{}'::jsonb,             250.00, 10),

  -- Eletrodutos: PVC Rígido Roscável (base)
  ('eletroduto', 'eletroduto:pvc_rigido:3/4"',   'Eletroduto PVC Rígido Roscável 3/4"',   'm', '{"material":"pvc_rigido","size":"3/4\""}'::jsonb,   6.00, 10),
  ('eletroduto', 'eletroduto:pvc_rigido:1"',     'Eletroduto PVC Rígido Roscável 1"',     'm', '{"material":"pvc_rigido","size":"1\""}'::jsonb,     8.50, 20),
  ('eletroduto', 'eletroduto:pvc_rigido:1.1/4"', 'Eletroduto PVC Rígido Roscável 1.1/4"', 'm', '{"material":"pvc_rigido","size":"1.1/4\""}'::jsonb, 12.00, 30),
  ('eletroduto', 'eletroduto:pvc_rigido:1.1/2"', 'Eletroduto PVC Rígido Roscável 1.1/2"', 'm', '{"material":"pvc_rigido","size":"1.1/2\""}'::jsonb, 15.00, 40),
  ('eletroduto', 'eletroduto:pvc_rigido:2"',     'Eletroduto PVC Rígido Roscável 2"',     'm', '{"material":"pvc_rigido","size":"2\""}'::jsonb,     22.00, 50),
  ('eletroduto', 'eletroduto:pvc_rigido:2.1/2"', 'Eletroduto PVC Rígido Roscável 2.1/2"', 'm', '{"material":"pvc_rigido","size":"2.1/2\""}'::jsonb, 35.00, 60),
  ('eletroduto', 'eletroduto:pvc_rigido:3"',     'Eletroduto PVC Rígido Roscável 3"',     'm', '{"material":"pvc_rigido","size":"3\""}'::jsonb,     48.00, 70),
  ('eletroduto', 'eletroduto:pvc_rigido:4"',     'Eletroduto PVC Rígido Roscável 4"',     'm', '{"material":"pvc_rigido","size":"4\""}'::jsonb,     75.00, 80),

  -- Eletrodutos: Flexível Corrugado/Copex (x0.7)
  ('eletroduto', 'eletroduto:copex:3/4"',   'Eletroduto Flexível Corrugado/Copex 3/4"',   'm', '{"material":"copex","size":"3/4\""}'::jsonb,   4.20, 110),
  ('eletroduto', 'eletroduto:copex:1"',     'Eletroduto Flexível Corrugado/Copex 1"',     'm', '{"material":"copex","size":"1\""}'::jsonb,     5.95, 120),
  ('eletroduto', 'eletroduto:copex:1.1/4"', 'Eletroduto Flexível Corrugado/Copex 1.1/4"', 'm', '{"material":"copex","size":"1.1/4\""}'::jsonb, 8.40, 130),
  ('eletroduto', 'eletroduto:copex:1.1/2"', 'Eletroduto Flexível Corrugado/Copex 1.1/2"', 'm', '{"material":"copex","size":"1.1/2\""}'::jsonb, 10.50, 140),
  ('eletroduto', 'eletroduto:copex:2"',     'Eletroduto Flexível Corrugado/Copex 2"',     'm', '{"material":"copex","size":"2\""}'::jsonb,     15.40, 150),
  ('eletroduto', 'eletroduto:copex:2.1/2"', 'Eletroduto Flexível Corrugado/Copex 2.1/2"', 'm', '{"material":"copex","size":"2.1/2\""}'::jsonb, 24.50, 160),
  ('eletroduto', 'eletroduto:copex:3"',     'Eletroduto Flexível Corrugado/Copex 3"',     'm', '{"material":"copex","size":"3\""}'::jsonb,     33.60, 170),
  ('eletroduto', 'eletroduto:copex:4"',     'Eletroduto Flexível Corrugado/Copex 4"',     'm', '{"material":"copex","size":"4\""}'::jsonb,     52.50, 180),

  -- Eletrodutos: Zincado Leve (x2.2)
  ('eletroduto', 'eletroduto:zincado:3/4"',   'Eletroduto Zincado Leve 3/4"',   'm', '{"material":"zincado","size":"3/4\""}'::jsonb,   13.20, 210),
  ('eletroduto', 'eletroduto:zincado:1"',     'Eletroduto Zincado Leve 1"',     'm', '{"material":"zincado","size":"1\""}'::jsonb,     18.70, 220),
  ('eletroduto', 'eletroduto:zincado:1.1/4"', 'Eletroduto Zincado Leve 1.1/4"', 'm', '{"material":"zincado","size":"1.1/4\""}'::jsonb, 26.40, 230),
  ('eletroduto', 'eletroduto:zincado:1.1/2"', 'Eletroduto Zincado Leve 1.1/2"', 'm', '{"material":"zincado","size":"1.1/2\""}'::jsonb, 33.00, 240),
  ('eletroduto', 'eletroduto:zincado:2"',     'Eletroduto Zincado Leve 2"',     'm', '{"material":"zincado","size":"2\""}'::jsonb,     48.40, 250),
  ('eletroduto', 'eletroduto:zincado:2.1/2"', 'Eletroduto Zincado Leve 2.1/2"', 'm', '{"material":"zincado","size":"2.1/2\""}'::jsonb, 77.00, 260),
  ('eletroduto', 'eletroduto:zincado:3"',     'Eletroduto Zincado Leve 3"',     'm', '{"material":"zincado","size":"3\""}'::jsonb,     105.60, 270),
  ('eletroduto', 'eletroduto:zincado:4"',     'Eletroduto Zincado Leve 4"',     'm', '{"material":"zincado","size":"4\""}'::jsonb,     165.00, 280),

  -- Eletrodutos: Galvanizado a Fogo (x3.0)
  ('eletroduto', 'eletroduto:galvanizado:3/4"',   'Eletroduto Galvanizado a Fogo 3/4"',   'm', '{"material":"galvanizado","size":"3/4\""}'::jsonb,   18.00, 310),
  ('eletroduto', 'eletroduto:galvanizado:1"',     'Eletroduto Galvanizado a Fogo 1"',     'm', '{"material":"galvanizado","size":"1\""}'::jsonb,     25.50, 320),
  ('eletroduto', 'eletroduto:galvanizado:1.1/4"', 'Eletroduto Galvanizado a Fogo 1.1/4"', 'm', '{"material":"galvanizado","size":"1.1/4\""}'::jsonb, 36.00, 330),
  ('eletroduto', 'eletroduto:galvanizado:1.1/2"', 'Eletroduto Galvanizado a Fogo 1.1/2"', 'm', '{"material":"galvanizado","size":"1.1/2\""}'::jsonb, 45.00, 340),
  ('eletroduto', 'eletroduto:galvanizado:2"',     'Eletroduto Galvanizado a Fogo 2"',     'm', '{"material":"galvanizado","size":"2\""}'::jsonb,     66.00, 350),
  ('eletroduto', 'eletroduto:galvanizado:2.1/2"', 'Eletroduto Galvanizado a Fogo 2.1/2"', 'm', '{"material":"galvanizado","size":"2.1/2\""}'::jsonb, 105.00, 360),
  ('eletroduto', 'eletroduto:galvanizado:3"',     'Eletroduto Galvanizado a Fogo 3"',     'm', '{"material":"galvanizado","size":"3\""}'::jsonb,     144.00, 370),
  ('eletroduto', 'eletroduto:galvanizado:4"',     'Eletroduto Galvanizado a Fogo 4"',     'm', '{"material":"galvanizado","size":"4\""}'::jsonb,     225.00, 380),

  -- Mão de obra
  ('mao_de_obra', 'mo:instalacao_modulo',      'Instalação eletromecânica (por módulo)', 'mod', '{}'::jsonb, 170.00, 10),
  ('mao_de_obra', 'mo:transporte_limpeza_dia', 'Transporte e limpeza da obra',           'dia', '{}'::jsonb, 454.95, 20),

  -- Rateios indiretos
  ('rateio', 'rateio:ferramentas', 'Ferramentas manuais [rateio]',     'un', '{}'::jsonb, 15.00, 10),
  ('rateio', 'rateio:epi',         'EPI [rateio]',                     'un', '{}'::jsonb, 10.00, 20),
  ('rateio', 'rateio:supervisao',  'Supervisão de campo [rateio]',     'un', '{}'::jsonb, 25.00, 30),
  ('rateio', 'rateio:mobilizacao', 'Mobilização / logística [rateio]', 'un', '{}'::jsonb, 15.00, 40),

  -- Parâmetros padrão
  ('parametro', 'param:bdi_pct',                  'BDI padrão (%)',                             '%', '{}'::jsonb, 19.00, 10),
  ('parametro', 'param:impostos_pct',             'Impostos padrão (%)',                        '%', '{}'::jsonb, 16.33, 20),
  ('parametro', 'param:contingencia_pct',         'Contingência técnica padrão (%)',            '%', '{}'::jsonb,  3.20, 30),
  ('parametro', 'param:sobra_cabo_pct',           'Sobra / reserva de cabos (%)',               '%', '{}'::jsonb, 10.00, 40),
  ('parametro', 'param:queda_tensao_max_pct',     'Queda de tensão máxima permitida (%)',       '%', '{}'::jsonb,  2.00, 50),
  ('parametro', 'param:acessorios_eletroduto_pct','Acessórios e conexões de eletroduto (%)',    '%', '{}'::jsonb, 30.00, 60),
  ('parametro', 'param:inversor_ate_qdc_m',       'Distância padrão inversor até QDC (m)',      'm', '{}'::jsonb,  5.00, 70),
  ('parametro', 'param:qdc_ate_conexao_m',        'Distância padrão QDC até ponto de conexão',  'm', '{}'::jsonb, 20.00, 80)
on conflict (item_key) do nothing;

-- 5) Planilha interna de custos (isolada de commercial_proposals.payload)
create table if not exists public.proposal_cost_sheets (
  proposal_id uuid primary key references public.commercial_proposals(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_by uuid null references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_proposal_cost_sheets_updated_at on public.proposal_cost_sheets;
create trigger trg_proposal_cost_sheets_updated_at
  before update on public.proposal_cost_sheets
  for each row execute function public.set_updated_at();

alter table public.proposal_cost_sheets enable row level security;

drop policy if exists proposal_cost_sheets_select on public.proposal_cost_sheets;
create policy proposal_cost_sheets_select
  on public.proposal_cost_sheets for select
  to authenticated
  using ((select private.can_manage_proposals()));

drop policy if exists proposal_cost_sheets_insert on public.proposal_cost_sheets;
create policy proposal_cost_sheets_insert
  on public.proposal_cost_sheets for insert
  to authenticated
  with check ((select private.can_manage_proposals()));

drop policy if exists proposal_cost_sheets_update on public.proposal_cost_sheets;
create policy proposal_cost_sheets_update
  on public.proposal_cost_sheets for update
  to authenticated
  using ((select private.can_manage_proposals()))
  with check ((select private.can_manage_proposals()));

drop policy if exists proposal_cost_sheets_delete on public.proposal_cost_sheets;
create policy proposal_cost_sheets_delete
  on public.proposal_cost_sheets for delete
  to authenticated
  using ((select private.can_manage_proposals()));

-- 6) Documentos anexos privados da proposta
create table if not exists public.proposal_documents (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.commercial_proposals(id) on delete cascade,
  uploaded_by uuid null references auth.users(id) on delete set null,
  doc_type text not null check (
    doc_type in ('orcamento_fornecedor', 'datasheet', 'fatura', 'levantamento', 'outro')
  ),
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_proposal_documents_proposal_id
  on public.proposal_documents (proposal_id);

alter table public.proposal_documents enable row level security;

drop policy if exists proposal_documents_select on public.proposal_documents;
create policy proposal_documents_select
  on public.proposal_documents for select
  to authenticated
  using ((select private.can_manage_proposals()));

drop policy if exists proposal_documents_insert on public.proposal_documents;
create policy proposal_documents_insert
  on public.proposal_documents for insert
  to authenticated
  with check ((select private.can_manage_proposals()));

drop policy if exists proposal_documents_update on public.proposal_documents;
create policy proposal_documents_update
  on public.proposal_documents for update
  to authenticated
  using ((select private.can_manage_proposals()))
  with check ((select private.can_manage_proposals()));

drop policy if exists proposal_documents_delete on public.proposal_documents;
create policy proposal_documents_delete
  on public.proposal_documents for delete
  to authenticated
  using ((select private.can_manage_proposals()));

-- 7) Bucket privado para documentos e orçamentos de fornecedores
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'proposal-documents',
  'proposal-documents',
  false,
  15728640,
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do nothing;

drop policy if exists proposal_documents_storage_select on storage.objects;
create policy proposal_documents_storage_select
  on storage.objects for select
  to authenticated
  using (bucket_id = 'proposal-documents' and (select private.can_manage_proposals()));

drop policy if exists proposal_documents_storage_insert on storage.objects;
create policy proposal_documents_storage_insert
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'proposal-documents' and (select private.can_manage_proposals()));

drop policy if exists proposal_documents_storage_update on storage.objects;
create policy proposal_documents_storage_update
  on storage.objects for update
  to authenticated
  using (bucket_id = 'proposal-documents' and (select private.can_manage_proposals()))
  with check (bucket_id = 'proposal-documents' and (select private.can_manage_proposals()));

drop policy if exists proposal_documents_storage_delete on storage.objects;
create policy proposal_documents_storage_delete
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'proposal-documents' and (select private.can_manage_proposals()));

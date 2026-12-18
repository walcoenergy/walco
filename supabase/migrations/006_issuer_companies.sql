-- ============================================================================
-- Multi-Empresa Emissora: cadastro, logos no Storage e vínculo nas propostas
-- ============================================================================

create table if not exists public.issuer_companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  brand_name text not null,
  legal_name text not null,
  slogan text not null default '',
  cnpj text not null default '',
  address text not null default '',
  location text not null default '',
  phone_display text not null default '',
  whatsapp_digits text not null default '',
  email text not null default '',
  website_url text not null default '',
  logo_light_url text not null default '',
  logo_dark_url text not null default '',
  primary_color text not null default '#051C3D',
  accent_color text not null default '#6EC414',
  proposal_prefix text not null unique check (proposal_prefix ~ '^[A-Z]{2,5}$'),
  is_default boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists issuer_companies_single_default
  on public.issuer_companies (is_default)
  where is_default;

create trigger issuer_companies_set_updated_at
  before update on public.issuer_companies
  for each row
  execute function public.set_updated_at();

alter table public.issuer_companies enable row level security;

create policy issuer_companies_select
  on public.issuer_companies for select
  to authenticated
  using (true);

create policy issuer_companies_admin_insert
  on public.issuer_companies for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy issuer_companies_admin_update
  on public.issuer_companies for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy issuer_companies_admin_delete
  on public.issuer_companies for delete
  to authenticated
  using ((select private.is_active_admin()));

insert into public.issuer_companies (
  slug,
  brand_name,
  legal_name,
  slogan,
  location,
  phone_display,
  whatsapp_digits,
  email,
  website_url,
  logo_light_url,
  logo_dark_url,
  proposal_prefix,
  is_default,
  sort_order
)
values (
  'walco',
  'Walco',
  'Walco Serviços de Energia Elétrica',
  'Soluções em Energia',
  'Goiânia, Região Metropolitana e todo o estado de Goiás',
  '(62) 99617-3322',
  '5562996173322',
  'contato@walco.com.br',
  'https://walco.com.br',
  '/brand/walco-logo-light.png',
  '/brand/walco-logo-dark.png',
  'WLC',
  true,
  10
)
on conflict (slug) do nothing;

alter table public.commercial_proposals
  add column if not exists issuer_company_id uuid references public.issuer_companies(id) on delete set null;

update public.commercial_proposals
set issuer_company_id = (select id from public.issuer_companies where slug = 'walco')
where issuer_company_id is null;

create index if not exists commercial_proposals_issuer_idx
  on public.commercial_proposals (issuer_company_id);

-- Storage bucket para logos das empresas emissoras (leitura pública p/ PDF, escrita apenas admin)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issuer-logos', 'issuer-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists issuer_logos_public_read on storage.objects;
create policy issuer_logos_public_read
  on storage.objects for select
  using (bucket_id = 'issuer-logos');

drop policy if exists issuer_logos_admin_insert on storage.objects;
create policy issuer_logos_admin_insert
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'issuer-logos' and (select private.is_active_admin()));

drop policy if exists issuer_logos_admin_update on storage.objects;
create policy issuer_logos_admin_update
  on storage.objects for update
  to authenticated
  using (bucket_id = 'issuer-logos' and (select private.is_active_admin()));

drop policy if exists issuer_logos_admin_delete on storage.objects;
create policy issuer_logos_admin_delete
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'issuer-logos' and (select private.is_active_admin()));

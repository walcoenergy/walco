import { COMPANY_CONFIG } from '../../config/company';
import { supabase } from '../lib/supabase';
import type {
  IssuerCompanyRecord,
  IssuerCompanySnapshot,
} from '../modules/proposals/proposalTypes';

export const WALCO_DEFAULT_ISSUER: IssuerCompanySnapshot = {
  id: null,
  brandName: COMPANY_CONFIG.brandName,
  legalName: COMPANY_CONFIG.commercialIdentity,
  slogan: COMPANY_CONFIG.slogan,
  cnpj: COMPANY_CONFIG.contact.registration || '',
  address: '',
  location: COMPANY_CONFIG.contact.location,
  phoneDisplay: COMPANY_CONFIG.contact.phoneDisplay,
  whatsappDigits: COMPANY_CONFIG.contact.whatsappDigits,
  email: COMPANY_CONFIG.contact.email,
  websiteUrl: COMPANY_CONFIG.websiteUrl,
  logoLightUrl: '/brand/walco-logo-light.png',
  logoDarkUrl: '/brand/walco-logo-dark.png',
  primaryColor: '#051C3D',
  accentColor: '#6EC414',
  proposalPrefix: 'WLC',
  defaultSignerName: 'Wesley Costa',
  defaultSignerRole: 'Responsável Técnico / Comercial',
  defaultSignerRegistration: '',
};

const FALLBACK_ISSUER_RECORD: IssuerCompanyRecord = {
  id: 'walco-default',
  slug: 'walco',
  brand_name: WALCO_DEFAULT_ISSUER.brandName,
  legal_name: WALCO_DEFAULT_ISSUER.legalName,
  slogan: WALCO_DEFAULT_ISSUER.slogan,
  cnpj: WALCO_DEFAULT_ISSUER.cnpj,
  address: WALCO_DEFAULT_ISSUER.address,
  location: WALCO_DEFAULT_ISSUER.location,
  phone_display: WALCO_DEFAULT_ISSUER.phoneDisplay,
  whatsapp_digits: WALCO_DEFAULT_ISSUER.whatsappDigits,
  email: WALCO_DEFAULT_ISSUER.email,
  website_url: WALCO_DEFAULT_ISSUER.websiteUrl,
  logo_light_url: WALCO_DEFAULT_ISSUER.logoLightUrl,
  logo_dark_url: WALCO_DEFAULT_ISSUER.logoDarkUrl,
  primary_color: WALCO_DEFAULT_ISSUER.primaryColor,
  accent_color: WALCO_DEFAULT_ISSUER.accentColor,
  proposal_prefix: WALCO_DEFAULT_ISSUER.proposalPrefix,
  next_proposal_seq: 1,
  default_signer_name: WALCO_DEFAULT_ISSUER.defaultSignerName ?? '',
  default_signer_role: WALCO_DEFAULT_ISSUER.defaultSignerRole ?? '',
  default_signer_registration: WALCO_DEFAULT_ISSUER.defaultSignerRegistration ?? '',
  is_default: true,
  is_active: true,
  sort_order: 10,
  created_at: new Date(0).toISOString(),
  updated_at: new Date(0).toISOString(),
};

const ACCEPTED_LOGO_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

export function recordToSnapshot(rec: IssuerCompanyRecord): IssuerCompanySnapshot {
  return {
    id: rec.id === FALLBACK_ISSUER_RECORD.id ? null : rec.id,
    brandName: rec.brand_name || WALCO_DEFAULT_ISSUER.brandName,
    legalName: rec.legal_name || rec.brand_name || WALCO_DEFAULT_ISSUER.legalName,
    slogan: rec.slogan ?? '',
    cnpj: rec.cnpj ?? '',
    address: rec.address ?? '',
    location: rec.location ?? '',
    phoneDisplay: rec.phone_display ?? '',
    whatsappDigits: rec.whatsapp_digits ?? '',
    email: rec.email ?? '',
    websiteUrl: rec.website_url ?? '',
    logoLightUrl: rec.logo_light_url || rec.logo_dark_url || '',
    logoDarkUrl: rec.logo_dark_url || rec.logo_light_url || '',
    primaryColor: rec.primary_color || '#051C3D',
    accentColor: rec.accent_color || '#6EC414',
    proposalPrefix: (rec.proposal_prefix || 'WLC').toUpperCase(),
    defaultSignerName: rec.default_signer_name ?? '',
    defaultSignerRole: rec.default_signer_role ?? '',
    defaultSignerRegistration: rec.default_signer_registration ?? '',
  };
}

export function getDefaultIssuer(list: IssuerCompanyRecord[]): IssuerCompanyRecord | null {
  if (!list || list.length === 0) return null;
  return list.find((c) => c.is_default && c.is_active) ?? list.find((c) => c.is_default) ?? list[0];
}

export function makeIssuerSlug(brandName: string): string {
  const base = brandName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return base || `empresa-${Date.now().toString(36)}`;
}

export async function listIssuerCompanies(options?: {
  includeInactive?: boolean;
}): Promise<{ data: IssuerCompanyRecord[]; error: string | null }> {
  if (!supabase) {
    return { data: [FALLBACK_ISSUER_RECORD], error: null };
  }

  let query = supabase
    .from('issuer_companies')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('brand_name', { ascending: true });

  if (!options?.includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error || !data || data.length === 0) {
    return {
      data: [FALLBACK_ISSUER_RECORD],
      error: error ? error.message : null,
    };
  }

  return { data: data as IssuerCompanyRecord[], error: null };
}

export interface UpsertIssuerCompanyInput {
  slug?: string;
  brand_name: string;
  legal_name: string;
  slogan: string;
  cnpj: string;
  address: string;
  location: string;
  phone_display: string;
  whatsapp_digits: string;
  email: string;
  website_url: string;
  logo_light_url?: string;
  logo_dark_url?: string;
  primary_color: string;
  accent_color: string;
  proposal_prefix: string;
  default_signer_name?: string;
  default_signer_role?: string;
  default_signer_registration?: string;
  is_default?: boolean;
  is_active?: boolean;
  sort_order?: number;
}

export async function createIssuerCompany(
  input: UpsertIssuerCompanyInput
): Promise<{ item: IssuerCompanyRecord | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada.' };
  }

  const cleanPrefix = input.proposal_prefix.trim().toUpperCase();
  const baseSlug = (input.slug?.trim() || makeIssuerSlug(input.brand_name)).toLowerCase();

  if (input.is_default) {
    await supabase.from('issuer_companies').update({ is_default: false }).eq('is_default', true);
  }

  const { data, error } = await supabase
    .from('issuer_companies')
    .insert({
      slug: baseSlug,
      brand_name: input.brand_name.trim(),
      legal_name: input.legal_name.trim(),
      slogan: input.slogan.trim(),
      cnpj: input.cnpj.trim(),
      address: input.address.trim(),
      location: input.location.trim(),
      phone_display: input.phone_display.trim(),
      whatsapp_digits: input.whatsapp_digits.replace(/\D/g, ''),
      email: input.email.trim(),
      website_url: input.website_url.trim(),
      logo_light_url: (input.logo_light_url ?? '').trim(),
      logo_dark_url: (input.logo_dark_url ?? '').trim(),
      primary_color: input.primary_color || '#051C3D',
      accent_color: input.accent_color || '#6EC414',
      proposal_prefix: cleanPrefix,
      default_signer_name: (input.default_signer_name ?? '').trim(),
      default_signer_role: (input.default_signer_role ?? '').trim(),
      default_signer_registration: (input.default_signer_registration ?? '').trim(),
      is_default: Boolean(input.is_default),
      is_active: input.is_active ?? true,
      sort_order: input.sort_order ?? 100,
    })
    .select('*')
    .single<IssuerCompanyRecord>();

  return { item: data ?? null, error: error?.message ?? null };
}

export async function updateIssuerCompany(
  id: string,
  patch: Partial<UpsertIssuerCompanyInput>
): Promise<{ item: IssuerCompanyRecord | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada.' };
  }

  if (patch.is_default) {
    await supabase
      .from('issuer_companies')
      .update({ is_default: false })
      .eq('is_default', true)
      .neq('id', id);
  }

  const sanitized: Record<string, unknown> = { ...patch };
  if (typeof patch.brand_name === 'string') sanitized.brand_name = patch.brand_name.trim();
  if (typeof patch.legal_name === 'string') sanitized.legal_name = patch.legal_name.trim();
  if (typeof patch.slogan === 'string') sanitized.slogan = patch.slogan.trim();
  if (typeof patch.cnpj === 'string') sanitized.cnpj = patch.cnpj.trim();
  if (typeof patch.address === 'string') sanitized.address = patch.address.trim();
  if (typeof patch.location === 'string') sanitized.location = patch.location.trim();
  if (typeof patch.phone_display === 'string') sanitized.phone_display = patch.phone_display.trim();
  if (typeof patch.whatsapp_digits === 'string') {
    sanitized.whatsapp_digits = patch.whatsapp_digits.replace(/\D/g, '');
  }
  if (typeof patch.email === 'string') sanitized.email = patch.email.trim();
  if (typeof patch.website_url === 'string') sanitized.website_url = patch.website_url.trim();
  if (typeof patch.proposal_prefix === 'string') {
    sanitized.proposal_prefix = patch.proposal_prefix.trim().toUpperCase();
  }
  if (typeof patch.default_signer_name === 'string') {
    sanitized.default_signer_name = patch.default_signer_name.trim();
  }
  if (typeof patch.default_signer_role === 'string') {
    sanitized.default_signer_role = patch.default_signer_role.trim();
  }
  if (typeof patch.default_signer_registration === 'string') {
    sanitized.default_signer_registration = patch.default_signer_registration.trim();
  }

  const { data, error } = await supabase
    .from('issuer_companies')
    .update(sanitized)
    .eq('id', id)
    .select('*')
    .single<IssuerCompanyRecord>();

  return { item: data ?? null, error: error?.message ?? null };
}

export async function setDefaultIssuer(id: string): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada.' };
  }

  const { error: clearErr } = await supabase
    .from('issuer_companies')
    .update({ is_default: false })
    .eq('is_default', true)
    .neq('id', id);

  if (clearErr) {
    return { error: clearErr.message };
  }

  const { error: setErr } = await supabase
    .from('issuer_companies')
    .update({ is_default: true, is_active: true })
    .eq('id', id);

  return { error: setErr?.message ?? null };
}

export async function uploadIssuerLogo(
  companyId: string,
  variant: 'light' | 'dark',
  file: File
): Promise<{ url: string | null; error: string | null }> {
  if (!supabase) {
    return { url: null, error: 'Conexão Supabase não configurada.' };
  }

  const mime = file.type.toLowerCase();
  if (!ACCEPTED_LOGO_MIME.has(mime)) {
    return { url: null, error: 'Formato inválido. Use PNG, JPG ou WebP.' };
  }
  if (file.size > MAX_LOGO_BYTES) {
    return { url: null, error: 'A imagem deve ter no máximo 2 MB.' };
  }

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const filePath = `${companyId}/${variant}-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('issuer-logos')
    .upload(filePath, file, { contentType: mime, upsert: true });

  if (uploadErr) {
    return { url: null, error: uploadErr.message };
  }

  const { data } = supabase.storage.from('issuer-logos').getPublicUrl(filePath);
  return { url: data.publicUrl, error: null };
}

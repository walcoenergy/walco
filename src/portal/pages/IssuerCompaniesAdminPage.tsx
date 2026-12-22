import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Upload,
  X,
} from 'lucide-react';
import {
  createIssuerCompany,
  listIssuerCompanies,
  makeIssuerSlug,
  setDefaultIssuer,
  updateIssuerCompany,
  uploadIssuerLogo,
} from '../shared/issuerCompaniesService';
import type { IssuerCompanyRecord } from '../modules/proposals/proposalTypes';
import { useFocusTrap } from '../../hooks/useFocusTrap';

interface IssuerFormState {
  id: string | null;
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
  proposal_prefix: string;
  default_signer_name: string;
  default_signer_role: string;
  default_signer_registration: string;
  primary_color: string;
  accent_color: string;
  logo_light_url: string;
  logo_dark_url: string;
  is_default: boolean;
  is_active: boolean;
}

function emptyFormState(): IssuerFormState {
  return {
    id: null,
    brand_name: '',
    legal_name: '',
    slogan: '',
    cnpj: '',
    address: '',
    location: '',
    phone_display: '',
    whatsapp_digits: '',
    email: '',
    website_url: '',
    proposal_prefix: '',
    default_signer_name: '',
    default_signer_role: '',
    default_signer_registration: '',
    primary_color: '#051C3D',
    accent_color: '#6EC414',
    logo_light_url: '',
    logo_dark_url: '',
    is_default: false,
    is_active: true,
  };
}

function recordToFormState(rec: IssuerCompanyRecord): IssuerFormState {
  return {
    id: rec.id,
    brand_name: rec.brand_name,
    legal_name: rec.legal_name,
    slogan: rec.slogan,
    cnpj: rec.cnpj,
    address: rec.address,
    location: rec.location,
    phone_display: rec.phone_display,
    whatsapp_digits: rec.whatsapp_digits,
    email: rec.email,
    website_url: rec.website_url,
    proposal_prefix: rec.proposal_prefix,
    default_signer_name: rec.default_signer_name ?? '',
    default_signer_role: rec.default_signer_role ?? '',
    default_signer_registration: rec.default_signer_registration ?? '',
    primary_color: rec.primary_color || '#051C3D',
    accent_color: rec.accent_color || '#6EC414',
    logo_light_url: rec.logo_light_url,
    logo_dark_url: rec.logo_dark_url,
    is_default: rec.is_default,
    is_active: rec.is_active,
  };
}

export function IssuerCompaniesAdminPage() {
  const [companies, setCompanies] = useState<IssuerCompanyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<IssuerFormState>(() => emptyFormState());
  const [lightFile, setLightFile] = useState<File | null>(null);
  const [darkFile, setDarkFile] = useState<File | null>(null);
  const [lightPreviewUrl, setLightPreviewUrl] = useState<string>('');
  const [darkPreviewUrl, setDarkPreviewUrl] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await listIssuerCompanies({ includeInactive: true });
    if (error) setLoadError(error);
    setCompanies(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 15_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const modalRef = useFocusTrap<HTMLFormElement>({
    active: modalOpen,
    onEscape: () => {
      if (!saving) setModalOpen(false);
    },
  });

  const openCreateModal = () => {
    setForm(emptyFormState());
    setLightFile(null);
    setDarkFile(null);
    setLightPreviewUrl('');
    setDarkPreviewUrl('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (rec: IssuerCompanyRecord) => {
    setForm(recordToFormState(rec));
    setLightFile(null);
    setDarkFile(null);
    setLightPreviewUrl(rec.logo_light_url || '');
    setDarkPreviewUrl(rec.logo_dark_url || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleFilePick = (
    e: ChangeEvent<HTMLInputElement>,
    variant: 'light' | 'dark'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type.toLowerCase())) {
      setFormError('Formato de logo inválido. Use PNG (preferencial), JPG ou WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('A imagem da logo deve ter no máximo 2 MB.');
      return;
    }
    setFormError(null);
    const preview = URL.createObjectURL(file);
    if (variant === 'light') {
      setLightFile(file);
      setLightPreviewUrl(preview);
    } else {
      setDarkFile(file);
      setDarkPreviewUrl(preview);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const prefixClean = form.proposal_prefix.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (!form.brand_name.trim()) {
      setFormError('Informe o nome curto da marca (ex.: Walco).');
      return;
    }
    if (!form.legal_name.trim()) {
      setFormError('Informe o nome comercial / razão social completa.');
      return;
    }
    if (!/^[A-Z]{2,5}$/.test(prefixClean)) {
      setFormError('O prefixo de numeração deve ter de 2 a 5 letras maiúsculas (ex.: WLC, ABC).');
      return;
    }

    setSaving(true);

    try {
      let targetId = form.id;
      let nextLightUrl = form.logo_light_url;
      let nextDarkUrl = form.logo_dark_url;

      if (!targetId) {
        const { item, error } = await createIssuerCompany({
          slug: makeIssuerSlug(form.brand_name),
          brand_name: form.brand_name,
          legal_name: form.legal_name,
          slogan: form.slogan,
          cnpj: form.cnpj,
          address: form.address,
          location: form.location,
          phone_display: form.phone_display,
          whatsapp_digits: form.whatsapp_digits,
          email: form.email,
          website_url: form.website_url,
          primary_color: form.primary_color,
          accent_color: form.accent_color,
          proposal_prefix: prefixClean,
          default_signer_name: form.default_signer_name,
          default_signer_role: form.default_signer_role,
          default_signer_registration: form.default_signer_registration,
          is_default: form.is_default,
          is_active: form.is_active,
        });

        if (error || !item) {
          setSaving(false);
          setFormError(
            error?.includes('proposal_prefix')
              ? `O prefixo "${prefixClean}" já está em uso por outra empresa.`
              : error || 'Não foi possível cadastrar a empresa.'
          );
          return;
        }
        targetId = item.id;
      }

      if (targetId && lightFile) {
        const { url, error } = await uploadIssuerLogo(targetId, 'light', lightFile);
        if (error || !url) {
          setSaving(false);
          setFormError(`Empresa criada/salva, mas falhou o upload da logo clara: ${error}`);
          await loadCompanies();
          return;
        }
        nextLightUrl = url;
      }

      if (targetId && darkFile) {
        const { url, error } = await uploadIssuerLogo(targetId, 'dark', darkFile);
        if (error || !url) {
          setSaving(false);
          setFormError(`Empresa criada/salva, mas falhou o upload da logo escura: ${error}`);
          await loadCompanies();
          return;
        }
        nextDarkUrl = url;
      }

      if (targetId && (form.id || lightFile || darkFile)) {
        const { error } = await updateIssuerCompany(targetId, {
          brand_name: form.brand_name,
          legal_name: form.legal_name,
          slogan: form.slogan,
          cnpj: form.cnpj,
          address: form.address,
          location: form.location,
          phone_display: form.phone_display,
          whatsapp_digits: form.whatsapp_digits,
          email: form.email,
          website_url: form.website_url,
          logo_light_url: nextLightUrl,
          logo_dark_url: nextDarkUrl,
          primary_color: form.primary_color,
          accent_color: form.accent_color,
          proposal_prefix: prefixClean,
          default_signer_name: form.default_signer_name,
          default_signer_role: form.default_signer_role,
          default_signer_registration: form.default_signer_registration,
          is_default: form.is_default,
          is_active: form.is_default ? true : form.is_active,
        });

        if (error) {
          setSaving(false);
          setFormError(
            error.includes('proposal_prefix')
              ? `O prefixo "${prefixClean}" já está em uso por outra empresa.`
              : error
          );
          return;
        }
      }

      setSaving(false);
      setModalOpen(false);
      setToast({
        type: 'ok',
        text: form.id
          ? `Empresa "${form.brand_name.trim()}" atualizada com sucesso.`
          : `Empresa "${form.brand_name.trim()}" cadastrada e liberada nas propostas e calculadora.`,
      });
      await loadCompanies();
    } catch (err) {
      setSaving(false);
      setFormError(err instanceof Error ? err.message : 'Erro inesperado ao salvar empresa.');
    }
  };

  const handleSetDefault = async (rec: IssuerCompanyRecord) => {
    setBusyId(rec.id);
    const { error } = await setDefaultIssuer(rec.id);
    setBusyId(null);
    if (error) {
      setToast({ type: 'err', text: `Erro ao definir padrão: ${error}` });
      return;
    }
    setToast({ type: 'ok', text: `"${rec.brand_name}" agora é a empresa padrão do portal.` });
    await loadCompanies();
  };

  const handleToggleActive = async (rec: IssuerCompanyRecord) => {
    if (rec.is_default) return;
    setBusyId(rec.id);
    const { error } = await updateIssuerCompany(rec.id, { is_active: !rec.is_active });
    setBusyId(null);
    if (error) {
      setToast({ type: 'err', text: `Erro ao alterar status: ${error}` });
      return;
    }
    setToast({
      type: 'ok',
      text: rec.is_active
        ? `Empresa "${rec.brand_name}" desativada para novas emissões.`
        : `Empresa "${rec.brand_name}" reativada.`,
    });
    await loadCompanies();
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-walco-navy-900 px-3 py-1 text-[11px] font-bold tracking-wider text-walco-green-400 uppercase">
              <Building2 className="h-3.5 w-3.5" />
              <span>Multi-Empresa Emissora</span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-walco-navy-900 sm:text-xl">
              Empresas Cadastradas para Propostas e Relatórios
            </h2>
            <p className="text-xs text-walco-graphite-600">
              Cadastre nome, logo (fundo claro e escuro), CNPJ, contatos e prefixo de numeração.
              Ao selecionar outra empresa na proposta ou calculadora, todas as referências ao cliente
              recebem a identidade dela.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadCompanies()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 shadow-sm hover:bg-walco-green-400"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Empresa</span>
            </button>
          </div>
        </div>
      </section>

      {toast && (
        <div
          role="status"
          className={`flex items-start justify-between gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-sm sm:text-sm ${
            toast.type === 'ok'
              ? 'border-walco-green-500/40 bg-walco-green-500/10 text-walco-navy-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar notificação"
            className="text-slate-600 hover:text-walco-navy-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loadError && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          Aviso ao carregar empresas: {loadError}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-xs text-walco-graphite-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-walco-navy-900" />
          <span>Carregando empresas emissoras...</span>
        </div>
      ) : companies.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-walco-surface text-walco-navy-900">
            <Building2 className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-walco-navy-900">
            Nenhuma empresa emissora cadastrada
          </h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
            Cadastre a primeira empresa emissora para personalizar logos, CNPJ, contatos e prefixo
            de numeração nas propostas e relatórios.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 shadow-sm hover:bg-walco-green-400"
          >
            <Plus className="h-4 w-4" />
            <span>Cadastrar Primeira Empresa</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {companies.map((rec) => {
            const lightLogo = rec.logo_light_url || rec.logo_dark_url;
            const darkLogo = rec.logo_dark_url || rec.logo_light_url;
            const isBusy = busyId === rec.id;

            return (
              <div
                key={rec.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition-all ${
                  rec.is_active ? 'border-slate-200/90' : 'border-slate-200 bg-slate-50/70 opacity-75'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-walco-navy-900 px-2 py-0.5 font-mono text-[11px] font-bold text-walco-green-400">
                          {rec.proposal_prefix}
                        </span>
                        {rec.is_default && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 uppercase">
                            <Star className="h-3 w-3" />
                            <span>Padrão</span>
                          </span>
                        )}
                        {!rec.is_active && (
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                            Inativa
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base font-bold text-walco-navy-900">
                        {rec.legal_name}
                      </h3>
                      <p className="text-xs text-walco-graphite-600">
                        Marca: <strong>{rec.brand_name}</strong>
                        {rec.slogan ? ` • ${rec.slogan}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5" title="Cores do PDF">
                      <span
                        className="h-5 w-5 rounded-md border border-slate-300 shadow-2xs"
                        style={{ backgroundColor: rec.primary_color || '#051C3D' }}
                        title={`Cor primária: ${rec.primary_color}`}
                      />
                      <span
                        className="h-5 w-5 rounded-md border border-slate-300 shadow-2xs"
                        style={{ backgroundColor: rec.accent_color || '#6EC414' }}
                        title={`Cor de destaque: ${rec.accent_color}`}
                      />
                    </div>
                  </div>

                  {/* Prévia das logos em fundo claro e escuro */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
                      <span className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                        Fundo Claro (Páginas Internas)
                      </span>
                      {lightLogo ? (
                        <img
                          src={lightLogo}
                          alt={`Logo clara ${rec.brand_name}`}
                          className="h-10 max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-600">
                          Sem logo cadastrada
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col items-center justify-center rounded-xl border border-walco-navy-800 bg-walco-navy-950 p-3">
                      <span className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Fundo Escuro (Capa)
                      </span>
                      {darkLogo ? (
                        <img
                          src={darkLogo}
                          alt={`Logo escura ${rec.brand_name}`}
                          className="h-10 max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400">
                          Sem logo cadastrada
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Metadados */}
                  <dl className="mt-3.5 grid grid-cols-1 gap-1.5 border-t border-slate-100 pt-3 text-xs text-walco-graphite-600 sm:grid-cols-2">
                    <div>
                      <span className="font-semibold text-walco-navy-900">CNPJ:</span>{' '}
                      {rec.cnpj || '—'}
                    </div>
                    <div>
                      <span className="font-semibold text-walco-navy-900">Telefone:</span>{' '}
                      {rec.phone_display || '—'}
                    </div>
                    <div className="truncate">
                      <span className="font-semibold text-walco-navy-900">E-mail:</span>{' '}
                      {rec.email || '—'}
                    </div>
                    <div className="truncate">
                      <span className="font-semibold text-walco-navy-900">Site:</span>{' '}
                      {rec.website_url || '—'}
                    </div>
                    {rec.location && (
                      <div className="sm:col-span-2">
                        <span className="font-semibold text-walco-navy-900">Região:</span>{' '}
                        {rec.location}
                      </div>
                    )}
                    {rec.address && (
                      <div className="sm:col-span-2">
                        <span className="font-semibold text-walco-navy-900">Endereço:</span>{' '}
                        {rec.address}
                      </div>
                    )}
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openEditModal(rec)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Editar</span>
                  </button>

                  {!rec.is_default && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetDefault(rec)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-walco-navy-600/35 bg-walco-surface px-3 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-slate-200/70 disabled:opacity-50"
                      >
                        <Star className="h-3.5 w-3.5 text-amber-500" />
                        <span>Definir como padrão</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(rec)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                          rec.is_active
                            ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {rec.is_active ? 'Desativar' : 'Ativar'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Empresa */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="issuer-company-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/75 p-4 backdrop-blur-sm"
          onClick={() => !saving && setModalOpen(false)}
        >
          <form
            ref={modalRef}
            tabIndex={-1}
            onSubmit={(e) => void handleSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl focus:outline-none"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3
                  id="issuer-company-modal-title"
                  className="text-base font-bold text-walco-navy-900 sm:text-lg"
                >
                  {form.id ? `Editar Empresa — ${form.brand_name}` : 'Cadastrar Nova Empresa Emissora'}
                </h3>
                <p className="text-xs text-walco-graphite-600">
                  Os campos abaixo substituem as referências da Walco nos documentos enviados ao
                  cliente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                aria-label="Fechar modal"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
                {formError}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-walco-navy-900">
                  Nome Curto da Marca *
                </label>
                <input
                  type="text"
                  required
                  value={form.brand_name}
                  onChange={(e) => setForm((p) => ({ ...p, brand_name: e.target.value }))}
                  placeholder="Ex.: Nova Energia"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">
                  Prefixo da Proposta (2 a 5 letras) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={5}
                  value={form.proposal_prefix}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      proposal_prefix: e.target.value.toUpperCase().replace(/[^A-Z]/g, ''),
                    }))
                  }
                  placeholder="Ex.: NVE"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold uppercase text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-walco-navy-900">
                  Nome Comercial / Razão Social Completa *
                </label>
                <input
                  type="text"
                  required
                  value={form.legal_name}
                  onChange={(e) => setForm((p) => ({ ...p, legal_name: e.target.value }))}
                  placeholder="Ex.: Nova Energia Engenharia e Serviços Ltda"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">Slogan</label>
                <input
                  type="text"
                  value={form.slogan}
                  onChange={(e) => setForm((p) => ({ ...p, slogan: e.target.value }))}
                  placeholder="Ex.: Soluções em Energia"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">CNPJ</label>
                <input
                  type="text"
                  value={form.cnpj}
                  onChange={(e) => setForm((p) => ({ ...p, cnpj: e.target.value }))}
                  placeholder="00.000.000/0001-00"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">
                  Telefone / Exibição
                </label>
                <input
                  type="text"
                  value={form.phone_display}
                  onChange={(e) => setForm((p) => ({ ...p, phone_display: e.target.value }))}
                  placeholder="(62) 99999-9999"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">
                  WhatsApp (DDI + DDD + Número, só dígitos)
                </label>
                <input
                  type="text"
                  value={form.whatsapp_digits}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, whatsapp_digits: e.target.value.replace(/\D/g, '') }))
                  }
                  placeholder="5562999999999"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">E-mail Comercial</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="contato@empresa.com.br"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">Site Oficial</label>
                <input
                  type="text"
                  value={form.website_url}
                  onChange={(e) => setForm((p) => ({ ...p, website_url: e.target.value }))}
                  placeholder="https://empresa.com.br"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">
                  Região / Cidade de Atuação
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Goiânia e Região Metropolitana"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-walco-navy-900">
                  Endereço da Sede na Capa (opcional)
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Rua, nº, Bairro — Cidade/UF"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              {/* Assinatura Padrão e Dados de Capa da Proposta */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-walco-surface/70 p-4">
                <h4 className="text-xs font-bold text-walco-navy-900">
                  Assinatura Padrão e Dados de Capa da Proposta
                </h4>
                <p className="mt-0.5 text-[11px] text-walco-graphite-600">
                  Ao selecionar esta empresa no editor de propostas, o CNPJ, o endereço da sede e os
                  dados do responsável pela assinatura abaixo serão preenchidos automaticamente na
                  Etapa 4.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-bold text-walco-navy-900">
                      Responsável (Assinatura)
                    </label>
                    <input
                      type="text"
                      value={form.default_signer_name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, default_signer_name: e.target.value }))
                      }
                      placeholder="Ex.: Nome do Responsável"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-walco-navy-900">
                      Cargo / Função
                    </label>
                    <input
                      type="text"
                      value={form.default_signer_role}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, default_signer_role: e.target.value }))
                      }
                      placeholder="Ex.: Responsável Técnico / Comercial"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-walco-navy-900">
                      CREA / CFT (opcional)
                    </label>
                    <input
                      type="text"
                      value={form.default_signer_registration}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, default_signer_registration: e.target.value }))
                      }
                      placeholder="Omitido se vazio"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Upload de Logos */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-walco-surface/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-walco-navy-900">Logos da Empresa</h4>
                    <p className="text-[11px] text-walco-graphite-600">
                      Prefira PNG horizontal com fundo transparente (máx. 2 MB). Se enviar apenas
                      uma, ela será usada nos dois fundos.
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="text-[11px] font-bold text-walco-navy-900">
                      Logo p/ Fundo Claro (Páginas Internas)
                    </div>
                    <div className="mt-2 flex h-14 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white p-2">
                      {lightPreviewUrl ? (
                        <img
                          src={lightPreviewUrl}
                          alt="Prévia logo clara"
                          className="h-10 max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-600">Nenhuma logo enviada</span>
                      )}
                    </div>
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-walco-navy-900 hover:bg-walco-surface">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{lightFile ? lightFile.name : 'Enviar Logo Clara'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleFilePick(e, 'light')}
                      />
                    </label>
                  </div>

                  <div className="rounded-xl border border-walco-navy-800 bg-walco-navy-950 p-3 text-white">
                    <div className="text-[11px] font-bold text-slate-200">
                      Logo p/ Fundo Escuro (Capa)
                    </div>
                    <div className="mt-2 flex h-14 items-center justify-center rounded-lg border border-dashed border-white/20 bg-walco-navy-900/60 p-2">
                      {darkPreviewUrl ? (
                        <img
                          src={darkPreviewUrl}
                          alt="Prévia logo escura"
                          className="h-10 max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-300">Nenhuma logo enviada</span>
                      )}
                    </div>
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20">
                      <Upload className="h-3.5 w-3.5 text-walco-green-400" />
                      <span>{darkFile ? darkFile.name : 'Enviar Logo Escura'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleFilePick(e, 'dark')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Cores do PDF (preparadas p/ customização futura, padrão Walco) */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-walco-navy-900">
                      Cores do PDF (Opcional — padrão atual azul/verde)
                    </h4>
                    <p className="text-[11px] text-walco-graphite-600">
                      Mantenha os valores padrão caso queira preservar exatamente o layout atual.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        primary_color: '#051C3D',
                        accent_color: '#6EC414',
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-walco-navy-900 hover:bg-walco-surface"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restaurar cores padrão</span>
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-walco-navy-900">
                    <input
                      type="color"
                      value={form.primary_color}
                      onChange={(e) => setForm((p) => ({ ...p, primary_color: e.target.value }))}
                      className="h-7 w-10 cursor-pointer rounded border border-slate-300"
                    />
                    <span>
                      Cor Primária{' '}
                      <code className="ml-1 text-[11px] text-slate-500">{form.primary_color}</code>
                    </span>
                  </label>

                  <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-walco-navy-900">
                    <input
                      type="color"
                      value={form.accent_color}
                      onChange={(e) => setForm((p) => ({ ...p, accent_color: e.target.value }))}
                      className="h-7 w-10 cursor-pointer rounded border border-slate-300"
                    />
                    <span>
                      Cor de Destaque{' '}
                      <code className="ml-1 text-[11px] text-slate-500">{form.accent_color}</code>
                    </span>
                  </label>
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-walco-navy-900">
                  <input
                    type="checkbox"
                    checked={form.is_default}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        is_default: e.target.checked,
                        is_active: e.target.checked ? true : p.is_active,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-walco-navy-900"
                  />
                  <span>Definir como empresa padrão</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-walco-navy-900">
                  <input
                    type="checkbox"
                    disabled={form.is_default}
                    checked={form.is_default || form.is_active}
                    onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-walco-navy-900 disabled:opacity-50"
                  />
                  <span>Empresa ativa para novas propostas</span>
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-walco-navy-900 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-walco-navy-800 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />}
                <span>{form.id ? 'Salvar Alterações' : 'Cadastrar Empresa'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

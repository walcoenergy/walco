import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { COMPANY_CONFIG } from '../../config/company';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const {
    configured,
    signIn,
    requestPasswordReset,
    authError,
    authNotice,
    clearAuthError,
    clearAuthNotice,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const activeError = feedbackError ?? authError;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);
    clearAuthError();
    clearAuthNotice();
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const { error } = await signIn(email, password);
        if (error) {
          setFeedbackError(error);
        }
      } else {
        const { error } = await requestPasswordReset(email);
        if (error) {
          setFeedbackError(error);
        } else {
          setFeedbackSuccess(
            'Se o e-mail estiver cadastrado no portal Walco, enviamos um link de redefinição para sua caixa de entrada.'
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="walco-grid-bg relative flex min-h-screen flex-col justify-center bg-walco-navy-950 px-4 py-10 text-white sm:px-6">
      {/* Top gradient bar */}
      <div className="fixed inset-x-0 top-0 h-1 bg-gradient-to-r from-walco-navy-800 via-walco-navy-600 to-walco-green-500" />

      <div className="mx-auto w-full max-w-md">
        {/* Brand header */}
        <div className="mb-7 flex flex-col items-center text-center">
          <a
            href="/"
            className="inline-flex justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-walco-green-500"
          >
            <img
              src="/brand/walco-logo-dark.png"
              alt={COMPANY_CONFIG.commercialIdentity}
              className="h-12 w-auto object-contain"
            />
          </a>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[11px] font-bold tracking-[0.18em] text-walco-green-400 uppercase">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Área de Acesso Controlado</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
            {mode === 'login' ? 'Entrar no Portal Walco' : 'Recuperar Senha de Acesso'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            {mode === 'login'
              ? 'Acesse módulos internos, controle operacional e serviços.'
              : 'Informe seu e-mail cadastrado para receber o link de redefinição.'}
          </p>
        </div>

        {/* Main Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/20 bg-white text-walco-graphite-900 shadow-2xl">
          <div className="h-1 w-full bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />

          <div className="p-6 sm:p-8">
            {!configured ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <h2 className="font-bold text-amber-950">
                      Conexão Supabase aguardando configuração
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900">
                      O portal de acesso já está pronto no build, mas as variáveis{' '}
                      <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                        VITE_SUPABASE_URL
                      </code>{' '}
                      e{' '}
                      <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                        VITE_SUPABASE_ANON_KEY
                      </code>{' '}
                      ainda não foram definidas neste ambiente.
                    </p>
                  </div>
                </div>

                <ol className="space-y-2 rounded-xl border border-slate-200 bg-walco-surface p-4 text-xs leading-relaxed text-walco-graphite-600">
                  <li>
                    <strong className="text-walco-navy-900">1.</strong> No seu projeto Supabase,
                    execute <code className="break-all font-mono">supabase/migrations/001_walco_access_control.sql</code>.
                  </li>
                  <li>
                    <strong className="text-walco-navy-900">2.</strong> Preencha{' '}
                    <code className="break-all font-mono">VITE_SUPABASE_URL</code> e{' '}
                    <code className="break-all font-mono">VITE_SUPABASE_ANON_KEY</code> no{' '}
                    <code className="break-all font-mono">.env.local</code> e nos Secrets do GitHub Actions.
                  </li>
                  <li>
                    <strong className="text-walco-navy-900">3.</strong> Siga os passos completos em{' '}
                    <code className="break-all font-mono">docs/GUIA_CONFIGURACAO_SUPABASE_WALCO.md</code>.
                  </li>
                </ol>

                <a
                  href="#/preview/calculadora-solar"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-walco-navy-900 px-4 py-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-walco-navy-800 sm:text-sm"
                >
                  <Sun className="h-4 w-4 text-walco-green-400" />
                  <span>Abrir Pré-visualização da Calculadora Solar FV</span>
                </a>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {authNotice && !activeError && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-950">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{authNotice}</span>
                  </div>
                )}

                {activeError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{activeError}</span>
                  </div>
                )}

                {feedbackSuccess && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-walco-green-500/35 bg-walco-green-500/10 px-3.5 py-3 text-xs font-medium text-walco-navy-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                    <span>{feedbackSuccess}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="portal-login-email"
                    className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                  >
                    E-mail cadastrado
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="portal-login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nome@walco.com.br"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                    />
                  </div>
                </div>

                {mode === 'login' && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="portal-login-password"
                        className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                      >
                        Senha
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setFeedbackError(null);
                          setFeedbackSuccess(null);
                        }}
                        className="text-xs font-semibold text-walco-navy-600 hover:text-walco-navy-900"
                      >
                        Esqueci minha senha
                      </button>
                    </div>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="portal-login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Digite sua senha"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-10 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-walco-navy-900"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-walco-navy-800 focus:outline-none focus:ring-2 focus:ring-walco-green-500 focus:ring-offset-2 disabled:opacity-70"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
                      <span>Processando...</span>
                    </>
                  ) : mode === 'login' ? (
                    <span>Acessar Portal</span>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4 text-walco-green-400" />
                      <span>Enviar Link de Redefinição</span>
                    </>
                  )}
                </button>

                {mode === 'forgot' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setFeedbackError(null);
                      setFeedbackSuccess(null);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar para o login</span>
                  </button>
                )}

                <p className="border-t border-slate-100 pt-3 text-center text-[11px] leading-relaxed text-walco-graphite-600">
                  Acesso exclusivo para usuários autorizados pela{' '}
                  <strong className="text-walco-navy-900">{COMPANY_CONFIG.brandName}</strong>. Novos
                  usuários são cadastrados somente pelo Administrador.
                </p>
              </form>
            )}
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <a
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium text-slate-200 transition-all hover:border-walco-green-400/40 hover:bg-white/10 hover:text-walco-green-400 focus:outline-none focus:ring-2 focus:ring-walco-green-500/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar para o site institucional</span>
          </a>
        </div>
      </div>
    </div>
  );
}

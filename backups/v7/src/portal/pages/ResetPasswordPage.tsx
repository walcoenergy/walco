import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { COMPANY_CONFIG } from '../../config/company';
import { useAuth } from '../context/AuthContext';

export function ResetPasswordPage() {
  const { updateOwnPassword, signOut, profile } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('A nova senha deve conter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As duas senhas digitadas não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateErr } = await updateOwnPassword(password);
      if (updateErr) {
        setError(updateErr);
      } else {
        setDone(true);
        window.location.hash = '#/painel';
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="walco-grid-bg flex min-h-screen flex-col justify-center bg-walco-navy-950 px-4 py-10 text-white sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <img
            src="/brand/walco-logo-dark.png"
            alt={COMPANY_CONFIG.commercialIdentity}
            className="mx-auto h-10 w-auto object-contain"
          />
          <h1 className="mt-4 text-2xl font-bold text-white">Definir Nova Senha</h1>
          <p className="mt-1.5 text-sm text-slate-300">
            {profile?.must_change_password
              ? 'Por segurança, defina uma nova senha pessoal no seu primeiro acesso.'
              : 'Escolha uma senha forte com pelo menos 8 caracteres.'}
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-white/15 bg-white p-6 text-walco-graphite-900 shadow-2xl sm:p-8">
          {done ? (
            <div className="py-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-walco-green-600" />
              <p className="mt-3 text-sm font-bold text-walco-navy-900">
                Senha atualizada com sucesso! Redirecionando...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-new-password"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Nova senha *
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo de 8 caracteres"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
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

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Confirmar nova senha *
                </label>
                <input
                  id="reset-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-walco-navy-800 disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4 text-walco-green-400" />
                    <span>Confirmar Nova Senha</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full text-center text-xs font-medium text-walco-graphite-600 hover:text-walco-navy-900"
              >
                Sair e entrar com outra conta
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

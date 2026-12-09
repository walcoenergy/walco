import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Loader2, Save, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PORTAL_MODULES } from '../modules/registry';
import { ROLE_BADGE_CLASSES, ROLE_LABELS } from '../types/auth';

export function ProfilePage() {
  const { profile, refreshProfile, updateOwnPassword, canAccessModule, permissions } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!profile) return null;

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
        })
        .eq('id', profile.id);

      if (error) {
        setProfileMsg({ type: 'err', text: error.message });
      } else {
        await refreshProfile();
        setProfileMsg({ type: 'ok', text: 'Dados cadastrais atualizados.' });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPassMsg(null);

    if (newPassword.length < 8) {
      setPassMsg({ type: 'err', text: 'A senha deve conter no mínimo 8 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassMsg({ type: 'err', text: 'As senhas informadas não conferem.' });
      return;
    }

    setSavingPass(true);
    try {
      const { error } = await updateOwnPassword(newPassword);
      if (error) {
        setPassMsg({ type: 'err', text: error });
      } else {
        setNewPassword('');
        setConfirmPassword('');
        setPassMsg({ type: 'ok', text: 'Senha alterada com sucesso.' });
      }
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Personal Info */}
      <div className="space-y-6 lg:col-span-7">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-walco-navy-900">Dados do Usuário</h2>
              <p className="text-xs text-walco-graphite-600">{profile.email}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                ROLE_BADGE_CLASSES[profile.role]
              }`}
            >
              {ROLE_LABELS[profile.role]}
            </span>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            {profileMsg && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  profileMsg.type === 'ok'
                    ? 'border-walco-green-500/35 bg-walco-green-500/10 text-walco-navy-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                {profileMsg.type === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{profileMsg.text}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="profile-fullname"
                className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
              >
                Nome completo *
              </label>
              <input
                id="profile-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
              >
                Telefone / WhatsApp
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(62) 9XXXX-XXXX"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-walco-navy-800 disabled:opacity-70"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
              ) : (
                <Save className="h-4 w-4 text-walco-green-400" />
              )}
              <span>Salvar Alterações</span>
            </button>
          </form>
        </section>

        {/* Password Change */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-walco-navy-900">Alterar Minha Senha</h2>
          <p className="mt-1 text-xs text-walco-graphite-600">
            Recomendamos senhas fortes com letras, números e no mínimo 8 caracteres.
          </p>

          <form onSubmit={handleSavePassword} className="mt-5 space-y-4">
            {passMsg && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  passMsg.type === 'ok'
                    ? 'border-walco-green-500/35 bg-walco-green-500/10 text-walco-navy-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                {passMsg.type === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{passMsg.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-new-pass"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Nova senha *
                </label>
                <input
                  id="profile-new-pass"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-confirm-pass"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Confirmar senha *
                </label>
                <input
                  id="profile-confirm-pass"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPass}
              className="inline-flex items-center gap-2 rounded-lg border border-walco-navy-900 bg-white px-5 py-2.5 text-sm font-bold text-walco-navy-900 transition-colors hover:bg-walco-surface disabled:opacity-70"
            >
              {savingPass ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4 text-walco-green-600" />
              )}
              <span>Atualizar Senha</span>
            </button>
          </form>
        </section>
      </div>

      {/* Right: Permissions summary */}
      <div className="lg:col-span-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
            <ShieldCheck className="h-4 w-4 text-walco-green-600" />
            <span>Módulos da sua Conta</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-walco-graphite-600">
            As permissões abaixo são controladas pelo Administrador da Walco.
          </p>

          <ul className="mt-4 divide-y divide-slate-100">
            {PORTAL_MODULES.map((mod) => {
              const allowed = canAccessModule(mod.slug, 'view');
              const canEdit =
                profile.role === 'admin' || Boolean(permissions[mod.slug]?.canEdit);
              return (
                <li key={mod.slug} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <div className="text-sm font-semibold text-walco-navy-900">{mod.title}</div>
                    <div className="text-[11px] text-walco-graphite-600">{mod.slug}</div>
                  </div>
                  {allowed ? (
                    <span className="rounded-full bg-walco-green-500/15 px-2.5 py-1 text-[11px] font-bold text-walco-green-700">
                      {canEdit ? 'Leitura e Edição' : 'Visualização'}
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                      Sem acesso
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

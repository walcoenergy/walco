import { useEffect, useState } from 'react';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getUnreadCatalogSyncNotification,
  markCatalogSyncNotificationRead,
  type CatalogSyncNotificationBanner,
} from '../modules/catalog/catalogAiSyncService';
import { formatDateTimePtBr } from '../modules/catalog/catalogPriceNormalization';

export function CatalogSyncLoginBanner() {
  const { profile, canAccessModule } = useAuth();
  const [banner, setBanner] = useState<CatalogSyncNotificationBanner | null>(null);
  const [dismissing, setDismissing] = useState(false);

  const allowed =
    Boolean(profile) &&
    profile?.role !== 'cliente' &&
    canAccessModule('catalogo', 'view');

  useEffect(() => {
    if (!allowed || !profile?.id) {
      setBanner(null);
      return;
    }

    let cancelled = false;
    void getUnreadCatalogSyncNotification(profile.id).then((res) => {
      if (!cancelled) setBanner(res);
    });
    return () => {
      cancelled = true;
    };
  }, [allowed, profile?.id]);

  if (!allowed || !banner || !profile?.id) return null;

  const handleAcknowledge = async (navigateToCatalog: boolean) => {
    setDismissing(true);
    await markCatalogSyncNotificationRead(profile.id, banner.lastRunAt);
    setBanner(null);
    setDismissing(false);
    if (navigateToCatalog) {
      window.location.hash = '#/modulo/catalogo';
    }
  };

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-walco-green-500/40 bg-walco-navy-950 px-4 py-3 text-xs text-white shadow-sm"
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 rounded-lg bg-walco-green-500/20 p-1.5 text-walco-green-400">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <p className="font-bold text-white">
            Catálogo &amp; Preços atualizado{' '}
            {banner.trigger === 'cron' ? 'automaticamente' : 'via IA'} em{' '}
            <span className="text-walco-green-400">{formatDateTimePtBr(banner.lastRunAt)}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">
            <strong>{banner.updatedCount}</strong> item(ns) atualizado(s) com preços de referência
            homologados
            {banner.suggestedCount > 0
              ? ` e ${banner.suggestedCount} sugestão(ões) aguardando revisão.`
              : '.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={dismissing}
          onClick={() => void handleAcknowledge(true)}
          className="inline-flex items-center gap-1 rounded-lg bg-walco-green-500 px-3 py-1.5 text-[11px] font-bold text-walco-navy-950 hover:bg-walco-green-400 disabled:opacity-60"
        >
          <span>Ver no Catálogo</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={dismissing}
          onClick={() => void handleAcknowledge(false)}
          className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10 disabled:opacity-60"
        >
          <Check className="h-3.5 w-3.5 text-walco-green-400" />
          <span>Ciente</span>
        </button>
      </div>
    </div>
  );
}

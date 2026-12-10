import { useEffect } from 'react';
import { X } from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';
import { ProjectQuoteForm } from './ProjectQuoteForm';
import type { RequestOrigin } from '../types/serviceRequest';

interface ProjectQuoteModalProps {
  isOpen: boolean;
  initialService?: string;
  origin?: RequestOrigin;
  onClose: () => void;
}

export function ProjectQuoteModal({
  isOpen,
  initialService = '',
  origin = 'bio',
  onClose,
}: ProjectQuoteModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-quote-modal-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-walco-navy-950/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal card */}
      <div className="relative z-10 max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />

        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold tracking-[0.18em] text-walco-graphite-600 uppercase">
                {COMPANY_CONFIG.commercialIdentity}
              </span>
              <h2
                id="project-quote-modal-title"
                className="mt-1 text-xl font-bold text-walco-navy-900 sm:text-2xl"
              >
                Orçamento de Projetos & Soluções
              </h2>
              <p className="mt-1 text-xs text-walco-graphite-600">
                Projetos Elétricos, Instalações, Laudos Técnicos e Energia Solar & BESS.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-walco-navy-900"
              aria-label="Fechar janela"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <ProjectQuoteForm
            origin={origin}
            selectedService={initialService}
            compact
            onSuccessDone={onClose}
          />
        </div>
      </div>
    </div>
  );
}

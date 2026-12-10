import { COMPANY_CONFIG } from '../config/company';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Inicializa Google Analytics 4 apenas quando VITE_GA_MEASUREMENT_ID estiver preenchido
 * e a execução estiver no navegador (evita scripts/cookies desnecessários).
 */
export function initOptionalAnalytics(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const measurementId = COMPANY_CONFIG.integrations.gaMeasurementId.trim();
  if (!measurementId) return;

  if (document.querySelector(`script[data-walco-ga="${measurementId}"]`)) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('config', measurementId);

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  script.setAttribute('data-walco-ga', measurementId);
  document.head.appendChild(script);
}

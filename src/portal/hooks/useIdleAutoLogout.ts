import { useCallback, useEffect, useRef, useState } from 'react';

export const IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutos
export const IDLE_WARNING_BEFORE_MS = 60 * 1000; // aviso no último minuto
export const IDLE_LAST_ACTIVITY_KEY = 'walco_portal_last_activity_at';
export const IDLE_LOGOUT_REASON_KEY = 'walco_portal_idle_logout_reason';
export const IDLE_LOGOUT_MESSAGE =
  'Sua sessão foi encerrada automaticamente após 10 minutos de inatividade.';

export interface IdleEvaluation {
  expired: boolean;
  showWarning: boolean;
  remainingMs: number;
  remainingSeconds: number;
}

/**
 * Avalia de forma pura o tempo restante até o auto-logout por inatividade.
 */
export function evaluateIdleState(
  nowMs: number,
  lastActivityMs: number,
  timeoutMs = IDLE_TIMEOUT_MS,
  warningBeforeMs = IDLE_WARNING_BEFORE_MS
): IdleEvaluation {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const safeLast = Number.isFinite(lastActivityMs) && lastActivityMs > 0 ? lastActivityMs : safeNow;
  const elapsed = Math.max(0, safeNow - safeLast);
  const remainingMs = Math.max(0, timeoutMs - elapsed);
  const expired = elapsed >= timeoutMs;
  const showWarning = !expired && remainingMs <= warningBeforeMs;
  return {
    expired,
    showWarning,
    remainingMs,
    remainingSeconds: Math.ceil(remainingMs / 1000),
  };
}

function readStoredActivity(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(IDLE_LAST_ACTIVITY_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function writeStoredActivity(ts = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(IDLE_LAST_ACTIVITY_KEY, String(ts));
  } catch {
    // ignora restrições de storage do navegador
  }
}

export function clearStoredActivity(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(IDLE_LAST_ACTIVITY_KEY);
  } catch {
    // ignora
  }
}

interface UseIdleAutoLogoutOptions {
  enabled: boolean;
  onTimeout: () => void;
  timeoutMs?: number;
  warningBeforeMs?: number;
}

export function useIdleAutoLogout({
  enabled,
  onTimeout,
  timeoutMs = IDLE_TIMEOUT_MS,
  warningBeforeMs = IDLE_WARNING_BEFORE_MS,
}: UseIdleAutoLogoutOptions) {
  const [showWarning, setShowWarning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(Math.ceil(warningBeforeMs / 1000));

  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  const timedOutRef = useRef(false);
  const lastWriteRef = useRef(0);
  const lastActivityRef = useRef(Date.now());

  const triggerTimeout = useCallback(() => {
    if (timedOutRef.current) return;
    timedOutRef.current = true;
    setShowWarning(false);
    onTimeoutRef.current();
  }, []);

  const recordActivity = useCallback((force = false) => {
    const now = Date.now();
    lastActivityRef.current = now;
    if (force || now - lastWriteRef.current >= 2000) {
      lastWriteRef.current = now;
      writeStoredActivity(now);
    }
    setShowWarning(false);
  }, []);

  const keepAlive = useCallback(() => {
    recordActivity(true);
  }, [recordActivity]);

  useEffect(() => {
    if (!enabled) {
      timedOutRef.current = false;
      setShowWarning(false);
      return;
    }

    timedOutRef.current = false;

    // Respeita timestamp salvo entre abas; se já expirou, encerra imediatamente.
    const stored = readStoredActivity();
    if (stored !== null) {
      const initialCheck = evaluateIdleState(Date.now(), stored, timeoutMs, warningBeforeMs);
      if (initialCheck.expired) {
        triggerTimeout();
        return;
      }
      lastActivityRef.current = stored;
    } else {
      const now = Date.now();
      lastActivityRef.current = now;
      lastWriteRef.current = now;
      writeStoredActivity(now);
    }

    const evaluateNow = () => {
      const latestStored = readStoredActivity();
      const effectiveLast = Math.max(lastActivityRef.current, latestStored ?? 0);
      if (effectiveLast > 0) lastActivityRef.current = effectiveLast;

      const state = evaluateIdleState(Date.now(), effectiveLast, timeoutMs, warningBeforeMs);
      if (state.expired) {
        triggerTimeout();
        return;
      }
      setShowWarning(state.showWarning);
      if (state.showWarning) {
        setRemainingSeconds(state.remainingSeconds);
      }
    };

    const handleUserEvent = () => {
      recordActivity(false);
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === IDLE_LAST_ACTIVITY_KEY && e.newValue) {
        const parsed = Number(e.newValue);
        if (Number.isFinite(parsed) && parsed > lastActivityRef.current) {
          lastActivityRef.current = parsed;
          setShowWarning(false);
        }
      } else if (e.key === IDLE_LOGOUT_REASON_KEY && e.newValue === 'idle') {
        triggerTimeout();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        evaluateNow();
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
      'pointerdown',
    ];

    for (const ev of events) {
      window.addEventListener(ev, handleUserEvent, { passive: true });
    }
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const intervalId = window.setInterval(evaluateNow, 1000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, handleUserEvent);
      }
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [enabled, timeoutMs, warningBeforeMs, recordActivity, triggerTimeout]);

  return { showWarning, remainingSeconds, keepAlive };
}

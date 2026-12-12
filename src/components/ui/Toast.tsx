"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";

/** `action`: one button on the message, e.g. Undo (stays up a little longer). */
type ToastFn = (text: string, bad?: boolean, action?: { label: string; run: () => void }) => void;
const Ctx = createContext<ToastFn>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState<{ text: string; bad?: boolean; k: number; action?: { label: string; run: () => void } } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback<ToastFn>((text, bad, action) => {
    setT({ text, bad, k: Date.now(), action });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setT(null), bad ? 4500 : action ? 5500 : 2400);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {t && (
        <div key={t.k} className={`toast ${t.bad ? "bad" : ""}`} role="status">
          <span className={t.bad ? "no" : "ok"}>{t.bad ? "!" : "✓"}</span>
          <span>{t.text}</span>
          {t.action && <button type="button" className="toast-act" onClick={() => { t.action!.run(); setT(null); }}>{t.action.label}</button>}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

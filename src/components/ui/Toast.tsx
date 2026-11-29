"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";

type ToastFn = (text: string, bad?: boolean) => void;
const Ctx = createContext<ToastFn>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState<{ text: string; bad?: boolean; k: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback<ToastFn>((text, bad) => {
    setT({ text, bad, k: Date.now() });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setT(null), bad ? 4500 : 2400);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {t && (
        <div key={t.k} className={`toast ${t.bad ? "bad" : ""}`} role="status">
          <span className={t.bad ? "no" : "ok"}>{t.bad ? "!" : "✓"}</span>
          <span>{t.text}</span>
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

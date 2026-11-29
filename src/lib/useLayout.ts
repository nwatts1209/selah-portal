"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Per-user saved layout (table widths, tile layouts, split sizes).
 * Loads instantly from a local copy, then syncs from the user_layouts table.
 */
export function useLayoutStore<T>(key: string, fallback: T): [T, (v: T) => void] {
  const lsKey = `sl-layout:${key}`;
  const [value, setValue] = useState<T>(fallback);

  useEffect(() => {
    try { const v = localStorage.getItem(lsKey); if (v) setValue(JSON.parse(v)); } catch {}
    let cancel = false;
    (async () => {
      const sb = supabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const { data } = await sb.from("user_layouts").select("layout").eq("user_id", user.id).eq("key", key).maybeSingle();
      if (!cancel && data?.layout) {
        setValue(data.layout as T);
        try { localStorage.setItem(lsKey, JSON.stringify(data.layout)); } catch {}
      }
    })();
    return () => { cancel = true; };
  }, [key, lsKey]);

  const save = useCallback((v: T) => {
    setValue(v);
    try { localStorage.setItem(lsKey, JSON.stringify(v)); } catch {}
    (async () => {
      const sb = supabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      await sb.from("user_layouts").upsert({ user_id: user.id, key, layout: v, updated_at: new Date().toISOString() });
    })();
  }, [key, lsKey]);

  return [value, save];
}

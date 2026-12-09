"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "./Modal";
import { HoldButton } from "./HoldButton";
import { setDraftUser, listDrafts } from "@/lib/drafts/store";
import { setLeaveAsker, hasUnsavedChanges, confirmLeaveAll, flushDrafts, markLeaving, type LeaveChoice } from "@/lib/drafts/guard";

type Ask = { label: string; canSave: boolean; resolve: (c: LeaveChoice) => void };

/**
 * Never Lose My Work, app-wide. Lives once in each app shell (admin and client portal):
 *  - tells the draft store who is signed in (drafts are per person and survive logout),
 *  - asks Save / Leave, Keep Draft / Undo Changes before link clicks and Back with unsaved edits,
 *  - uses the browser's own "Leave site?" prompt on tab close or refresh (the draft is already saved),
 *  - on Sign Out with drafts, says they'll be here next time (never blocks signing out).
 */
export function UnsavedHost({ userId }: { userId: string }) {
  const router = useRouter();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [signout, setSignout] = useState<{ form: HTMLFormElement; n: number } | null>(null);
  const allowUnload = useRef(false);

  useEffect(() => { setDraftUser(userId); return () => setDraftUser(null); }, [userId]);

  useEffect(() => {
    setLeaveAsker((o) => new Promise<LeaveChoice>((resolve) => setAsk({ ...o, resolve })));
    return () => setLeaveAsker(null);
  }, []);

  // Tab close / refresh / crash: the draft is written right away; the browser asks "Leave site?".
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      flushDrafts();
      if (allowUnload.current || !hasUnsavedChanges()) return;
      e.preventDefault(); e.returnValue = "";
    };
    const hide = () => flushDrafts();
    window.addEventListener("beforeunload", before); window.addEventListener("pagehide", hide);
    return () => { window.removeEventListener("beforeunload", before); window.removeEventListener("pagehide", hide); };
  }, []);

  // Links inside the app. After the choice, the same link is clicked again so it navigates exactly as it would have.
  useEffect(() => {
    let bypass = false;
    const on = (e: MouseEvent) => {
      if (bypass) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page (or just a #hash)
      if (!hasUnsavedChanges()) return;
      e.preventDefault(); e.stopPropagation();
      confirmLeaveAll().then((ok) => {
        if (!ok) return;
        if (a.isConnected) { bypass = true; try { a.click(); } finally { bypass = false; } }
        else router.push(url.pathname + url.search + url.hash);
      });
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, [router]);

  // Back button: while there are unsaved edits, keep one extra history step so Back can ask first.
  useEffect(() => {
    let armed = false;
    const arm = () => {
      if (armed || !hasUnsavedChanges()) return;
      try { history.pushState({ ...(history.state ?? {}), __unsaved: 1 }, "", location.href); armed = true; } catch { /* ignore */ }
    };
    const pop = () => {
      if (!armed) return;
      armed = false;
      if (!hasUnsavedChanges()) { history.back(); return; }
      confirmLeaveAll().then((ok) => { if (ok) history.back(); else arm(); });
    };
    const t = setInterval(arm, 1000);
    document.addEventListener("input", arm, true); document.addEventListener("change", arm, true);
    window.addEventListener("popstate", pop);
    return () => { clearInterval(t); document.removeEventListener("input", arm, true); document.removeEventListener("change", arm, true); window.removeEventListener("popstate", pop); };
  }, []);

  // Sign Out: never blocked, but say the drafts are kept.
  useEffect(() => {
    const on = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (!f?.action || !new URL(f.action, location.href).pathname.endsWith("/auth/signout")) return;
      flushDrafts();
      const n = listDrafts().length;
      allowUnload.current = true; markLeaving(10000);
      if (!n) return;
      e.preventDefault();
      setSignout({ form: f, n });
    };
    document.addEventListener("submit", on, true);
    return () => document.removeEventListener("submit", on, true);
  }, []);

  const answer = (c: LeaveChoice) => { ask?.resolve(c); setAsk(null); };

  return (
    <>
      {ask && (
        <Modal title="Unsaved Changes" onClose={() => answer("stay")} autoDraft={false} footer={
          <div className="leave-acts">
            <button type="button" className="btn ghost" onClick={() => answer("stay")}>Stay Here</button>
            <HoldButton className="danger" onHold={() => answer("discard")}>Undo Changes And Leave</HoldButton>
            <button type="button" className="btn" onClick={() => answer("keep")}>Leave, Keep Draft</button>
            {ask.canSave && <button type="button" className="btn primary" onClick={() => answer("save")}>Save Changes</button>}
          </div>}>
          <p style={{ margin: 0 }}>You have changes that aren&apos;t saved yet{ask.label ? <> in <b>{ask.label}</b></> : null}.</p>
          <p className="note" style={{ margin: "6px 0 0" }}>Your draft is already kept on this device. Leave, Keep Draft brings it back next time you open it.</p>
        </Modal>
      )}
      {signout && (
        <Modal title="Sign Out" onClose={() => { allowUnload.current = false; setSignout(null); }} autoDraft={false} footer={
          <>
            <button type="button" className="btn" onClick={() => { allowUnload.current = false; setSignout(null); }}>Stay Signed In</button>
            <button type="button" className="btn primary" onClick={() => { allowUnload.current = true; signout.form.submit(); }}>Sign Out</button>
          </>}>
          <p style={{ margin: 0 }}>You have {signout.n === 1 ? "an unsaved draft" : `${signout.n} unsaved drafts`}. {signout.n === 1 ? "It" : "They"}&apos;ll be here when you log back in.</p>
        </Modal>
      )}
    </>
  );
}

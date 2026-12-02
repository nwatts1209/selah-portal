"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { startMicrosoft } from "@/lib/authClient";
import { cleanCode, CODE_MAX, codeLooksRight, friendlyAuthError, LOGIN_ERRORS, PASSWORD_MIN, passwordProblem } from "@/lib/authFlow";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { MicrosoftLogo } from "@/components/ui/MicrosoftLogo";
import { useToast } from "@/components/ui/Toast";
import { useKeepFocusVisible } from "@/lib/useKeepFocusVisible";

type Ms = { linked: boolean; email: string | null };

/**
 * Sign-In & Security: set or change a password, see / link Microsoft, sign out other devices.
 * Shared by Settings → My Account (admin) and the client portal account page. `back` is where Microsoft returns.
 */
export function SignInSecurityCard({ variant, back }: { variant: "admin" | "client"; back: string }) {
  const toast = useToast();
  const auth = () => supabaseBrowser().auth;
  useKeepFocusVisible();
  const [email, setEmail] = useState("");
  const [ms, setMs] = useState<Ms | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw1, setPw1] = useState(""), [pw2, setPw2] = useState("");
  const [nonceAsked, setNonceAsked] = useState(false), [nonce, setNonce] = useState("");
  const [busy, setBusy] = useState<"" | "pw" | "ms" | "out">("");
  const [err, setErr] = useState(""), [msErr, setMsErr] = useState("");
  const [confirmOut, setConfirmOut] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser().auth;
    sb.getUser().then(({ data }) => {
      const u = data.user; if (!u) return;
      setEmail(u.email ?? "");
      const az = (u.identities ?? []).find((i) => i.provider === "azure");
      setMs({ linked: !!az, email: (az?.identity_data?.email as string | undefined) ?? null });
    });
    const q = new URLSearchParams(window.location.search).get("signin_error"); // came back from Microsoft without linking
    if (q) setMsErr(LOGIN_ERRORS[q] ?? LOGIN_ERRORS.microsoft);
  }, []);

  function resetPw() { setPwOpen(false); setPw1(""); setPw2(""); setNonce(""); setNonceAsked(false); setErr(""); }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const problem = passwordProblem(pw1, pw2); if (problem) { setErr(problem); return; }
    if (nonceAsked && !codeLooksRight(nonce)) { setErr("Enter the code from the email."); return; }
    setBusy("pw");
    const { error } = await auth().updateUser(nonceAsked ? { password: pw1, nonce: cleanCode(nonce) } : { password: pw1 });
    if (error && !nonceAsked && (error.code === "reauthentication_needed" || /reauthenticat/i.test(error.message))) {
      // Supabase wants proof it's really you (session older than a day): email a code, then try again with it.
      const r = await auth().reauthenticate();
      setBusy("");
      if (r.error) { setErr(friendlyAuthError(r.error)); return; }
      setNonceAsked(true); setErr(""); toast("We Emailed You A Code"); return;
    }
    setBusy("");
    if (error) { setErr(friendlyAuthError(error)); return; }
    resetPw(); toast("Password Saved");
  }

  async function linkMicrosoft() {
    setMsErr(""); setBusy("ms");
    const m = await startMicrosoft(back, "link");
    if (m) { setMsErr(m); setBusy(""); }
  }

  async function signOutOthers() {
    setBusy("out");
    const { error } = await auth().signOut({ scope: "others" });
    setBusy(""); setConfirmOut(false);
    if (error) return toast(friendlyAuthError(error), true);
    toast("Signed Out Everywhere Else");
  }

  const title = <>Sign-In &amp; Security</>;
  const pwForm = pwOpen && (
    <form className="sis-form" onSubmit={savePassword} noValidate>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <div className="field-row">
        <label className="fl" htmlFor={`sis-pw1-${variant}`}>New Password</label>
        <input className="inp" id={`sis-pw1-${variant}`} type="password" autoComplete="new-password" minLength={PASSWORD_MIN} value={pw1} onChange={(e) => setPw1(e.target.value)} />
      </div>
      <div className="field-row">
        <label className="fl" htmlFor={`sis-pw2-${variant}`}>Type It Again</label>
        <input className="inp" id={`sis-pw2-${variant}`} type="password" autoComplete="new-password" minLength={PASSWORD_MIN} value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </div>
      {nonceAsked && (
        <div className="field-row">
          <label className="fl" htmlFor={`sis-code-${variant}`}>Code From Email</label>
          <input className="inp login-code" id={`sis-code-${variant}`} inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_MAX + 3} value={nonce} onChange={(e) => setNonce(e.target.value.replace(/[^\d ]/g, ""))} />
        </div>
      )}
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="sis-acts">
        <button type="submit" className="btn primary" disabled={!!busy}>{busy === "pw" ? "Saving…" : "Save Password"}</button>
        <button type="button" className="btn ghost" onClick={resetPw}>Cancel</button>
      </div>
    </form>
  );

  return (
    <section className={variant === "admin" ? "card size-l sis" : "cp-card sis"}>
      {variant === "admin"
        ? <div className="c-h"><span className="dot" /><h3>{title}</h3><span className="meta ell" title={email}>{email}</span></div>
        : <div className="cp-rowhead"><h2>{title}</h2></div>}

      <div className="sis-row">
        <span className="sis-ic"><Icon name="idcard" /></span>
        <div className="sis-txt"><b>Password</b><small>At least {PASSWORD_MIN} characters</small></div>
        {!pwOpen && <button type="button" className="btn sm" onClick={() => setPwOpen(true)}>Set Or Change</button>}
      </div>
      {pwForm}

      <div className="sis-row">
        <span className="sis-ic"><MicrosoftLogo /></span>
        <div className="sis-txt"><b>Microsoft</b>
          <small className="ell" title={ms?.email ?? undefined}>{ms === null ? "Checking…" : ms.linked ? (ms.email ?? "Linked") : "Not Linked"}</small>
        </div>
        {ms?.linked
          ? <span className="pill p-done">Linked</span>
          : <><Help label="About Microsoft Sign-In">Link your work Microsoft account so you can sign in with one tap.</Help>
            <button type="button" className="btn sm" onClick={linkMicrosoft} disabled={!!busy || ms === null}>{busy === "ms" ? "Opening…" : "Link"}</button></>}
      </div>
      {msErr && <p className="err" role="alert" style={{ margin: 0 }}>{msErr}</p>}

      <div className="sis-row">
        <span className="sis-ic"><Icon name="logout" /></span>
        <div className="sis-txt"><b>Other Devices</b><small>Phones, tablets and computers</small></div>
        {confirmOut
          ? <span className="sis-acts"><button type="button" className="btn sm danger" onClick={signOutOthers} disabled={!!busy}>{busy === "out" ? "Signing Out…" : "Yes, Sign Out"}</button><button type="button" className="btn sm ghost" onClick={() => setConfirmOut(false)}>Cancel</button></span>
          : <button type="button" className="btn sm" onClick={() => setConfirmOut(true)}>Sign Out Others</button>}
      </div>
    </section>
  );
}

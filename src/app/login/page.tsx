"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BrandLockup } from "@/components/ui/BrandMark";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { MicrosoftLogo } from "@/components/ui/MicrosoftLogo";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useKeepFocusVisible } from "@/lib/useKeepFocusVisible";
import { callbackUrl, startMicrosoft } from "@/lib/authClient";
import { cleanCode, CODE_MAX, codeLooksRight, friendlyAuthError, LOGIN_ERRORS, PASSWORD_MIN, passwordProblem, safeNext } from "@/lib/authFlow";

type Step = "main" | "code" | "reset-code" | "new-password";
const EMAIL_KEY = "sl-last-email"; // this browser only: fills the email box next time
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [step, setStep] = useState<Step>(params.get("step") === "new-password" ? "new-password" : "main");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [code, setCode] = useState("");
  const [pw1, setPw1] = useState(""), [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState<"" | "ms" | "pw" | "send" | "verify" | "save">("");
  const [err, setErr] = useState(LOGIN_ERRORS[params.get("error") ?? ""] ?? (params.get("error") ? LOGIN_ERRORS.link : ""));
  const [wait, setWait] = useState(0); // seconds until "Send A New Code" works again
  const emailRef = useRef<HTMLInputElement>(null), codeRef = useRef<HTMLInputElement>(null);
  const auth = () => supabaseBrowser().auth;
  useKeepFocusVisible();

  useEffect(() => { try { const e = localStorage.getItem(EMAIL_KEY); if (e) setEmail((cur) => cur || e); } catch { /* storage blocked */ } }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { if (step === "code" || step === "reset-code") codeRef.current?.focus(); }, [step]);
  useEffect(() => { // a reset link opened here: make sure the reset session is really there
    if (step !== "new-password") return;
    supabaseBrowser().auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail(data.user.email);
      else { setStep("main"); setErr(LOGIN_ERRORS.session); }
    });
  }, [step]);

  const remember = (e: string) => { try { localStorage.setItem(EMAIL_KEY, e); } catch { /* storage blocked */ } };
  const goIn = () => window.location.assign(next); // full load so the server sees the new session
  const cleanEmail = () => email.trim().toLowerCase();
  function needEmail(): string | null {
    const e = cleanEmail();
    if (EMAIL_RE.test(e)) return e;
    setErr("Enter your email address first."); emailRef.current?.focus(); return null;
  }

  async function microsoft() {
    setErr(""); setBusy("ms");
    const m = await startMicrosoft(next, "signin");
    if (m) { setErr(m); setBusy(""); }
  }

  async function signInWithPassword(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const em = needEmail(); if (!em) return;
    if (!password) { setErr("Enter your password, or use Email Me A Code."); return; }
    setBusy("pw");
    const { error } = await auth().signInWithPassword({ email: em, password });
    if (error) { setErr(friendlyAuthError(error)); setBusy(""); return; }
    remember(em); goIn();
  }

  async function sendCode(kind: "code" | "reset-code") {
    setErr("");
    const em = needEmail(); if (!em) return;
    setBusy("send");
    const { error } = kind === "code"
      ? await auth().signInWithOtp({ email: em, options: { emailRedirectTo: callbackUrl(next) } })
      : await auth().resetPasswordForEmail(em, { redirectTo: callbackUrl(next) });
    setBusy("");
    if (error) { setErr(friendlyAuthError(error)); return; }
    remember(em); setCode(""); setStep(kind); setWait(60);
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!codeLooksRight(code)) { setErr("Enter the code from the email (numbers only)."); return; }
    setBusy("verify");
    const { error } = await auth().verifyOtp({ email: cleanEmail(), token: cleanCode(code), type: step === "reset-code" ? "recovery" : "email" });
    setBusy("");
    if (error) { setErr(friendlyAuthError(error)); return; }
    if (step === "reset-code") { setStep("new-password"); return; }
    goIn();
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const problem = passwordProblem(pw1, pw2); if (problem) { setErr(problem); return; }
    setBusy("save");
    const { error } = await auth().updateUser({ password: pw1 });
    if (error) { setErr(friendlyAuthError(error)); setBusy(""); return; }
    goIn();
  }

  const back = () => { setStep("main"); setErr(""); setCode(""); };
  const errBox = err ? <p className="err login-err" role="alert">{err}</p> : null;

  return (
    <main className="login">
      <div className="card login-card">
        <BrandLockup />

        {step === "main" && <>
          <h1>Sign In</h1>
          {errBox}
          <button type="button" className="btn primary shimmer login-big" onClick={microsoft} disabled={!!busy}>
            <MicrosoftLogo />{busy === "ms" ? "Opening Microsoft…" : "Sign In With Microsoft"}
          </button>
          <div className="login-or" role="separator"><span>Or</span></div>
          <form className="login-form" onSubmit={signInWithPassword} noValidate>
            <div className="field-row">
              <label className="fl" htmlFor="email">Email</label>
              <input ref={emailRef} className="inp" id="email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
                required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
            </div>
            <div className="field-row">
              <label className="fl" htmlFor="password">Password</label>
              <div className="login-pw">
                <input className="inp" id="password" name="password" type={showPw ? "text" : "password"} autoComplete="current-password"
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="btn icon sm ghost" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide Password" : "Show Password"} aria-pressed={showPw}><Icon name={showPw ? "hide" : "eye"} /></button>
              </div>
            </div>
            <button type="submit" className="btn login-big" disabled={!!busy}>{busy === "pw" ? "Signing In…" : "Sign In"}</button>
          </form>
          <div className="login-links">
            <button type="button" className="login-link" onClick={() => sendCode("code")} disabled={!!busy}>{busy === "send" ? "Sending…" : "Email Me A Code Instead"}</button>
            <button type="button" className="login-link" onClick={() => sendCode("reset-code")} disabled={!!busy}>Forgot Password?</button>
          </div>
        </>}

        {(step === "code" || step === "reset-code") && <>
          <h1>{step === "code" ? "Enter Your Code" : "Reset Your Password"}</h1>
          <p className="login-sent">
            <span className="ell">Sent to <b>{cleanEmail()}</b></span>
            <Help label="About The Code">Type the code from the email here. Or tap the button in the email instead — it works in any browser or on another device. Codes expire after an hour.</Help>
          </p>
          {errBox}
          <form className="login-form" onSubmit={verifyCode} noValidate>
            <input type="email" name="email" autoComplete="username" value={cleanEmail()} readOnly hidden />
            <div className="field-row">
              <label className="fl" htmlFor="code">Code From Email</label>
              <input ref={codeRef} className="inp login-code" id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_MAX + 3}
                value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} placeholder="12345678" />
            </div>
            <button type="submit" className="btn primary login-big" disabled={!!busy}>{busy === "verify" ? "Checking…" : step === "code" ? "Sign In" : "Continue"}</button>
          </form>
          <div className="login-links">
            <button type="button" className="login-link" onClick={() => sendCode(step)} disabled={!!busy || wait > 0}>{wait > 0 ? `Send A New Code (${wait})` : "Send A New Code"}</button>
            <button type="button" className="login-link" onClick={back}>Use A Different Email</button>
          </div>
        </>}

        {step === "new-password" && <>
          <h1>Choose A New Password</h1>
          {errBox}
          <form className="login-form" onSubmit={savePassword} noValidate>
            <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
            <div className="field-row">
              <label className="fl" htmlFor="new-pw">New Password <Help label="Password Tips">At least {PASSWORD_MIN} characters. A short phrase is easy to remember and hard to guess. Your iPhone or Mac can suggest and save one for you.</Help></label>
              <input className="inp" id="new-pw" name="new-password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} value={pw1} onChange={(e) => setPw1(e.target.value)} />
            </div>
            <div className="field-row">
              <label className="fl" htmlFor="new-pw2">Type It Again</label>
              <input className="inp" id="new-pw2" name="confirm-password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            <button type="submit" className="btn primary login-big" disabled={!!busy}>{busy === "save" ? "Saving…" : "Save And Sign In"}</button>
          </form>
        </>}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}

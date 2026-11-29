"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

function LoginForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(params.get("error") ? "error" : "idle");
  const [msg, setMsg] = useState(params.get("error") ? "That sign-in link has expired or was already used. Send a new one." : "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const next = params.get("next") || "/companies";
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) { setState("error"); setMsg(error.message); } else { setState("sent"); }
  }

  return (
    <main className="login">
      <form className="card" onSubmit={submit}>
        <div className="cellrow"><div className="logo">S</div><div className="eyebrow">Turn Insight Into Impact</div></div>
        <h1>Sign In To Selah Portal</h1>
        {state === "sent" ? (
          <p className="note" style={{ fontSize: 14 }}>Check <b>{email}</b> for a sign-in link. You can close this tab once you click it.</p>
        ) : (
          <>
            <p className="note">Enter your email and we will send you a one-time sign-in link. No password needed.</p>
            <div className="field-row">
              <label className="fl" htmlFor="email">Email</label>
              <input className="inp" id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
            </div>
            {state === "error" && <p className="err">{msg}</p>}
            <button className="btn primary shimmer" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Email Me A Sign-In Link"}</button>
          </>
        )}
      </form>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}

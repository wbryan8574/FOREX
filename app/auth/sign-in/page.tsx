"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function SignInPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signInWithGoogle() {
    setBusy(true);
    setError("");
    try {
      const callbackURL = new URL("/", window.location.origin).toString();
      const result = await authClient.signIn.social({ provider: "google", callbackURL });
      if (result?.error) throw new Error(result.error.message || "Google sign-in failed.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google sign-in could not start.");
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#08111d", color: "#e8f1f8" }}>
      <section style={{ width: "100%", maxWidth: 420, padding: 32, borderRadius: 20, border: "1px solid #24364a", background: "#101d2b", boxShadow: "0 24px 80px #0007" }}>
        <div style={{ color: "#62d6a5", fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>FOREX AI</div>
        <h1 style={{ fontSize: 28, margin: "12px 0 8px" }}>Sign in to your workspace</h1>
        <p style={{ color: "#9fb1c3", lineHeight: 1.6, marginBottom: 24 }}>Use your Google account. MT4 terminals paired here will belong only to this authenticated account.</p>
        <button onClick={signInWithGoogle} disabled={busy} style={{ width: "100%", border: 0, borderRadius: 10, padding: "13px 16px", fontWeight: 700, cursor: busy ? "wait" : "pointer", background: "#f8fafc", color: "#101827" }}>
          {busy ? "Connecting to Google…" : "Continue with Google"}
        </button>
        {error && <p role="alert" style={{ color: "#ff9d9d", marginTop: 16 }}>{error}</p>}
        <p style={{ color: "#7f93a8", fontSize: 12, lineHeight: 1.5, marginTop: 22 }}>Your broker password and MT4 trading credentials are never requested by Google sign-in.</p>
      </section>
    </main>
  );
}

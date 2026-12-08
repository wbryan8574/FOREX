"use client";

import { useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function SignInPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = mode === "signup"
        ? await authClient.signUp.email({ name: name.trim() || email.split("@")[0], email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password });

      if (result?.error) throw new Error(result.error.message || "Authentication failed.");
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not authenticate. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#08111d", color: "#e8f1f8" }}>
      <section style={{ width: "100%", maxWidth: 440, padding: 32, borderRadius: 20, border: "1px solid #24364a", background: "#101d2b", boxShadow: "0 24px 80px #0007" }}>
        <div style={{ color: "#62d6a5", fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>FOREX AI</div>
        <h1 style={{ fontSize: 28, margin: "12px 0 8px" }}>{mode === "signin" ? "Sign in to your workspace" : "Create your workspace account"}</h1>
        <p style={{ color: "#9fb1c3", lineHeight: 1.6, marginBottom: 24 }}>Sign in using your email address and password. Google sign-in is no longer used.</p>
        <form onSubmit={submit}>
          {mode === "signup" && (
            <label style={{ display: "block", color: "#b8c7d6", fontSize: 13, marginBottom: 14 }}>
              Name
              <input value={name} onChange={e => setName(e.target.value)} autoComplete="name" placeholder="Your name" style={fieldStyle} />
            </label>
          )}
          <label style={{ display: "block", color: "#b8c7d6", fontSize: 13, marginBottom: 14 }}>
            Email address
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" style={fieldStyle} />
          </label>
          <label style={{ display: "block", color: "#b8c7d6", fontSize: 13, marginBottom: 18 }}>
            Password
            <input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} placeholder="At least 8 characters" style={fieldStyle} />
          </label>
          <button type="submit" disabled={busy} style={{ width: "100%", border: 0, borderRadius: 10, padding: "13px 16px", fontWeight: 700, cursor: busy ? "wait" : "pointer", background: "#62d6a5", color: "#08111d" }}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>
        {error && <p role="alert" style={{ color: "#ff9d9d", marginTop: 16 }}>{error}</p>}
        <p style={{ color: "#9fb1c3", fontSize: 13, marginTop: 20, textAlign: "center" }}>
          {mode === "signin" ? "New to FOREX AI?" : "Already have an account?"}{" "}
          <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); }} style={{ border: 0, background: "transparent", color: "#62d6a5", fontWeight: 700, cursor: "pointer" }}>
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
        <p style={{ color: "#7f93a8", fontSize: 12, lineHeight: 1.5, marginTop: 22 }}>Your broker password and trading credentials are never used for FOREX AI account sign-in. Each paired terminal remains tied to its authenticated account.</p>
      </section>
    </main>
  );
}

const fieldStyle: CSSProperties = {
  display: "block",
  boxSizing: "border-box",
  width: "100%",
  marginTop: 7,
  border: "1px solid #31465b",
  borderRadius: 9,
  padding: "12px 13px",
  background: "#0b1724",
  color: "#e8f1f8",
  outline: "none"
};

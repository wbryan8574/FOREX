"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

const ALLOWED_EMAIL = "bry.waf@gmail.com";

export default function SignInPage() {
  const router = useRouter();
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function sendCode() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email: ALLOWED_EMAIL,
        type: "sign-in"
      });
      if (result?.error) throw new Error(result.error.message || "Could not send the verification code.");
      setSent(true);
      setMessage("A one-time sign-in code has been sent to your authorised email address.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authClient.signIn.emailOtp({
        email: ALLOWED_EMAIL,
        otp: otp.trim()
      });
      if (result?.error) throw new Error(result.error.message || "The code is invalid or expired.");

      const device = await fetch("/api/device/enroll", { method: "POST", cache: "no-store" });
      const deviceResult = await device.json().catch(() => ({}));
      if (!device.ok) {
        await authClient.signOut();
        throw new Error(deviceResult.error || "This browser is not the registered FOREX AI laptop.");
      }

      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed. Request a new code and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#08111d", color: "#e8f1f8" }}>
      <section style={{ width: "100%", maxWidth: 440, padding: 32, borderRadius: 20, border: "1px solid #24364a", background: "#101d2b", boxShadow: "0 24px 80px #0007" }}>
        <div style={{ color: "#62d6a5", fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>FOREX AI · PRIVATE ACCESS</div>
        <h1 style={{ fontSize: 28, margin: "12px 0 8px" }}>Your private workspace</h1>
        <p style={{ color: "#9fb1c3", lineHeight: 1.6, marginBottom: 22 }}>Access is limited to your authorised email and the first trusted laptop browser. Google sign-in, passwords and public registration are disabled.</p>
        <div style={{ border: "1px solid #31465b", borderRadius: 10, padding: 13, marginBottom: 18, color: "#e8f1f8", background: "#0b1724" }}>
          <small style={{ display: "block", color: "#8298ad", marginBottom: 5 }}>AUTHORISED EMAIL</small>
          <b>{ALLOWED_EMAIL}</b>
        </div>
        {!sent ? (
          <button type="button" disabled={busy} onClick={sendCode} style={primaryButton}>
            {busy ? "Sending code…" : "Send one-time email code"}
          </button>
        ) : (
          <form onSubmit={verifyCode}>
            <label style={{ display: "block", color: "#b8c7d6", fontSize: 13, marginBottom: 16 }}>
              One-time verification code
              <input inputMode="numeric" autoComplete="one-time-code" required value={otp} onChange={e => setOtp(e.target.value)} placeholder="Enter the code from your email" style={fieldStyle} />
            </label>
            <button type="submit" disabled={busy || otp.trim().length < 4} style={primaryButton}>
              {busy ? "Verifying…" : "Verify and open FOREX AI"}
            </button>
            <button type="button" disabled={busy} onClick={sendCode} style={{ ...secondaryButton, marginTop: 10 }}>
              Send a new code
            </button>
          </form>
        )}
        {message && <p role="status" style={{ color: "#78ddb0", marginTop: 16 }}>{message}</p>}
        {error && <p role="alert" style={{ color: "#ff9d9d", marginTop: 16 }}>{error}</p>}
        <p style={{ color: "#7f93a8", fontSize: 12, lineHeight: 1.55, marginTop: 22 }}>Only the first browser successfully enrolled on your laptop will be trusted. Other browsers and devices will be denied. Keep this browser's site data and cookies enabled.</p>
      </section>
    </main>
  );
}

const primaryButton: CSSProperties = {
  width: "100%",
  border: 0,
  borderRadius: 10,
  padding: "13px 16px",
  fontWeight: 700,
  cursor: "pointer",
  background: "#62d6a5",
  color: "#08111d"
};

const secondaryButton: CSSProperties = {
  width: "100%",
  border: "1px solid #31465b",
  borderRadius: 10,
  padding: "12px 16px",
  fontWeight: 600,
  cursor: "pointer",
  background: "transparent",
  color: "#c6d5e3"
};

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

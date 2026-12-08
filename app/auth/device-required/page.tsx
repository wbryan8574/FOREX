export default function DeviceRequiredPage() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#08111d", color: "#e8f1f8" }}>
      <section style={{ width: "100%", maxWidth: 460, padding: 32, borderRadius: 20, border: "1px solid #24364a", background: "#101d2b" }}>
        <div style={{ color: "#62d6a5", fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>FOREX AI · DEVICE LOCK</div>
        <h1 style={{ fontSize: 26, margin: "14px 0 10px" }}>This laptop browser is not trusted</h1>
        <p style={{ color: "#9fb1c3", lineHeight: 1.65 }}>FOREX AI is restricted to the single laptop browser enrolled to your account. This browser does not have the registered device credential, or the device check could not be completed.</p>
        <p style={{ color: "#9fb1c3", lineHeight: 1.65 }}>Return to the original laptop and browser. Do not clear its site cookies or browser data.</p>
        <a href="/auth/sign-in" style={{ display: "inline-block", marginTop: 12, color: "#62d6a5" }}>Return to sign in</a>
      </section>
    </main>
  );
}

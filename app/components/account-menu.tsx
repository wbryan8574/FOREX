"use client";

import { authClient } from "@/lib/auth/client";

export function AccountMenu() {
  const { data, isPending } = authClient.useSession();
  if (isPending || !data?.user) return null;

  const user = data.user;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "5px 8px", borderRadius: 10, border: "1px solid var(--border, #314254)", background: "var(--panel, #101d2b)" }}>
      {user.image ? <img src={user.image} alt="" width={26} height={26} style={{ borderRadius: "50%" }} /> : <span style={{ width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", background: "#1d7358", color: "white", fontSize: 12 }}>{(user.name || user.email || "U").slice(0,1).toUpperCase()}</span>}
      <span style={{ fontSize: 12, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.name || user.email}</span>
      <button onClick={() => authClient.signOut()} style={{ border: 0, background: "transparent", color: "inherit", cursor: "pointer", fontSize: 12 }}>Sign out</button>
    </div>
  );
}

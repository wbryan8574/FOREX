import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "FOREX AI Desktop", description: "Private FX market intelligence workspace.", manifest: "/manifest.webmanifest", applicationName: "FOREX AI Desktop", appleWebApp: { capable: true, title: "FOREX AI", statusBarStyle: "black-translucent" }, icons: { icon: "/icons/forex-ai.svg", apple: "/icons/forex-ai.svg" }, themeColor: "#090e17" };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }

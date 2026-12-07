import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "FOREX AI | Market Intelligence", description: "Multi-timeframe FX analysis powered by NVIDIA Nemotron 3.5." };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }

import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.bryan.forexai",
  appName: "FOREX AI",
  webDir: "www",
  server: {
    url: "https://forex-ai-bryan-85774.vercel.app",
    cleartext: false,
    allowNavigation: ["forex-ai-bryan-85774.vercel.app"]
  },
  android: {
    allowMixedContent: false
  }
};

export default config;

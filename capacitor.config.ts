import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.journal.sanctuary",
  appName: "Journal",
  webDir: "dist",
  server: {
    androidScheme: "http",
    iosScheme: "capacitor",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
  ios: {
    contentInset: "automatic",
    scrollEnabled: true,
  },
};

export default config;

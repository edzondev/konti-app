import type { ExpoConfig } from "expo/config";
const projectId = "2a4640e5-ff57-4106-b9d0-2623bfea9d16";
const mimeTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const config: ExpoConfig = {
  name: "Konti",
  slug: "app-konti",
  version: "2.0.0",
  orientation: "portrait",
  scheme: "appkonti",
  icon: "./assets/images/icon.png",
  owner: "edzondev",
  ios: { bundleIdentifier: "com.konti.app" },
  android: {
    package: "com.konti.app",
    adaptiveIcon: {
      backgroundColor: "#F4F6F5",
      foregroundImage: "./assets/images/konti-adaptive-foreground.png",
      monochromeImage: "./assets/images/konti-icon-mono.png",
    },
  },
  experiments: { typedRoutes: true },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-secure-store",
    "expo-web-browser",
    [
      "expo-splash-screen",
      { image: "./assets/images/splash-icon.png", backgroundColor: "#F4F6F5" },
    ],
    [
      "expo-camera",
      {
        cameraPermission: "Fotografía tus comprobantes con Konti.",
        recordAudioAndroid: false,
        microphonePermission: false,
      },
    ],
    [
      "expo-image-picker",
      { photosPermission: "Elige la foto de tu comprobante.", microphonePermission: false },
    ],
    [
      "expo-sharing",
      {
        ios: {
          enabled: true,
          activationRule: { supportsImageWithMaxCount: 1, supportsFileWithMaxCount: 1 },
        },
        android: { enabled: true, singleShareMimeTypes: mimeTypes },
      },
    ],
  ],
  extra: { eas: { projectId } },
  runtimeVersion: { policy: "appVersion" },
  updates: { url: "https://u.expo.dev/" + projectId },
};
export default config;

// Configuration Capacitor prête pour compiler NEXILYA en vraie application native Android & iPhone.
// Après export vers GitHub, suivez NATIVE_BUILD.md pour générer l'APK (Android) ou l'IPA (iOS).
const config = {
  appId: 'com.nexilya.app',
  appName: 'NEXILYA',
  webDir: 'dist',
  bundledWebRuntime: false,
  backgroundColor: '#090D16',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'always',
    scrollEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#090D16',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#1E3A8A',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;

# Compiler NEXILYA en application native (Android & iPhone)

## 1. Préparer le projet (après export vers GitHub)
```bash
npm install
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios @capacitor/push-notifications @capacitor/splash-screen @capacitor/status-bar
npm run build
npx cap add android
npx cap add ios
npx cap sync
```

## 2. Notifications push même appli fermée (FCM)
- Ajoutez `google-services.json` (Android) dans `android/app/` depuis Firebase Console.
- Activez **Push Notifications** & **Background Modes → Remote notifications** dans Xcode (iOS).
- Ajoutez les permissions `RECORD_AUDIO`, `CAMERA`, `MODIFY_AUDIO_SETTINGS`, `POST_NOTIFICATIONS`, `VIBRATE` dans `android/app/src/main/AndroidManifest.xml`.

## 3. Générer l'APK / l'app iOS
- **Android** : `npx cap open android` → Android Studio → *Build → Build Bundle(s) / APK(s)*.
- **iPhone** : `npx cap open ios` → Xcode → *Product → Archive*.

## 4. Relais TURN gratuit (appels 4G/5G 100 % fiables)
Dans AI Studio → **Secrets**, ajoutez l'une de ces paires :
- **Cloudflare Calls** (recommandé, gratuit 1 000 Go/mois) : `CLOUDFLARE_TURN_KEY_ID` + `CLOUDFLARE_TURN_API_TOKEN`
- **Metered.ca** (gratuit 20 Go/mois) : `METERED_APP_NAME` + `METERED_API_KEY`
Puis cliquez sur **Republish**.

# Publishing HageLife to Google Play Store & Apple App Store

HageLife is built as an installable PWA **and** includes `capacitor.config.json` + `.well-known` verification files so you can package and publish it to both **Google Play Store** and **Apple App Store**.

---

## 1. Prerequisites

- Deploy your backend + frontend to a live HTTPS URL (for example on **Render** with **MongoDB Atlas**).
- Register developer accounts:
  - **Google Play Console** ($25 one-time fee) for Android.
  - **Apple Developer Program** ($99/year) + a Mac with **Xcode** for iOS.

---

## 2. Option A: Native Store Apps with Capacitor (Android & iOS)

Capacitor wraps your built React app (`dist/`) into real native Android (`.aab`) and iOS (`.ipa`) apps.

1. Point Capacitor at your deployed live API server in `capacitor.config.json` (or configure `VITE_API_URL` / server URL if splitting frontend/backend):
   - Keep `"url": "https://your-hagelife-domain.onrender.com"` inside `server` in `capacitor.config.json` if you want instant updates + live backend APIs, **or** bundle `dist/` locally.
2. Install Capacitor platforms locally:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
   npm run build
   npx cap add android
   npx cap add ios
   npx cap sync
   ```
3. **Google Play Store (Android)**:
   - Open Android Studio: `npx cap open android`
   - Generate a signed App Bundle: **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)**.
   - Upload the `.aab` in **Google Play Console → Production / Internal Testing**.
4. **Apple App Store (iOS)**:
   - Open Xcode on macOS: `npx cap open ios`
   - Select your Apple Developer Team under **Signing & Capabilities**.
   - Choose **Product → Archive → Distribute App → App Store Connect**.
   - Complete privacy disclosures and submit for App Store review.

---

## 3. Option B: Fast Google Play Store Release via TWA (Bubblewrap / PWABuilder)

Because HageLife already passes Web App Manifest & Service Worker installability checks:

1. Deploy HageLife to your HTTPS Render URL.
2. Visit [PWABuilder.com](https://www.pwabuilder.com) (or use `@bubblewrap/cli`), enter your URL, and download the signed Android `.aab` package.
3. Copy your Play Console App Signing SHA-256 fingerprint into `public/.well-known/assetlinks.json` and redeploy so the Chrome address bar is hidden completely.
4. Upload the `.aab` to Google Play Console.

---

## 4. Tilmaamaha Soo-Dejinta (Af-Soomaali)

- **Android (Play Store)**: Waxaad adeegsan kartaa **Capacitor** (`npx cap add android`) ama **PWABuilder** adigoo gelinaya URL-kaaga Render si aad u hesho faylka `.aab` ee la geliyo Google Play Console.
- **iOS (App Store)**: Waxaad ku furtaa Xcode (`npx cap add ios && npx cap open ios`) adigoo adeegsanaya akoonkaaga Apple Developer Program si aad ugu dirto App Store Connect.

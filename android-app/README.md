# Android app: RNCC Coach 3D and Depot Portal

This folder wraps two parts of the site as an Android app: the 3D coach viewer (`coach.html`) and the depot portal (`depot/`).
The high-speed platform, learning modules, ECR-OPT and fluid simulator are not included.
The site itself is not changed: `build-www.js` makes a copy in `www/` and adjusts only that copy.

## What the build does to the copy
- Web libraries (three.js, supabase-js) are downloaded once and shipped inside the app, so the 3D coach opens offline.
- Links to pages that are not in the app are removed. The app opens on the 3D coach; "Depot Portal" is in the top bar.
- The "open on a laptop" phone gate is removed in the copy only, and a phone layout is added (`app/app-mobile.css`, `app/app-mobile.js`): the 3D view stays full screen, Controls and Info slide over it, the search folds into an icon on narrow screens.
- A content-security policy is added to each page. Service workers are switched off (the app updates through the store).
- `/api/...` calls (AI tutor, translation) are sent to `API_BASE`. Without it those features show their offline message.
- The hardware back button closes the open panel or lab, goes depot to coach, and leaves the app from the coach.

## Build
Tools are kept outside the repo in `C:/Users/DELL/android-build` (JDK 21, Android SDK 36, signing key). Set `ANDROID_BUILD_DIR` to move them.

```
cd android-app
npm install
set API_BASE=https://your-deployed-site        (optional, no trailing slash)
npm run sync                                   (rebuilds www/ and copies it into the Android project)
node build-apk.js                              (debug APK for testing: dist/rncc-coach-debug.apk)
node build-apk.js release                      (signed release APK and AAB: dist/)
```

Install the debug APK on a phone with USB debugging: `adb install -r dist/rncc-coach-debug.apk`.
Upload the `.aab` (not the APK) to the Play Console.

The upload key is created on the first release build in `<tools>/keys`. **Back that folder up.** It is not in git. Use Play App Signing so Google holds the final signing key.

## Play Store checklist
Done in the project:
- Target and compile SDK 36 (Capacitor 8). Package id `in.vbhsrs.app`.
- Only the `INTERNET` permission. No camera, location, storage, contacts, ads or trackers.
- HTTPS only (cleartext off), no backups of app data, WebView debugging off, content-security policy on every page, navigation limited to the app's own pages (outside links open in the browser).
- Adaptive icon and splash screen generated for all densities.

Needed from you before publishing:
1. **Privacy policy** at a public URL. It must say the depot portal sends sign-in details and maintenance records to the Supabase project, the AI tutor sends the typed question and the part text to the server, and weather lookups go to open-meteo.com.
2. **Data safety form** in the Play Console to match (account email, user-entered records, app activity; data in transit encrypted; deletion route for accounts).
3. **Branding and authority.** The icon and pages use the Indian Railways logo and the national emblem. Google's impersonation and government-emblem rules mean an app that looks official without authorisation can be rejected or removed. Either get written permission from the Railways (and say so in the store listing), or publish as an independent training tool with a plain icon and a "not an official Indian Railways app" line. Decide this before submitting.
4. Store listing: title, short and full description, phone screenshots, a feature graphic, a content rating questionnaire, and a contact email.
5. Test on real devices, including a low-memory phone, before the production track. New personal Play accounts must run a closed test with 12 testers for 14 days first.
6. Sign-in accounts for review: give the Play reviewers a demo depot account.

## Known limits
- The depot portal and the AI tutor need a network connection. The 3D coach and its part cards work offline.
- The OCR feature loads its language data from a CDN at run time, so it works online only.
- Not tested on a physical device or emulator in this build environment (no device available). The web pages were checked at phone sizes in headless Chrome, and the APK builds.

## Hosting the APK on the site
`downloads/rncc-coach.apk` in the site root is a copy of the signed release APK. `vercel.json` serves it as a download (`application/vnd.android.package-archive`, attachment). Links: "Android App" in the top bar of the main page and the 3D coach, "Android app" under the depot sign-in, and the phone notice on the 3D coach page.
To publish a new version: run `node build-apk.js release` (raise `versionCode` in `android/app/build.gradle` first), copy `dist/rncc-coach-release.apk` to `downloads/rncc-coach.apk`, commit and push.
Phones show a "install unknown apps" prompt for a file installed from a website. That is normal for apps outside Google Play.

## v1.1.0 additions: AI, voice, offline OCR

- **AI in the app** calls `https://vbhsrs.vercel.app/api/assist` (set another server with `API_BASE=... node build-www.js`). The server answers CORS only for the app's own origins (`https://localhost`, `capacitor://localhost`).
- **Voice questions**: microphone button in the AI tutor and next to the "Ask AI" button. The app records a short clip (up to ~28 s, stops after silence) and the server turns it into text (`action: "stt"`). Audio is not stored. Needs the `RECORD_AUDIO` permission, asked only when the mic is tapped.
- **Photo OCR in the depot portal**: the camera opens through the system camera app (no CAMERA permission). The OCR engine and English data are bundled in the app (about 6 MB), so reading gauge photos works offline and the photo never leaves the device.
- **Play Console**: in the Data safety form declare that voice recordings are sent to the developer's server for transcription, are not shared with third parties beyond the AI provider that processes them, and are not stored. Mention this in the privacy policy as well.

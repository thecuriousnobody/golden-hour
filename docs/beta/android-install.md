# Android beta build — build, sign, install (tester phones)

**Status: written but NOT built or run.** This container can't download the Android SDK (`dl.google.com` is blocked), so the foreground service, signing config and these steps are unverified. Build on a machine with Android Studio (Rajeev's) or allow `dl.google.com` for the session.

## What was added
- `CallKeepService` (foreground service, microphone type, 30-min wake-lock cap) + `CallKeeperPlugin` bridge + `web/lib/callkeeper.ts` hook: starts when a conversation starts, stops 10 min after the last activity, on "New", or on sign-out.
- `MainActivity.onPause` keeps the WebView running while a call is active.
- Manifest: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE`, `WAKE_LOCK`, `POST_NOTIFICATIONS`.
- `app/build.gradle`: release signing reads `android/keystore.properties` (gitignored); `versionCode 2`, `versionName 1.0-beta1`.

## Build (on your machine)
```bash
# repo root
npm install
npm run sync            # static-exports web/ and runs cap sync android
cd android
./gradlew assembleDebug     # app/build/outputs/apk/debug/app-debug.apk  (auto debug-signed; installable)
```
**Important:** the APK talks to `https://golden-hour-fawn.vercel.app` (`web/lib/api-base.ts`). The beta backend changes (invite-code auth etc.) must be deployed there — or a preview URL set via `NEXT_PUBLIC_API_BASE_URL` at build time — or every call will 401/404.

## Release signing — your decision (keystore)
A debug-signed APK is enough for 2 phones and a handful of side-loaders. For a stable release identity (needed for Play and for updates over an existing install) create **your own** keystore and keep it and its passwords out of git, chat and CI logs:
```bash
keytool -genkeypair -v -keystore ~/golden-hour-release.keystore -alias goldenhour \
  -keyalg RSA -keysize 2048 -validity 10000
```
Then create `android/keystore.properties` (gitignored):
```
storeFile=/absolute/path/golden-hour-release.keystore
storePassword=...
keyAlias=goldenhour
keyPassword=...
```
and run `./gradlew assembleRelease` → `app/build/outputs/apk/release/app-release.apk`. Back the keystore up: losing it means testers must uninstall to update. Verify with `apksigner verify --print-certs app-release.apk`.

## Install on a tester's phone (side-load)
1. Send the APK file directly (Drive/WhatsApp/AirDrop-style share, or `adb install -r app-release.apk` over USB with USB debugging on).
2. On the phone: open the file → allow "Install unknown apps" for the app that opened it (Chrome/Files/WhatsApp) → Install. If Play Protect warns about an unrecognised app, choose "Install anyway" (it is a private beta build).
3. Open Golden Hour. Allow **Microphone**, **Location** and **Notifications** when asked (notifications make the "call in progress" bar visible).
4. Enter the personal **invite code**, your name, phone, one emergency contact, tick the consent box.
5. Updating: install the new APK over the old one (same signing key required).
6. Battery: Settings → Apps → Golden Hour → Battery → "Unrestricted" helps the call survive screen-lock on aggressive OEMs (Xiaomi, Oppo, Vivo, Samsung).

## Screen-lock test (to run on two phones before any tester)
1. Start a call (type or speak a case that makes the agent stream a long reply).
2. Press power to lock the screen immediately; wait 60 s; check the "Golden Hour — call in progress" notification is present.
3. Unlock: did the reply finish? Did spoken replies continue while locked? Does the mic still work after unlock?
4. Repeat with the app switched to another app instead of locking.
Record phone model, Android version, result. **Known risk:** WebView audio capture while locked is OEM-dependent; if the mic does not record while locked, the service still keeps the stream and TTS alive but voice input needs the screen on — then plan a native recorder.

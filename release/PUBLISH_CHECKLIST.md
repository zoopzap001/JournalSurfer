# Publish Checklist (Free Stores)

Targets: Indus Appstore (PhonePe), APKPure, GitHub Releases, Uptodown.

## 1. Before uploading (do once)
- [ ] Set your support email in `release/PRIVACY_POLICY.md` and `release/STORE_LISTING.md`.
- [ ] Host the privacy policy URL (easy: GitHub Pages from this repo, or paste `release/PRIVACY_POLICY.md` into a GitHub Gist/page).
- [ ] Confirm app version in `android/app/build.gradle` (`versionCode` / `versionName`). Bump for every update.
- [ ] Test on a real Android phone: feed loads, swipe, save, share, PDF/CSV, story card, Listen.

## 2. Build a signed release APK (recommended)
Debug APK works for testing, but use a signed release for stores.

### Create keystore (once, keep it safe)
```powershell
$env:JAVA_HOME="C:\Users\KIIT\AppData\Local\Programs\MicrosoftJDK-21\jdk-21.0.13.1+2"
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore journal-surfer-release.keystore -alias journalsurfer -keyalg RSA -keysize 2048 -validity 10000
```
Store the keystore + passwords safely. Losing it blocks future updates on some stores.

### Build
```powershell
cd "C:\Users\KIIT\Desktop\Code\PubMed Surfer"
npm run build
npx cap sync android
$env:JAVA_HOME="C:\Users\KIIT\AppData\Local\Programs\MicrosoftJDK-21\jdk-21.0.13.1+2"
cd android
.\gradlew.bat assembleRelease
```
(Configure signing in `android/app/build.gradle` or `~/.gradle/gradle.properties` first. If you skip signing config, use Android Studio "Generate Signed Bundle / APK" which is easiest.)

## 3. Store-specific notes

### Indus Appstore (PhonePe)
- Free developer signup. Upload APK/AAB, listing, screenshots, privacy policy URL.
- Good for India distribution.

### APKPure
- Developer console upload. Needs APK, icon, screenshots, description, privacy policy.

### Uptodown
- Submit app URL/APK for review. Provide clear description and screenshots.

### GitHub Releases
- Create a release tag (e.g. `v1.0.0`) and attach the APK.
- Add release notes (what's new).
- Good as the official download/support link.

## 4. Assets to prepare
- App icon (512x512 PNG)
- Feature/banner graphic (1024x500) if store asks
- Phone screenshots (at least 2-4): Feed card, search, saved vault, abstract/share
- Short + full description (see `release/STORE_LISTING.md`)
- Privacy policy URL

## 5. Release notes template
`v1.0.0 — Initial release`
- Swipe PubMed research as clean editorial cards
- Specialty feed + search
- Verbatim key excerpts with key stat highlights
- Save papers offline
- Listen (text-to-speech)
- Share as story card / PDF / CSV / text
- Optional AI summary mode (bring your own key)

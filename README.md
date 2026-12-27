# Journal Surfer

**60-word PubMed research cards for busy clinicians.**

Journal Surfer is an Android/PWA app that turns recent PubMed literature into a fast, swipeable editorial feed. It shows verbatim key excerpts from PubMed abstracts (no AI rewriting by default), so you can scan evidence quickly and open the full paper when needed.

## Key features

- **Inshorts-style vertical swipe deck** — smooth stacked-card reading flow for PubMed papers.
- **Zero-AI verbatim excerpt engine** — deterministic 50-65 word key excerpts extracted from PubMed abstract sentences (numbers/p-values/CIs preserved).
- **Optional AI rewrite (BYOK/local)** — bring your own API key or use local Ollama; off by default.
- **Offline saved vault** — save papers, tags, and notes locally with IndexedDB.
- **Export & share** — CSV/PDF export and a 1080x1350 Story Card PNG for sharing.
- **Listen (TTS)** — listen to the card summary when device TTS is available.
- **Android APK + PWA** — built with Vite + React + Capacitor.

## Download APK

Get the latest APK from the **Releases** page:

https://github.com/zoopzap001/JournalSurfer/releases

(You can also download the `app-debug.apk` artifact from GitHub Actions workflow runs.)

## Run & build locally

```bash
npm install
npm run dev
```

Build web + sync Android:

```bash
npm run build
npx cap sync android
```

Build debug APK:

```bash
cd android
./gradlew assembleDebug
```

Windows PowerShell:

```powershell
cd android
.\gradlew.bat assembleDebug
```

## Tech stack

- React + TypeScript + Vite
- Capacitor (Android)
- PubMed E-utilities (public API)
- IndexedDB (local saved vault)
- jsPDF (text PDF export)

## Disclaimer

Verbatim excerpts are generated from PubMed E-utilities for discovery and education. Read the full paper before clinical use. Not medical advice.

## Privacy

No account, no ads, no analytics SDK. Saved papers/settings stay on-device. Optional AI mode sends only the abstract text you choose to the provider you configure. See [`release/PRIVACY_POLICY.md`](release/PRIVACY_POLICY.md).

## Support

- Repo: https://github.com/zoopzap001/JournalSurfer
- Email: arrayanhealthcare@gmail.com

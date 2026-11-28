# Build instructions

Requirements: Node 22, JDK 21, Android SDK (platform 36, build‑tools 36.0.0), Python 3 with numpy, scipy, openpyxl, pyedflib (reference checks only).

```bash
cd liber-samekh
npm ci --legacy-peer-deps
npm test                       # Vitest suite (includes the SciPy reference check)
npm run build                  # type-check + Vite production build -> dist/
npx cap sync android
cd android
./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew bundleRelease        # app/build/outputs/bundle/release/app-release.aab
```

Install the debug APK: `adb install -r app/build/outputs/apk/debug/app-debug.apk`.

## Release signing (no keys in the repository)
Either create `~/.android/discovery-science-upload.properties` (the same convention as Celestial Above):
```
storeFile=/path/to/upload-keystore.jks
storePassword=…
keyAlias=…
keyPassword=…
```
or set `LS_KEYSTORE_FILE`, `LS_KEYSTORE_PASSWORD`, `LS_KEY_ALIAS`, `LS_KEY_PASSWORD` (CI). Without either, `bundleRelease` produces an **unsigned** bundle. Upload with Play App Signing enabled.

## Regenerating content and graphics
```bash
python3 -I tools/extract_liber_samekh.py <saved Liber_DCCC.html> content/liber_samekh.json
node tools/make_graphics.cjs          # launcher icons, splash, store graphics (Playwright Chromium)
python3 -I reference/python/make_fixtures.py   # SciPy reference fixtures
```

## CI
`.github/workflows/liber-samekh-android.yml` (repository root) runs the tests and builds the debug APK and unsigned AAB on every push touching `liber-samekh/`, uploading both as workflow artifacts.

## Architecture
Capacitor 7 (same stack as Celestial Above) with a TypeScript/Vite web layer, chosen because Neurosity's official SDK is JavaScript; a native `LsNative` Java plugin supplies compass, location, TTS, dictation, a foreground recording service and a Keystore‑backed secure store. Source map:

| Path | Purpose |
|---|---|
| `src/eeg` | provider interface, Neurosity provider, labelled simulator |
| `src/session` | recorder (incremental storage, sync, recovery), protocols, post‑hoc analysis |
| `src/dsp` | FFT, Welch, bands, filters, artifacts, z‑scores, window analyzer |
| `src/export` | CSV, streaming XLSX, research ZIP, EDF+/BIDS, SHA‑256, AES‑GCM |
| `src/content` | text database access, lexicon, pronunciation guidance, library essays |
| `src/geometry` | computed symbols and SVG rendering |
| `src/compass`, `src/astro`, `src/audio`, `src/journal`, `src/native` | engines |
| `src/ui` | screens |
| `android/app/src/main/java/com/discoveryscience/libersamekh` | native plugin and service |

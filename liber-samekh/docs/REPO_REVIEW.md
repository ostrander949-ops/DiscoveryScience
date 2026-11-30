# Review of existing Discovery Science repositories (2026‑11‑28)

Repositories available to this build: `DS03`, `celestial-above`, `discovery-science-ios`, `Discovery-Science`, `Discovery-Science01`, `DiscoveryScience`, `DS02` (plus unrelated `Heallows*`, `Option-*`, `MentalFitness`, `MFIT`, `InnerForest`, `ios-app-suite`, `five-years-ipad-private` visible in the account).

| Requested app | Found? | Notes |
|---|---|---|
| True Will | iOS shell only (`discovery-science-ios/TrueWill`) | SwiftUI web shell; no EEG code |
| Ars Paulina, Hekhalot, OBE350RC, Gamma360, De Heptarchia Mystica, Ars Astrorum, FiveBand | No source repositories | DS03 contains marketing pages only (e.g. `app/obe-induction.html`, `app/hekhalot-the-seven-palaces.html`) stating "EEG neurofeedback editions are coming" |
| Celestial Above | Yes (`celestial-above`) | Capacitor 7 Android/iOS app — **reused** |

## Reused from Celestial Above
* Android build infrastructure: Capacitor 7, AGP 8.7.2, SDK 36, the `~/.android/discovery-science-upload.properties` signing convention.
* `CelestialCompassPlugin.java` → compass in `LsNativePlugin.java` (rotation vector + fallback, screen‑rotation remap, smoothing, GeomagneticField declination).
* `CelestialLocationPlugin.java` → fused location.
* `planetaryHourAt` (src/interpretation.js) → `src/astro/context.ts`, and `astronomy-engine` for positions.

## Not found anywhere (built new)
Neurosity Crown connectivity, EEG streaming/recording, CSV/XLSX export, baseline normalisation/Z‑scores. No existing implementation was available, so these were implemented from the Neurosity SDK and documented methods, with tests.

Nothing in any existing repository was modified; the new app lives in its own folder `liber-samekh/`.

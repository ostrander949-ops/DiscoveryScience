# Automated test results

**v1.1 update (2026-11-29):** 65 tests pass (adds the guided-rite suite — every Crowley quote verified verbatim, section order, orientation, widdershins circuit, neurofeedback limited to contemplation — and a transient muscle-burst test). A complete Short rite was run end to end in Chromium with the simulator under Playwright's virtual clock: 26 steps, journey report generated, zero console errors. The v1.0 results below are kept for reference.

```
 ✓ tests/artifacts_z.test.ts > Artifact annotation > a clean simulated window is valid 31ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > flatline and saturation are DETECTED and exclude only that channel 12ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > a frontal blink is a SUSPECTED eye movement and invalidates the window 19ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > broadband high-frequency noise on all channels is SUSPECTED EMG / jaw, excluded from gamma 6ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > accelerometer motion, missing samples and protocol speech are DETECTED 13ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > needs at least 10 baseline windows 0ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > floors negligible baseline variance so z cannot explode 0ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > z uses log10 power against the baseline mean and SD 0ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > sustained elevation counts only consecutive valid windows 0ms
 ✓ tests/artifacts_z.test.ts > Filters and CSV > 60 Hz notch removes line noise by > 30 dB without touching alpha 1ms
 ✓ tests/artifacts_z.test.ts > Filters and CSV > CSV cells escape quotes/commas and never write NaN 0ms
 ✓ tests/artifacts_z.test.ts > Transient muscle bursts > a 1.5-s broadband burst inside a 4-s window is flagged and gamma is excluded 13ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > alpha10_20uV: PSD matches scipy.signal.welch to 1e-9 relative 10ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > alpha10_20uV: band powers match 2ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > theta6_plus_gamma40: PSD matches scipy.signal.welch to 1e-9 relative 4ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > theta6_plus_gamma40: band powers match 0ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > noise_plus_alpha: PSD matches scipy.signal.welch to 1e-9 relative 5ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > noise_plus_alpha: band powers match 0ms
 ✓ tests/dsp.reference.test.ts > Known-amplitude synthetic signals > Parseval: a sine of amplitude A integrates to A^2/2 within its band 3ms
 ✓ tests/dsp.reference.test.ts > Known-amplitude synthetic signals > individual alpha peak recovers 10.3 Hz to within 0.15 Hz 0ms
 ✓ tests/dsp.reference.test.ts > Known-amplitude synthetic signals > no alpha peak reported for a pure 20 Hz signal 0ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > great-circle bearings match independent reference values 1ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > Boleskine lies roughly north-north-west of London and is undefined at Boleskine itself 0ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > widdershins curves of three-quarters run East->South->West->North (Point II, B) 0ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > signed angle difference wraps correctly 0ms
 ✓ tests/compass_astro.test.ts > Astronomical context > unequal planetary hours: Sunday noon in London is a day hour of a Sun day 6ms
 ✓ tests/compass_astro.test.ts > Astronomical context > first day hour is ruled by the day ruler 3ms
 ✓ tests/compass_astro.test.ts > Astronomical context > sun altitude is plausible and moon phases are named 14ms
 ✓ tests/recorder.test.ts > Session recorder > records every sample incrementally with phase tags and builds valid baselines 677ms
 ✓ tests/content.test.ts > Historical source integrity > Point I contains every section of the verified edition, in order 2ms
 ✓ tests/content.test.ts > Historical source integrity > Point II comments on the same sections and Point III is present 0ms
 ✓ tests/content.test.ts > Historical source integrity > opening and closing lines are verbatim 1ms
 ✓ tests/content.test.ts > Historical source integrity > the directional system comes from Point II, not from a generic table 0ms
 ✓ tests/content.test.ts > Historical source integrity > modern editorial footnotes are never reproduced, only recorded 3ms
 ✓ tests/content.test.ts > Historical source integrity > incomplete source lines are flagged unresolved rather than completed 0ms
 ✓ tests/content.test.ts > Historical source integrity > content carries a version and witness hash 0ms
 ✓ tests/content.test.ts > Historical source integrity > every cited source id exists in the manifest; unresolved sources are marked 0ms
 ✓ tests/content.test.ts > Pronunciation engine > lists every barbarous name with Crowley's verbatim gloss 0ms
 ✓ tests/content.test.ts > Pronunciation engine > applies Crowley's own F rule and never claims certainty for voces magicae 0ms
 ✓ tests/recorder.test.ts > Session recorder > detects missing samples from device timestamps and marks the interruption 81ms
 ✓ tests/recorder.test.ts > Session recorder > drops duplicated packets without double-counting 7ms
 ✓ tests/recorder.test.ts > Session recorder > remaps channels by name when the device reports a different order 1ms
 ✓ tests/recorder.test.ts > Session recorder > recovers an interrupted session from what is on disk 51ms
 ✓ tests/geometry.test.ts > Symbol geometry > pentagram vertices form a regular pentagon on the unit circle 1ms
 ✓ tests/geometry.test.ts > Symbol geometry > every single-stroke pentagram uses the five star lines exactly once 2ms
 ✓ tests/geometry.test.ts > Symbol geometry > unicursal hexagram visits all six points in one closed line 0ms
 ✓ tests/geometry.test.ts > Symbol geometry > Tree of Life has 10 Sephiroth and 22 paths with Samekh between Tiphereth and Yesod 0ms
 ✓ tests/geometry.test.ts > Symbol geometry > every symbol has an explanation, sources and a classification; SVG renders 3ms
 ✓ tests/rite.test.ts > Guided rite > full: walks every Point I section in order 1ms
 ✓ tests/rite.test.ts > Guided rite > full: every Crowley quote is verbatim from the text database 1ms
 ✓ tests/rite.test.ts > Guided rite > full: elements follow Point II orientation and widdershins circuit 0ms
 ✓ tests/rite.test.ts > Guided rite > full: neurofeedback only in contemplation; baselines precede the rite 1ms
 ✓ tests/rite.test.ts > Guided rite > short: walks every Point I section in order 0ms
 ✓ tests/rite.test.ts > Guided rite > short: every Crowley quote is verbatim from the text database 0ms
 ✓ tests/rite.test.ts > Guided rite > short: elements follow Point II orientation and widdershins circuit 0ms
 ✓ tests/rite.test.ts > Guided rite > short: neurofeedback only in contemplation; baselines precede the rite 0ms
 ✓ tests/rite.test.ts > Guided rite > durations: full ~40 min, short ~25 min (reading at about a minute per section) 2ms
 ✓ tests/recorder.test.ts > Session recorder > long-duration recording keeps memory bounded (ring buffer) and rotates raw parts 1394ms
 ✓ tests/export.test.ts > SHA-256 > matches node:crypto for many lengths and chunkings 12ms
 ✓ tests/export.test.ts > Exports > quick CSV: one row per processed window with the required columns, and no fabricated values 13ms
 ✓ tests/export.test.ts > Exports > research ZIP contains every required file and valid checksums 2430ms
 ✓ tests/export.test.ts > Exports > XLSX opens in openpyxl with all 14 worksheets 662ms
 ✓ tests/export.test.ts > Exports > EDF header is well formed 810ms
 ✓ tests/export.test.ts > Exports > encrypted export round-trips 10ms
 ✓ tests/export.test.ts > Exports > reported statistics are reproducible from the exported feature file 6ms
```

Generated 2026-11-28 in the build container (Linux, Node 22, Vitest 3.2.4; Python reference: SciPy 1.18.1, NumPy 2.5.3, pyedflib 0.1.42).

**No physical EEG hardware was used.** All EEG data in these tests come from the deterministic simulator or from known-frequency synthetic signals. The Android APK was built and inspected (aapt2) but not run on a device or emulator (no KVM in the build container).

## Vitest (`npm test`)

```
 ✓ tests/artifacts_z.test.ts > Artifact annotation > a clean simulated window is valid 35ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > flatline and saturation are DETECTED and exclude only that channel 21ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > a frontal blink is a SUSPECTED eye movement and invalidates the window 18ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > broadband high-frequency noise on all channels is SUSPECTED EMG / jaw, excluded from gamma 10ms
 ✓ tests/artifacts_z.test.ts > Artifact annotation > accelerometer motion, missing samples and protocol speech are DETECTED 17ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > needs at least 10 baseline windows 0ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > floors negligible baseline variance so z cannot explode 0ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > z uses log10 power against the baseline mean and SD 0ms
 ✓ tests/artifacts_z.test.ts > Z-score engine > sustained elevation counts only consecutive valid windows 0ms
 ✓ tests/artifacts_z.test.ts > Filters and CSV > 60 Hz notch removes line noise by > 30 dB without touching alpha 1ms
 ✓ tests/artifacts_z.test.ts > Filters and CSV > CSV cells escape quotes/commas and never write NaN 0ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > alpha10_20uV: PSD matches scipy.signal.welch to 1e-9 relative 10ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > alpha10_20uV: band powers match 1ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > theta6_plus_gamma40: PSD matches scipy.signal.welch to 1e-9 relative 3ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > theta6_plus_gamma40: band powers match 0ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > noise_plus_alpha: PSD matches scipy.signal.welch to 1e-9 relative 6ms
 ✓ tests/dsp.reference.test.ts > Welch PSD vs independent SciPy reference > noise_plus_alpha: band powers match 0ms
 ✓ tests/dsp.reference.test.ts > Known-amplitude synthetic signals > Parseval: a sine of amplitude A integrates to A^2/2 within its band 2ms
 ✓ tests/dsp.reference.test.ts > Known-amplitude synthetic signals > individual alpha peak recovers 10.3 Hz to within 0.15 Hz 1ms
 ✓ tests/dsp.reference.test.ts > Known-amplitude synthetic signals > no alpha peak reported for a pure 20 Hz signal 0ms
 ✓ tests/recorder.test.ts > Session recorder > records every sample incrementally with phase tags and builds valid baselines 628ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > great-circle bearings match independent reference values 1ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > Boleskine lies roughly north-north-west of London and is undefined at Boleskine itself 0ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > widdershins curves of three-quarters run East->South->West->North (Point II, B) 0ms
 ✓ tests/compass_astro.test.ts > Compass and directional engine > signed angle difference wraps correctly 0ms
 ✓ tests/compass_astro.test.ts > Astronomical context > unequal planetary hours: Sunday noon in London is a day hour of a Sun day 9ms
 ✓ tests/compass_astro.test.ts > Astronomical context > first day hour is ruled by the day ruler 3ms
 ✓ tests/compass_astro.test.ts > Astronomical context > sun altitude is plausible and moon phases are named 16ms
 ✓ tests/recorder.test.ts > Session recorder > detects missing samples from device timestamps and marks the interruption 73ms
 ✓ tests/recorder.test.ts > Session recorder > drops duplicated packets without double-counting 7ms
 ✓ tests/recorder.test.ts > Session recorder > remaps channels by name when the device reports a different order 1ms
 ✓ tests/recorder.test.ts > Session recorder > recovers an interrupted session from what is on disk 53ms
 ✓ tests/content.test.ts > Historical source integrity > Point I contains every section of the verified edition, in order 1ms
 ✓ tests/content.test.ts > Historical source integrity > Point II comments on the same sections and Point III is present 0ms
 ✓ tests/content.test.ts > Historical source integrity > opening and closing lines are verbatim 1ms
 ✓ tests/content.test.ts > Historical source integrity > the directional system comes from Point II, not from a generic table 0ms
 ✓ tests/content.test.ts > Historical source integrity > modern editorial footnotes are never reproduced, only recorded 4ms
 ✓ tests/content.test.ts > Historical source integrity > incomplete source lines are flagged unresolved rather than completed 0ms
 ✓ tests/content.test.ts > Historical source integrity > content carries a version and witness hash 0ms
 ✓ tests/content.test.ts > Historical source integrity > every cited source id exists in the manifest; unresolved sources are marked 0ms
 ✓ tests/content.test.ts > Pronunciation engine > lists every barbarous name with Crowley's verbatim gloss 0ms
 ✓ tests/content.test.ts > Pronunciation engine > applies Crowley's own F rule and never claims certainty for voces magicae 0ms
 ✓ tests/geometry.test.ts > Symbol geometry > pentagram vertices form a regular pentagon on the unit circle 1ms
 ✓ tests/geometry.test.ts > Symbol geometry > every single-stroke pentagram uses the five star lines exactly once 1ms
 ✓ tests/geometry.test.ts > Symbol geometry > unicursal hexagram visits all six points in one closed line 0ms
 ✓ tests/geometry.test.ts > Symbol geometry > Tree of Life has 10 Sephiroth and 22 paths with Samekh between Tiphereth and Yesod 0ms
 ✓ tests/geometry.test.ts > Symbol geometry > every symbol has an explanation, sources and a classification; SVG renders 4ms
 ✓ tests/recorder.test.ts > Session recorder > long-duration recording keeps memory bounded (ring buffer) and rotates raw parts 1527ms
 ✓ tests/export.test.ts > SHA-256 > matches node:crypto for many lengths and chunkings 12ms
 ✓ tests/export.test.ts > Exports > quick CSV: one row per processed window with the required columns, and no fabricated values 9ms
 ✓ tests/export.test.ts > Exports > research ZIP contains every required file and valid checksums 2304ms
 ✓ tests/export.test.ts > Exports > XLSX opens in openpyxl with all 14 worksheets 580ms
 ✓ tests/export.test.ts > Exports > EDF header is well formed 833ms
 ✓ tests/export.test.ts > Exports > encrypted export round-trips 14ms
 ✓ tests/export.test.ts > Exports > reported statistics are reproducible from the exported feature file 6ms
 Test Files  7 passed (7)
      Tests  55 passed (55)
```

## Independent reference reproduction (`reference/python/run_reference_checks.py`)

Run against a research ZIP exported by the app from a simulated Brief session (also executed inside `tests/export.test.ts`):

```
band power: 89 valid windows re-computed with scipy; worst relative error 4.32e-07
alpha z: worst absolute difference 5.14e-07
EDF: channel 1 read back by pyedflib, max deviation 0.0008 uV (resolution 0.0015 uV)
ALL CHECKS PASSED
```

Relative errors of ~4e-7 come from exporting values to 7 significant digits; the in-memory comparison against `scipy.signal.welch` (tests/dsp.reference.test.ts) agrees to 1e-9.

## Android build

- `./gradlew assembleDebug` → `app-debug.apk` (6.9 MB), package `com.discoveryscience.libersamekh`, versionName 1.0.0, minSdk 23, targetSdk 36.
- `./gradlew bundleRelease` → `app-release.aab` (5.3 MB), **unsigned** (no upload key in the build environment; see BUILD.md).

## Browser smoke test (Playwright, Chromium)

All seven destinations rendered; simulator connected; a manual recording of 20 s produced a report with the SIMULATED banner; a Brief contemplative session started and ended early, routing to a pre-filled journal entry. Zero page errors or console errors.

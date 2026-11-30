# Known limitations

## Validation
* **No physical EEG hardware testing has been done.** The Neurosity provider is written against the SDK 7.5.1 type definitions and documentation; see HARDWARE_VALIDATION_CHECKLIST.md.
* The APK has been built and inspected but **not run on a phone or emulator** (no virtualisation in the build environment).
* Screen‑off recording relies on a foreground service plus WebView networking; it must be verified per device (some manufacturers' battery managers kill background apps).

## EEG
* **Bluetooth streaming is not supported.** The SDK needs Web Bluetooth (absent in Android WebView) or a React Native BLE transport. Wi‑Fi only.
* High gamma is experimental and only with `rawUnfiltered`; the Crown's analogue bandwidth is not published.
* Artifact detection is heuristic; muscle activity and cortical gamma cannot be fully separated with 8 dry electrodes.
* Spectral analysis runs only while recording (the Live tab shows raw traces while merely monitoring).
* No ICA or source separation.

## Historical content
* Transcribed from a single web witness; collation with the 1929 printing and hermetic.com is outstanding. Footnote attributions are provisional.
* Goodwin (1852) and Goetia (1904) texts are not yet ingested; the comparison view marks them pending.
* Spirit pentagram stroke orders, the Mark of the Beast, Plate X sigils and the Book 4 circle design are not drawn (unverified sources).
* Pronunciation guides are rule‑based readings of Crowley's spelling; no historical pronunciation exists for the barbarous names.
* No recorded original narration is bundled; users record or import their own.
* Copyright clearance per territory (especially regarding O.T.O. claims) needs legal review before store release.

## Voicebox narration
* Tested against a mock server implementing Voicebox's OpenAI-compatible API (`/v1/audio/voices`, `/v1/audio/speech`), not yet against the real Voicebox app on the user's computer.
* The phone and computer must be on the same network and Voicebox must have network access allowed; generation speed depends on the computer (prepare narration in advance).

## Product
* The release AAB is unsigned until an upload key is configured.
* Store screenshots show the built‑in simulator (labelled), not real EEG.
* English only.
* The Discovery Science apps named in the brief (True Will, Ars Paulina, Hekhalot, OBE350RC, Gamma360, De Heptarchia Mystica, Ars Astrorum, FiveBand) are not in the repositories available to this build, so no code from them could be reused; see REPO_REVIEW.md.

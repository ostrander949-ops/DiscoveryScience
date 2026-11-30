# LIBER SAMEKH — THE BORNLESS ONE

*The Knowledge and Conversation of the Holy Guardian Angel* · Discovery Science, Inc. · Android · `com.discoveryscience.libersamekh`

A historically faithful digital study edition of Aleister Crowley's **Liber Samekh (Liber DCCC)** combined with a personal **EEG research laboratory** for the Neurosity Crown. The traditional religious purpose of the ceremony is presented as history; EEG is treated strictly as a measurement of physiological activity, never as a detector of supernatural entities.

## How it's organised (v1.1 — practice first)
1. **Practice** — choose the Full (~36 min) or Short (~26 min) rite and begin. A full-screen guided player walks you through Liber Samekh one step at a time:
   preparation → stillness (eyes open / eyes closed: your personal EEG baseline) → banishing → **A** the Oath and **Aa** at the centre → **B** Air (East) → widdershins three-quarter turns to **C** Fire (South), **D** Water (West), **E** Earth (North) → **F** Spirit rising, facing Boleskine → **Ff** → **G** Spirit received → **Gg** the Attainment → **H** → **J** "Such are the Words!" → extended silence → return.
   Every step shows what to do now (modern guidance), where to face (live compass), the words of the section, and — one tap away — *what Crowley wrote* (verbatim from Point II/III) and the full commentary. After each section a timed silent contemplation holds Crowley's own image for that quarter, with gentle neurofeedback. Pause, go back, skip or ground-and-exit at any moment. Works with or without a headset.
2. **Journal** — every rite and recording with your notes (Liber Actionum). Each rite opens a **journey report**: your EEG step by step (alpha/theta/gamma relative to your own baseline), what stood out, and the full research report with exports.
3. **Study** — the encyclopedia: complete edition (Points I–III), barbarous names, interactive circle, sacred geometry, Scholar's Library.
- **Narration in your own voice (v1.2)** — the rite can be spoken by your **Voicebox** voice (e.g. "Monty") from the Voicebox app on your computer. In Voicebox turn on Settings → Server → *Allow network access*; in the app open Settings → *Voicebox narration*, enter the computer's address, tap **Connect & list voices**, then **Prepare all narration** (26 step guides + the 12 sections read aloud). Clips are cached on the phone, so prepared rites play offline. Falls back to the phone's voice if Voicebox can't be reached.
4. **Headset** — Neurosity sign-in, live research view, research protocols (fixed-length sessions and a secular control), longitudinal comparison, exports.

## Documentation
| | |
|---|---|
| [HISTORICAL_SOURCES.md](HISTORICAL_SOURCES.md) | sources, provenance, unresolved points, copyright |
| [docs/EEG_METHODOLOGY.md](docs/EEG_METHODOLOGY.md) | acquisition, Welch, bands, artifacts, Z‑scores, quality score |
| [docs/EXPORT_SCHEMA.md](docs/EXPORT_SCHEMA.md) | CSV / XLSX / ZIP / EDF / BIDS / encryption |
| [docs/BUILD.md](docs/BUILD.md) | build, signing, architecture |
| [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) | automated test results |
| [docs/HARDWARE_VALIDATION_CHECKLIST.md](docs/HARDWARE_VALIDATION_CHECKLIST.md) | what must still be verified on a real Crown |
| [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | limitations |
| [docs/PRIVACY_POLICY.md](docs/PRIVACY_POLICY.md) | privacy policy |
| [docs/REPO_REVIEW.md](docs/REPO_REVIEW.md) | what was reused from existing Discovery Science code |
| [store/STORE_LISTING.md](store/STORE_LISTING.md) | Play listing, graphics, screenshots |

## Quick start
```bash
npm ci --legacy-peer-deps && npm test && npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
```

**Status:** feature‑complete build, tested with synthetic/simulated data and an independent SciPy reference. **Not yet validated on physical Neurosity hardware.**

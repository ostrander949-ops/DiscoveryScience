# LIBER SAMEKH — THE BORNLESS ONE

*The Knowledge and Conversation of the Holy Guardian Angel* · Discovery Science, Inc. · Android · `com.discoveryscience.libersamekh`

A historically faithful digital study edition of Aleister Crowley's **Liber Samekh (Liber DCCC)** combined with a personal **EEG research laboratory** for the Neurosity Crown. The traditional religious purpose of the ceremony is presented as history; EEG is treated strictly as a measurement of physiological activity, never as a detector of supernatural entities.

## Destinations
1. **Sanctum** — time, sun, moon, planetary hour (context only), headset and 8‑channel quality, latest session, trends, notes, edition.
2. **Liber DCCC** — Points I–III with section lettering A–J, Crowley's footnotes, provenance labels, barbarous‑name study with reading guides and uncertainty.
3. **Ceremonial Chamber** — Historical mode (every section, with Point II's quarters, colours, widdershins circuit, Boleskine bearing, live compass, AR camera view, narration) and Contemplative mode (10/20/30‑min modern sessions, secular controls, manual recording; pause/skip/end/grounding exit).
4. **Sacred Geometry** — computed pentagrams, Spirit pentagrams, hexagram, unicursal hexagram, Tree of Life; animation, pinch‑zoom, SVG/PNG export, sources.
5. **EEG Laboratory** — Neurosity sign‑in, device selection, live research/five‑band views, sessions, reports, exports, longitudinal comparison; clearly labelled simulator.
6. **Liber Actionum** — private diary linked to sessions, time‑locked observations, dictation.
7. **Scholar's Library** — history from the Stele of Jeu to Crowley with citations, comparison, supplementary works, source manifest, narration audio library (record/import your own).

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

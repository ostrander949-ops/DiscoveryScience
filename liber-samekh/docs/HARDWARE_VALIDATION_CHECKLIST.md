# Hardware validation checklist

None of these items has been performed. Physical Neurosity Crown testing is required before release. Record the date, phone model, Android version, Crown OS version and result for each.

## Connection
- [ ] Sign in, list devices, select Crown; channel names shown come from device metadata and match the Neurosity app.
- [ ] `raw` stream: 16‑sample epochs at 256 Hz; samples/second over 10 min within 0.5 % of 256.
- [ ] `rawUnfiltered` stream works; high gamma becomes available.
- [ ] Signal quality, accelerometer, battery, focus, calm streams arrive.
- [ ] Turn Crown Wi‑Fi off for 30 s mid‑recording → `signal_interruption`, gap counted in `samples_missing`, `signal_recovered` on return, re‑subscription after 10 s without data.
- [ ] Device markers appear in the Neurosity console (addMarker).

## Timing & storage
- [ ] Device vs receipt timestamp offset is stable (< 200 ms drift over 30 min).
- [ ] 30‑min Extended session with screen off: foreground notification visible, no missing samples beyond Wi‑Fi gaps, audio continues.
- [ ] Force‑stop the app mid‑session → on relaunch the session is recovered and its raw sample count equals rows on disk.
- [ ] 2‑hour manual recording: memory stable, export completes.

## Signal sanity
- [ ] Eyes closed vs open: posterior (PO3/PO4) alpha increase visible.
- [ ] Deliberate blinks → `eye_movement` (suspected) on F5/F6.
- [ ] Jaw clench 5 s → `muscle_emg` / `jaw_or_facial`; gamma_absolute_quiet empty for those windows.
- [ ] Head nods → `head_movement` (detected).
- [ ] Remove one electrode → `no_contact` / `flatline`, channel excluded.
- [ ] Compare a 5‑min eyes‑closed segment's PSD with the Neurosity app/SDK `psd` stream.

## Phone features
- [ ] Compass heading within ±10° of a reference compass after calibration, portrait and landscape; true north after location set; declination value plausible.
- [ ] Boleskine bearing matches an independent calculator.
- [ ] TTS, narration recording/import/playback, Bluetooth headphones, silent mode.
- [ ] Voice dictation in the journal.
- [ ] CSV/XLSX/ZIP open in Excel, Python and the Discovery Science analysis workflow; EDF opens in EDFbrowser/MNE; `sha256sum -c checksums.sha256` passes.
- [ ] Reduced‑motion, TalkBack labels, large fonts.

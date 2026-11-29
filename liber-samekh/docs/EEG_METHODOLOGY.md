# EEG methodology

Every parameter below is also written into each export (`analysis_configuration.json`, XLSX *Methodology* sheet), and every reported statistic can be recomputed from the exported files with `reference/python/run_reference_checks.py`.

## Acquisition
* Device: Neurosity Crown via `@neurosity/sdk` 7.5.1, Wi‑Fi streaming. Channel names and order come from `getInfo()` / each epoch's `info.channelNames`; the known Crown montage (CP3, C3, F5, PO3, PO4, F6, C4, CP4) is used **only to validate**, never assumed. If an epoch's order differs from the session's, samples are remapped by name and a `channel_order_mismatch` event is logged.
* Stream: `raw` (default; device notch 50/60 Hz and 2–45 Hz band‑pass, 2nd‑order Butterworth, per Neurosity docs) or `rawUnfiltered`.
* Sampling rate as reported by the device (Crown: 256 Hz; 16‑sample epochs).
* Auxiliary streams recorded: signal quality (v1: status + SD per channel), accelerometer, device status/battery, manufacturer focus & calm, powerByBand (device), connection state.
* **Three clocks per sample:** device time (`info.startTime + i/fs`, SDK timesync enabled), phone receipt time (UTC), phone monotonic clock. `device_sample_index` is derived from device time; gaps in it are missing samples (counted, logged as events, never filled in the files). Overlapping/duplicate packets are trimmed and counted.
* Incremental storage: samples are appended to CSV parts of 60,000 rows (≈3.9 min) through a buffered writer flushed every second; only an 8‑s ring buffer is held in memory. The manifest is saved every 10 s; interrupted sessions are recovered on next launch from what is on disk and marked `recovered_incomplete`.

## Events
Recorded when they actually happen (not when scheduled): session start/end, phase start/end (baseline EO/EC, reading, contemplation, recovery), historical section displayed, speech start/end, pause/resume, phase skipped, user observation, movement, signal interruption/recovery, missing samples, grounding exit. Onsets in seconds from session start, plus UTC, monotonic time and the device sample index at that moment.

## Guided rite: phases and steps (v1.1)
Each rite step sets the recording phase: `preparation`, `baseline_eo`, `baseline_ec`, `banishing`, `reading` (Point I sections, section id recorded), `section_contemplation` (the timed silence after each section), `contemplation` (final silence), `recovery`. Eyes-open phases (preparation, banishing, reading) are compared with the eyes-open baseline; eyes-closed phases with the eyes-closed baseline. Step boundaries are ACTUAL `rite_step` events (including back-steps and pauses), placed on the EEG timeline by the device sample index; the journey report assigns each analysis window to the step containing its centre and reports mean z of valid windows per step. "I'm reading aloud" marks speech intervals, which are excluded from statistics.

## Analysis windows
4‑s windows, 2‑s step (50 % overlap), on the device‑time sample grid. Window completeness = received / expected samples. For spectral estimation only, short gaps are bridged linearly inside the window; such windows (completeness < 95 %) are flagged `missing_samples` and excluded.

## Spectral estimation
Welch: periodic Hann window, 512‑sample (2‑s) segments, 256 overlap, nfft 512 (0.5 Hz bins), constant detrend, density scaling (µV²/Hz), mean over segments — identical to `scipy.signal.welch(x, fs, 'hann', 512, 256, 512, 'constant', True, 'density', 'mean')`, verified to 1e‑9.

Band power = Σ PSD(f)·Δf for lo ≤ f < hi:
delta 1–4, theta 4–8, alpha 8–13, beta 13–30, low gamma 30–45 Hz.
**High gamma (55–95 Hz)** is computed only for `rawUnfiltered` recordings (bins within ±2 Hz of line harmonics excluded) and is labelled experimental: the `raw` stream is band‑passed at 45 Hz on the device, and the Crown's analogue bandwidth is not published.

`rawUnfiltered` preprocessing (analysis copies only): zero‑phase biquad high‑pass 1 Hz, notch at the configured line frequency (Q = 30) and harmonics.

Derived: relative power (band / total 1–45 Hz), individual alpha peak (max of mean PSD 7–14 Hz, parabolic interpolation; empty if the maximum is at the range edge), normalised spectral entropy (1–45 Hz), theta/alpha, theta/beta, alpha/beta, log‑log PSD slope 20–45 Hz. Global values = mean over channels valid in that window.

## Artifacts (annotated, never deleted)
| Code | Level | Rule |
|---|---|---|
| flatline | detected | SD < 0.1 µV |
| saturation | detected | \|x\| ≥ 2000 µV |
| missing_samples | detected | completeness < 95 % |
| no_contact | detected | device quality = noContact |
| head_movement | detected | accelerometer magnitude SD > 0.05 g or pitch/roll change > 5° |
| speech_interval | detected | user marked reading aloud (protocol annotation) |
| poor_signal | suspected | device quality = bad |
| electrode_instability | suspected | peak‑to‑peak > 250 µV |
| eye_movement | suspected | F5/F6 1–4 Hz excursion > 120 µV with F5–F6 r > 0.8 |
| muscle_emg | suspected | 20–45 Hz log‑log slope > −0.5 and gamma rel > 25 %, **or** a transient burst: the RMS of >25 Hz activity in any 0.5‑s block exceeds 3× the lower‑quartile block RMS of the window (added in v1.1 after simulated short jaw clenches produced spurious gamma z spikes) |
| jaw_or_facial | suspected | EMG signature on ≥ 4 channels |
| line_interference | suspected | (rawUnfiltered) line bin / neighbours > 8 |

Channel exclusion: flatline, saturation, no_contact, electrode_instability, poor_signal. Window exclusion: missing_samples, head_movement, speech_interval, jaw_or_facial, eye_movement, < 6 usable channels; phase statistics additionally exclude windows straddling a phase boundary. **Gamma** additionally excludes channels with muscle_emg or line_interference (`gamma_absolute_quiet`). Movement/speech windows are reported separately and never pooled with quiet‑state gamma. Consumer dry‑electrode EEG cannot fully separate scalp‑muscle activity from cortical gamma; "suspected" flags are heuristics.

Note: Crowley's own Point III advises tightening the jaw and muttering during the ceremony. Both produce strong EMG; the modern contemplative sessions do not ask for either.

## Z‑scores
`z = (log10 P − mean_b) / max(SD_b, 0.05)` over valid windows of the reference baseline; ≥ 10 valid baseline windows required (else no z). Log transform because band power is approximately log‑normal. Reference rule: reading (eyes open) vs eyes‑open baseline; contemplation and recovery (eyes closed) vs eyes‑closed baseline; fall back to the combined within‑session baseline. Rolling historical (last 10 sessions) and session‑type baselines are available in the longitudinal laboratory. Live z during a session uses the baseline available at that moment; **exported z are recomputed post‑hoc** against the final baselines.

Reported: current, mean, median, maximum valid, 95th percentile (linear interpolation), seconds ≥ threshold (default 2), longest sustained run and number of sustained episodes (consecutive valid windows ≥ threshold lasting ≥ 10 s; invalid windows break runs), accepted window counts.

## Recording quality score
`100 × (0.4 × sample completeness + 0.4 × valid‑window fraction + 0.2 × mean device signal‑quality score)`, with great = 1, good = 0.75, bad = 0.25, noContact = 0 (valid‑window fraction substituted if no device quality was received).

## Neurofeedback
Variables: relative alpha, alpha stability (1 − CV of the last 5 valid windows), alpha z, theta z, artifact‑controlled gamma z. Only during phases that allow it (contemplation, manual). Suspended when the window is invalid or device quality < 0.5. Output: a faint ring and optionally a soft tone whose pitch (not loudness) follows the value. No text, no "events", no escalation rewards.

## Interpretation
EEG measures electrical activity at the scalp. No statistic in this app detects or scores contact with any being or spiritual attainment. Comparisons between sessions and with the secular control are descriptive.

## Validation status
Verified with synthetic and simulated signals and an independent SciPy implementation (docs/TEST_RESULTS.md). **Not yet validated against a physical Crown** (HARDWARE_VALIDATION_CHECKLIST.md).

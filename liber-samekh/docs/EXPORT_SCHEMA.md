# Export schema

Conventions for every file: UTC timestamps (`*_utc_ms` = ms since 1970‑01‑01T00:00:00Z; ISO strings end in `Z`); EEG in µV; band power µV²; PSD µV²/Hz. **Missing value = empty cell (CSV/XLSX) or `n/a` (TSV). Nothing is imputed or zero‑filled.** Data from the simulator are labelled in README.txt, the Summary sheet and the `simulated` column.

## Quick CSV (`…_features.csv`)
One row per **processed 4‑s window** (`row_type = processed_window`).

| Column | Meaning |
|---|---|
| session_id, window_index | identifiers |
| timestamp_utc | window centre (device time) |
| elapsed_seconds, window_start_s, window_end_s | seconds from first sample |
| phase, historical_section, eyes | context at window centre |
| {delta,theta,alpha,beta,gamma}_absolute | global absolute power µV² (valid channels) |
| {…}_relative | band / total 1–45 Hz |
| alpha_z, theta_z, beta_z, gamma_z, delta_z | post‑hoc z (gamma_z from gamma_absolute_quiet); empty if invalid or no baseline |
| z_baseline | which baseline was used |
| gamma_absolute_quiet | low gamma over channels without EMG/line flags; empty if window invalid |
| high_gamma_absolute, high_gamma_z | only for rawUnfiltered recordings |
| theta_alpha_ratio, theta_beta_ratio, alpha_beta_ratio, individual_alpha_peak_hz, spectral_entropy, total_power_1_45 | derived |
| focus, calm | manufacturer metrics as last received; empty if none |
| signal_quality | mean device quality score 0–1 |
| completeness | fraction of expected samples present |
| artifact_flag, artifact_codes | 1 if any flag; `code:level` list |
| valid_window, invalid_reasons, valid_channels | validity |
| simulated | 1 = simulator |
| {CH}_{band}_abs / _rel, {CH}_iaf_hz, {CH}_valid, {CH}_gamma_valid, {CH}_device_quality | per channel |

## XLSX
Sheets: Summary · EEG Samples (raw; capped at the configured row count ≤ 1,048,574, with a notice; full data in ZIP) · Band Power (= Quick CSV) · Z‑Scores · Baseline · Phase Comparison · Gamma Analysis · Signal Quality · Channel Statistics · Artifacts · Events · Astronomy · Journal · Methodology.

## Research ZIP `LIBER-SAMEKH-<session-id>/`
| File | Content |
|---|---|
| README.txt | human summary, conventions, interpretation limits |
| session_metadata.json | manifest: device, channel order and source, stream, counts, analysis config, protocol, text version, location (if enabled) |
| eeg_raw.csv | one row per **raw sample**: sample_index, device_sample_index, packet_index, timestamp_device_utc_ms, timestamp_receipt_utc_ms, monotonic_ms, elapsed_seconds (receipt), phase, historical_section, connection_state, {CH}_uV…, signal_quality_score, movement_flag |
| eeg_features.csv | = Quick CSV |
| eeg_psd.csv | global PSD per window (0.5 Hz bins) |
| channels.tsv | BIDS‑style channel table |
| events.tsv | onset, duration, trial_type, value, phase, historical_section, timestamp_utc, monotonic_ms, device_sample_index, source |
| artifacts.csv | window_index, start/end sample, code, level (detected/suspected), channel, value, rule |
| signal_quality.csv | device quality stream as received |
| accelerometer.csv | device accelerometer stream |
| device_metrics.csv | focus/calm/battery as received |
| baseline.json | all baselines (mean/SD of log10 power, SD used, n, floored, sufficiency) |
| analysis_configuration.json | every parameter |
| astronomical_context.json | sun/moon/planets and planetary hour at session start (context only) |
| historical_context.json | text version, witness, sections displayed |
| session_summary.json | all reported statistics |
| journal.json | only if the user included it |
| eeg.edf | optional EDF+C (16‑bit, exact physical range, annotations) |
| bids/ | optional EEG‑BIDS 1.9 layout (dataset_description, _eeg.edf, _eeg.json, _channels.tsv, _events.tsv) |
| checksums.sha256 | SHA‑256 of every file above (`sha256sum -c` compatible) |

## Encrypted exports (`.zip.lsenc`)
`"LSENC1\n"` | 16‑byte salt | 12‑byte IV | AES‑256‑GCM ciphertext+tag; key = PBKDF2‑HMAC‑SHA256(passphrase, salt, 310000).

```python
import sys, hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
d = open(sys.argv[1], "rb").read(); assert d[:7] == b"LSENC1\n"
salt, iv, ct = d[7:23], d[23:35], d[35:]
key = hashlib.pbkdf2_hmac("sha256", sys.argv[2].encode(), salt, 310000, 32)
open(sys.argv[1].removesuffix(".lsenc"), "wb").write(AESGCM(key).decrypt(iv, ct, None))
```

## Uploading to ChatGPT or Claude
`eeg_features.csv` (small, one row per window) plus `session_summary.json` and `README.txt` are the most useful files for an AI assistant; `eeg_raw.csv` is large (≈55 MB per 30 min).

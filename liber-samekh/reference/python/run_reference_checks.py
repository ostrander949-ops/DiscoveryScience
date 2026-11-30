#!/usr/bin/env python3
"""
Independent end-to-end reproduction of the app's statistics from a research ZIP.

    python3 -I reference/python/run_reference_checks.py LIBER-SAMEKH-<id>.zip

Uses only NumPy/SciPy/pyedflib, NOT the app's code.  For every processed window in
eeg_features.csv it re-reads the raw samples from eeg_raw.csv, recomputes Welch PSD and
band powers per channel, averages over the channels the app marked valid, and compares
with the exported values.  It then recomputes the alpha Z-scores from baseline.json and
checks checksums.sha256 and (if present) the EDF file.  Exit code 0 = all checks pass.
"""
import csv, hashlib, io, json, math, sys, zipfile
import numpy as np
from scipy.signal import welch

BANDS = {"delta": (1, 4), "theta": (4, 8), "alpha": (8, 13), "beta": (13, 30), "gamma": (30, 45)}

def bp(f, p, lo, hi):
    m = (f >= lo) & (f < hi)
    return float(p[m].sum() * (f[1] - f[0]))

def main(path):
    z = zipfile.ZipFile(path)
    root = z.namelist()[0].split("/")[0] + "/"
    read = lambda n: z.read(root + n)
    fails = 0
    # checksums
    for line in read("checksums.sha256").decode().strip().splitlines():
        h, name = line.split("  ", 1)
        if hashlib.sha256(read(name)).hexdigest() != h:
            print("CHECKSUM MISMATCH", name); fails += 1
    meta = json.loads(read("session_metadata.json"))
    fs = meta["samplingRate"]; names = meta["channelNames"]; a = meta["analysis"]
    win, step = int(a["windowSec"] * fs), int(a["stepSec"] * fs)
    raw = list(csv.DictReader(io.StringIO(read("eeg_raw.csv").decode())))
    n = max(int(r["device_sample_index"]) for r in raw) + 1
    X = np.full((len(names), n), np.nan)
    for r in raw:
        i = int(r["device_sample_index"])
        for c, nm in enumerate(names):
            v = r[f"{nm}_uV"]; X[c, i] = float(v) if v != "" else np.nan
    feats = list(csv.DictReader(io.StringIO(read("eeg_features.csv").decode())))
    worst = 0.0; checked = 0
    for row in feats:
        if row["valid_window"] != "1" or meta["stream"] != "raw":
            continue
        s = int(round(float(row["window_start_s"]) * fs))
        seg = X[:, s:s + win]
        if np.isnan(seg).any():
            continue
        valid = row["valid_channels"].split("|")
        powers = {b: [] for b in BANDS}
        for c, nm in enumerate(names):
            if nm not in valid: continue
            f, p = welch(seg[c], fs=fs, window="hann", nperseg=a["welch"]["nperseg"], noverlap=a["welch"]["noverlap"], nfft=a["welch"]["nfft"], detrend="constant", scaling="density")
            for b, (lo, hi) in BANDS.items(): powers[b].append(bp(f, p, lo, hi))
        for b in ["delta", "theta", "alpha", "beta"]:
            ref = float(np.mean(powers[b])); got = float(row[f"{b}_absolute"])
            rel = abs(ref - got) / max(abs(ref), 1e-12); worst = max(worst, rel)
        checked += 1
    print(f"band power: {checked} valid windows re-computed with scipy; worst relative error {worst:.2e}")
    if checked == 0 or worst > 1e-4: fails += 1
    # z-scores
    base = json.loads(read("baseline.json"))
    zw = 0.0
    for row in feats:
        if row["alpha_z"] == "": continue
        label = row["z_baseline"]
        b = next(v for v in base.values() if v and v["label"] == label)
        bb = b["bands"]["alpha"]; ref = (math.log10(float(row["alpha_absolute"])) - bb["mean"]) / bb["sdUsed"]
        zw = max(zw, abs(ref - float(row["alpha_z"])))
    print(f"alpha z: worst absolute difference {zw:.2e}")
    if zw > 1e-4: fails += 1
    # EDF
    if root + "eeg.edf" in z.namelist():
        import pyedflib, tempfile, os
        with tempfile.NamedTemporaryFile(suffix=".edf", delete=False) as t:
            t.write(read("eeg.edf")); tp = t.name
        e = pyedflib.EdfReader(tp)
        sig = e.readSignal(0); e.close(); os.unlink(tp)
        ok = np.nanmax(np.abs(sig[: n] - np.nan_to_num(X[0, : len(sig)], nan=sig[: n].min()))) if n else 0
        res = (np.nanmax(X[0]) - np.nanmin(X[0])) / 65535
        print(f"EDF: channel 1 read back by pyedflib, max deviation {ok:.4f} uV (resolution {res:.4f} uV)")
        if ok > res * 1.01 + 1e-9: fails += 1
    print("ALL CHECKS PASSED" if not fails else f"{fails} CHECK(S) FAILED")
    return 1 if fails else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))

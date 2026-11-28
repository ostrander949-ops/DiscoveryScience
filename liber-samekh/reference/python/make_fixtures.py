#!/usr/bin/env python3
"""Independent reference values computed with NumPy/SciPy (not with the app's code).

Writes tests/fixtures/welch_reference.json, used by tests/dsp.reference.test.ts.
    python3 -I reference/python/make_fixtures.py
"""
import json, os, sys
import numpy as np
from scipy.signal import welch

FS = 256
BANDS = {"delta": (1, 4), "theta": (4, 8), "alpha": (8, 13), "beta": (13, 30), "gamma": (30, 45)}

def band_power(f, p, lo, hi):
    df = f[1] - f[0]
    m = (f >= lo) & (f < hi)
    return float(p[m].sum() * df)

def case(name, x):
    f, p = welch(x, fs=FS, window="hann", nperseg=512, noverlap=256, nfft=512,
                 detrend="constant", return_onesided=True, scaling="density", average="mean")
    tot = band_power(f, p, 1, 45)
    bp = {b: band_power(f, p, *r) for b, r in BANDS.items()}
    return {"name": name, "x": [float(v) for v in x], "freqs": f.tolist(), "psd": p.tolist(),
            "band_abs": bp, "band_rel": {b: v / tot for b, v in bp.items()}, "total": tot}

rng = np.random.default_rng(20261128)
t = np.arange(FS * 4) / FS
cases = [
    case("alpha10_20uV", 20 * np.sin(2 * np.pi * 10 * t)),
    case("theta6_plus_gamma40", 15 * np.sin(2 * np.pi * 6 * t) + 3 * np.sin(2 * np.pi * 40 * t + 0.3)),
    case("noise_plus_alpha", 5 * rng.standard_normal(t.size) + 10 * np.sin(2 * np.pi * 9.5 * t)),
]
out = os.path.join(os.path.dirname(__file__), "..", "..", "tests", "fixtures", "welch_reference.json")
json.dump({"generator": "scipy.signal.welch", "scipy": __import__("scipy").__version__, "numpy": np.__version__,
           "fs": FS, "cases": cases}, open(out, "w"))
print("wrote", os.path.normpath(out))

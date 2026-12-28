"""Generate a synthetic student dataset that matches the app's features.

Why synthetic?  Public datasets (UCI 697, OULAD) don't contain the exact
features this app collects (e.g. UCI 697 has no attendance column). So:

  * the APP model is trained on this synthetic data, clearly labelled as such;
  * ml/uci_experiment.py evaluates the same approach on the real UCI dataset
    for your report.

The generator uses a hidden "engagement" and "ability" score per student, so
features are correlated the way real data tends to be, plus noise so the
problem isn't trivially easy.

Usage:  python -m ml.generate_synthetic_data --n 4000
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from ml.features import FEATURES

OUT = Path(__file__).parent / "data" / "synthetic_students.csv"


def generate(n: int = 4000, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    engagement = rng.normal(0, 1, n)
    ability = 0.4 * engagement + rng.normal(0, 0.9, n)

    attendance = np.clip(82 + 11 * engagement + rng.normal(0, 7, n), 15, 100)
    submission = np.clip(80 + 13 * engagement + rng.normal(0, 9, n), 0, 100)
    gpa = np.clip(2.9 + 0.55 * ability + rng.normal(0, 0.3, n), 0.5, 4.0)
    assess_avg = np.clip(62 + 10 * ability + 4 * engagement + rng.normal(0, 7, n), 5, 100)
    # Fewer sessions attended -> longer absence streaks (Poisson-ish)
    consec = rng.poisson(np.clip((100 - attendance) / 9, 0.1, None))
    trend = np.round(rng.normal(0.6 * engagement, 2.2, n), 2)

    # Ground-truth risk (unknown to the model) + noise
    logit = (
        -2.9
        - 0.075 * (attendance - 80)
        - 0.05 * (assess_avg - 60)
        - 0.035 * (submission - 80)
        - 0.9 * (gpa - 2.9)
        + 0.22 * consec
        - 0.35 * trend
        + rng.normal(0, 0.8, n)
    )
    p = 1 / (1 + np.exp(-logit))
    dropout = rng.binomial(1, p)

    next_score = np.clip(assess_avg + 1.8 * trend + 0.08 * (attendance - 80) + rng.normal(0, 6, n), 0, 100)

    df = pd.DataFrame({
        "attendance_rate": attendance.round(1),
        "assessment_avg": assess_avg.round(1),
        "assignment_submission_rate": submission.round(1),
        "previous_gpa": gpa.round(2),
        "consecutive_absences": consec,
        "assessment_trend": trend,
        "dropout": dropout,
        "next_score": next_score.round(1),
    })
    assert list(df.columns[: len(FEATURES)]) == FEATURES
    return df


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=4000)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    df = generate(args.n, args.seed)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT, index=False)
    print(f"Saved {len(df)} rows -> {OUT}  (dropout rate {df.dropout.mean():.1%})")

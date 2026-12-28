"""Checks on the trained model's saved metadata and on as-of scoring."""
import json
from datetime import date
from pathlib import Path

from app.services.ml_service import risk_level
from ml.features import build_features

META = json.loads((Path(__file__).resolve().parents[1] / "ml" / "artifacts" / "metadata.json").read_text())


def test_thresholds_are_ordered_and_meet_targets():
    t = META["thresholds"]
    assert 0 < t["review"] < t["high"] < 1
    # The tuned bar must catch more at-risk students than the default 0.5 did
    c = META["classification"]
    assert c["test"]["recall"] > c["test_at_default"]["recall"]


def test_model_is_calibrated_and_curves_saved():
    cal = META["classification"]["calibration"]
    assert META["classification"]["calibrated"] is True
    assert cal["brier_after"] <= cal["brier_before"] + 0.005
    assert len(cal["curve_after"]) >= 5
    assert len(META["classification"]["sweep"]) >= 10


def test_risk_level_uses_given_thresholds():
    assert risk_level(0.30, high=0.47, review=0.26) == "medium"
    assert risk_level(0.30, high=0.6, review=0.35) == "low"
    assert risk_level(0.50, high=0.47, review=0.26) == "high"


def test_build_features_trend_sign():
    f = build_features([True] * 10, [70, 60, 50], [True, False], 3.0)
    assert f.assessment_trend < 0 and f.attendance_rate == 100.0 and f.assignment_submission_rate == 50.0
"""Loads trained models and turns features into explained predictions.

SHAP is run in *probability space* with a model-agnostic explainer, so it
works whichever model train.py selected, and each contribution reads as
"raised / lowered the risk by N percentage points".

SHAP explains how the MODEL reached its number. It does not show that a
factor CAUSES dropout — the UI says this next to every explanation.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap

from ml.features import FEATURES, FEATURE_LABELS, StudentFeatures

ART = Path(__file__).resolve().parents[2] / "ml" / "artifacts"

# Fallbacks for models trained before thresholds were tuned (train.py now saves them)
DEFAULT_HIGH = 0.60
DEFAULT_REVIEW = 0.35


def risk_level(p: float, high: float = DEFAULT_HIGH, review: float = DEFAULT_REVIEW) -> str:
    return "high" if p >= high else "medium" if p >= review else "low"


class MLService:
    def __init__(self, artifacts: Path = ART):
        self.risk_model = joblib.load(artifacts / "risk_model.joblib")
        self.score_model = joblib.load(artifacts / "score_model.joblib")
        self.metadata = json.loads((artifacts / "metadata.json").read_text())
        bg = pd.read_csv(artifacts / "shap_background.csv")[FEATURES]
        masker = shap.maskers.Independent(bg, max_samples=len(bg))
        self._risk_explainer = shap.Explainer(self._risk_fn, masker, feature_names=FEATURES)

    @property
    def thresholds(self) -> dict[str, float]:
        t = self.metadata.get("thresholds", {})
        return {"high": t.get("high", DEFAULT_HIGH), "review": t.get("review", DEFAULT_REVIEW)}

    @property
    def version(self) -> str:
        return self.metadata["version"]

    def _risk_fn(self, X) -> np.ndarray:
        return self.risk_model.predict_proba(pd.DataFrame(X, columns=FEATURES))[:, 1]

    def predict(self, f: StudentFeatures) -> dict:
        X = pd.DataFrame([f.as_row()], columns=FEATURES)
        p = float(self._risk_fn(X)[0])
        next_score = float(np.clip(self.score_model.predict(X)[0], 0, 100))
        sv = self._risk_explainer(X).values[0]

        factors = sorted(
            (
                {
                    "feature": name,
                    "label": FEATURE_LABELS[name],
                    "value": round(float(X.iloc[0][name]), 2),
                    "impact": round(float(v), 4),  # + raises risk, - lowers risk
                    "text": _describe(name, float(X.iloc[0][name]), float(v)),
                }
                for name, v in zip(FEATURES, sv)
            ),
            key=lambda d: abs(d["impact"]),
            reverse=True,
        )
        level = risk_level(p, **self.thresholds)
        return {
            "risk_probability": round(p, 4),
            "risk_level": level,
            "predicted_next_score": round(next_score, 1),
            "factors": factors,
            "suggested_action": _suggest(level, factors),
            "model_version": self.version,
        }


def _fmt(name: str, value: float) -> str:
    if name == "previous_gpa":
        return f"{value:.2f}"
    if name == "consecutive_absences":
        return f"{int(value)} sessions"
    if name == "assessment_trend":
        return f"{value:+.1f} points per assessment"
    return f"{value:.0f}%"


def _describe(name: str, value: float, impact: float) -> str:
    direction = "raised" if impact > 0 else "lowered"
    return f"{FEATURE_LABELS[name]} ({_fmt(name, value)}) {direction} the predicted risk by {abs(impact) * 100:.1f} points."


_ACTIONS = {
    "attendance_rate": "Check in with the student about attendance and any barriers to attending.",
    "consecutive_absences": "Contact the student about recent absences; consider a welfare check.",
    "assessment_avg": "Offer academic support such as tutoring or a review session.",
    "assessment_trend": "Review recent assessments with the student to find where they're struggling.",
    "assignment_submission_rate": "Discuss missed assignments and agree a catch-up plan.",
    "previous_gpa": "Consider study-skills support and closer progress monitoring.",
}


def _suggest(level: str, factors: list[dict]) -> str:
    if level == "low":
        return "No action needed. Continue routine monitoring."
    top = next((f for f in factors if f["impact"] > 0), None)
    base = _ACTIONS.get(top["feature"], "Review the student's progress.") if top else "Review the student's progress."
    prefix = "Arrange a support meeting soon. " if level == "high" else ""
    return prefix + base


@lru_cache
def get_ml_service() -> MLService:
    return MLService()
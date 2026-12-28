"""Train and compare models, calibrate, choose risk thresholds, save for the API.

  A. Dropout-risk classifier  -> Logistic Regression (baseline) vs
                                 Decision Tree vs Random Forest vs Gradient Boosting
  B. Next-score regressor     -> Linear Regression (baseline) vs
                                 Random Forest vs Gradient Boosting

Then, for the selected classifier:
  * Calibration: wrap it in CalibratedClassifierCV so "70%" means ~7 in 10.
  * Thresholds, chosen on out-of-fold predictions from the TRAINING split:
      review  -> lowest bar that still catches TARGET_RECALL of students who drop out  ("Watch" starts here)
      high    -> bar where at least TARGET_PRECISION of flagged students really drop out ("Needs attention")
  * The held-out test split is touched once, for the final reported numbers.

Usage:  python -m ml.train
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.ensemble import (GradientBoostingClassifier, GradientBoostingRegressor,
                              RandomForestClassifier, RandomForestRegressor)
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (brier_score_loss, confusion_matrix, f1_score, mean_absolute_error, precision_recall_curve,
                             precision_score, r2_score, recall_score, roc_auc_score)
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_predict, cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from ml.features import FEATURES

HERE = Path(__file__).parent
DATA = HERE / "data" / "synthetic_students.csv"
ART = HERE / "artifacts"

TARGET_RECALL = 0.80      # "Watch" catches at least 80% of students who go on to drop out
TARGET_PRECISION = 0.75   # "Needs attention": at least 3 in 4 flagged students really are at risk
DEFAULT_THRESHOLD = 0.5   # kept only to show what tuning changed


def classifiers(seed: int):
    return {
        "logistic_regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
        "decision_tree": DecisionTreeClassifier(max_depth=5, min_samples_leaf=20, random_state=seed),
        "random_forest": RandomForestClassifier(n_estimators=300, max_depth=8, min_samples_leaf=5, random_state=seed, n_jobs=-1),
        "gradient_boosting": GradientBoostingClassifier(random_state=seed),
    }


def regressors(seed: int):
    return {
        "linear_regression": make_pipeline(StandardScaler(), LinearRegression()),
        "random_forest": RandomForestRegressor(n_estimators=300, max_depth=10, min_samples_leaf=5, random_state=seed, n_jobs=-1),
        "gradient_boosting": GradientBoostingRegressor(random_state=seed),
    }


def metrics_at(y, proba, threshold: float) -> dict:
    pred = (proba >= threshold).astype(int)
    return {
        "threshold": round(float(threshold), 4),
        "precision": round(precision_score(y, pred, zero_division=0), 4),
        "recall": round(recall_score(y, pred), 4),
        "f1": round(f1_score(y, pred), 4),
        "flagged_share": round(float(pred.mean()), 4),
        "confusion_matrix": confusion_matrix(y, pred).tolist(),
    }


def choose_thresholds(y, proba) -> tuple[float, float]:
    """Pick both bars from out-of-fold probabilities (never from the test set)."""
    precision, recall, thr = precision_recall_curve(y, proba)
    precision, recall = precision[:-1], recall[:-1]  # align with thr
    ok_recall = np.where(recall >= TARGET_RECALL)[0]
    review = float(thr[ok_recall[-1]]) if len(ok_recall) else float(thr[0])  # highest bar that still meets recall
    ok_prec = np.where((precision >= TARGET_PRECISION) & (thr > review))[0]
    high = float(thr[ok_prec[0]]) if len(ok_prec) else max(review + 0.15, 0.6)
    return round(review, 4), round(high, 4)


def main(seed: int = 42) -> dict:
    df = pd.read_csv(DATA)
    X = df[FEATURES]
    y_cls, y_reg = df["dropout"], df["next_score"]
    X_tr, X_te, yc_tr, yc_te, yr_tr, yr_te = train_test_split(
        X, y_cls, y_reg, test_size=0.2, stratify=y_cls, random_state=seed)

    # ---------- A. classification: select ----------
    print("\nA. Dropout risk: 5-fold CV ROC-AUC on training split")
    skf = StratifiedKFold(5, shuffle=True, random_state=seed)
    cls_cv = {}
    for name, model in classifiers(seed).items():
        s = cross_val_score(model, X_tr, yc_tr, cv=skf, scoring="roc_auc")
        cls_cv[name] = {"roc_auc_mean": round(s.mean(), 4), "roc_auc_std": round(s.std(), 4)}
        print(f"  {name:22s} {s.mean():.3f} ± {s.std():.3f}")
    best_cls = max(cls_cv, key=lambda k: cls_cv[k]["roc_auc_mean"])
    base = classifiers(seed)[best_cls]

    # ---------- calibrate ----------
    raw = clone(base).fit(X_tr, yc_tr)
    clf = CalibratedClassifierCV(clone(base), method="sigmoid", cv=5).fit(X_tr, yc_tr)
    p_raw, p_cal = raw.predict_proba(X_te)[:, 1], clf.predict_proba(X_te)[:, 1]
    calib = {"method": "sigmoid (Platt scaling), 5-fold",
             "brier_before": round(brier_score_loss(yc_te, p_raw), 4),
             "brier_after": round(brier_score_loss(yc_te, p_cal), 4)}
    for key, p in (("curve_before", p_raw), ("curve_after", p_cal)):
        frac, mean = calibration_curve(yc_te, p, n_bins=10, strategy="quantile")
        calib[key] = [{"predicted": round(float(m), 3), "observed": round(float(f), 3)} for m, f in zip(mean, frac)]
    print(f"  calibration: Brier {calib['brier_before']} -> {calib['brier_after']} (lower is better)")

    # ---------- thresholds from out-of-fold training predictions ----------
    oof = cross_val_predict(CalibratedClassifierCV(clone(base), method="sigmoid", cv=5), X_tr, yc_tr, cv=skf,
                            method="predict_proba")[:, 1]
    review, high = choose_thresholds(yc_tr, oof)
    print(f"  thresholds: watch from {review:.3f}, needs attention from {high:.3f}")

    # ---------- test-set report ----------
    cls_test = {"roc_auc": round(roc_auc_score(yc_te, p_cal), 4), **metrics_at(yc_te, p_cal, review)}
    at_high = metrics_at(yc_te, p_cal, high)
    at_default = metrics_at(yc_te, p_cal, DEFAULT_THRESHOLD)
    sweep = [{"threshold": t, **{k: v for k, v in metrics_at(yc_te, p_cal, t).items() if k in ("precision", "recall", "flagged_share")}}
             for t in np.round(np.arange(0.05, 0.96, 0.05), 2).tolist()]
    print(f"  -> {best_cls} (calibrated); at watch bar: recall {cls_test['recall']:.2f}, precision {cls_test['precision']:.2f}"
          f" | at 0.5: recall {at_default['recall']:.2f}")

    # ---------- B. regression ----------
    print("\nB. Next-score forecast: 5-fold CV MAE on training split")
    kf = KFold(5, shuffle=True, random_state=seed)
    reg_cv = {}
    for name, model in regressors(seed).items():
        s = -cross_val_score(model, X_tr, yr_tr, cv=kf, scoring="neg_mean_absolute_error")
        reg_cv[name] = {"mae_mean": round(s.mean(), 3), "mae_std": round(s.std(), 3)}
        print(f"  {name:22s} MAE {s.mean():.2f} ± {s.std():.2f}")
    best_reg = min(reg_cv, key=lambda k: reg_cv[k]["mae_mean"])
    reg = regressors(seed)[best_reg].fit(X_tr, yr_tr)
    yhat = reg.predict(X_te)
    reg_test = {"mae": round(mean_absolute_error(yr_te, yhat), 3), "r2": round(r2_score(yr_te, yhat), 4)}
    print(f"  -> selected {best_reg}; test {reg_test}")

    # ---------- save ----------
    version = datetime.now(timezone.utc).strftime("v%Y%m%d-%H%M%S")
    ART.mkdir(exist_ok=True)
    joblib.dump(clf, ART / "risk_model.joblib")
    joblib.dump(reg, ART / "score_model.joblib")
    X_tr.sample(100, random_state=seed).to_csv(ART / "shap_background.csv", index=False)
    meta = {
        "version": version,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_source": "synthetic (ml/generate_synthetic_data.py) — not real student data",
        "n_train": len(X_tr), "n_test": len(X_te),
        "features": FEATURES,
        "thresholds": {"review": review, "high": high, "target_recall": TARGET_RECALL, "target_precision": TARGET_PRECISION},
        "classification": {"selected": best_cls, "calibrated": True, "cv": cls_cv, "test": cls_test,
                           "test_at_high": at_high, "test_at_default": at_default, "sweep": sweep, "calibration": calib},
        "regression": {"selected": best_reg, "cv": reg_cv, "test": reg_test},
    }
    (ART / "metadata.json").write_text(json.dumps(meta, indent=2))
    print(f"\nSaved models ({version}) to {ART}")
    return meta


if __name__ == "__main__":
    main()
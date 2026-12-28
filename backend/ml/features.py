"""Feature definitions shared by training and by the live API.

Keeping this in one place guarantees the model sees exactly the same
features at training time and at prediction time.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict

import numpy as np

FEATURES: list[str] = [
    "attendance_rate",             # 0-100 (% of sessions attended)
    "assessment_avg",              # 0-100 (mean assessment score)
    "assignment_submission_rate",  # 0-100 (% of assignments submitted)
    "previous_gpa",                # 0.0-4.0
    "consecutive_absences",        # longest run of missed sessions
    "assessment_trend",            # slope of scores per assessment (+ improving, - declining)
]

FEATURE_LABELS: dict[str, str] = {
    "attendance_rate": "Attendance",
    "assessment_avg": "Assessment average",
    "assignment_submission_rate": "Assignment submission rate",
    "previous_gpa": "Previous semester GPA",
    "consecutive_absences": "Consecutive absences",
    "assessment_trend": "Recent performance trend",
}


@dataclass
class StudentFeatures:
    attendance_rate: float
    assessment_avg: float
    assignment_submission_rate: float
    previous_gpa: float
    consecutive_absences: float
    assessment_trend: float

    def as_row(self) -> list[float]:
        return [getattr(self, f) for f in FEATURES]

    def as_dict(self) -> dict[str, float]:
        return asdict(self)


def score_trend(scores: list[float]) -> float:
    """Least-squares slope of scores in order. 0 when fewer than 2 scores."""
    if len(scores) < 2:
        return 0.0
    x = np.arange(len(scores), dtype=float)
    slope = np.polyfit(x, np.asarray(scores, dtype=float), 1)[0]
    return float(round(slope, 3))


def longest_absence_run(present_flags: list[bool]) -> int:
    run = best = 0
    for present in present_flags:
        run = 0 if present else run + 1
        best = max(best, run)
    return best


def build_features(
    attendance: list[bool],
    scores: list[float],
    submissions: list[bool],
    previous_gpa: float | None,
) -> StudentFeatures:
    """Turn raw records (already sorted by date) into model features.

    Missing data falls back to neutral values; the API reports how much
    data a prediction was based on so teachers can judge reliability.
    """
    return StudentFeatures(
        attendance_rate=round(100 * sum(attendance) / len(attendance), 1) if attendance else 75.0,
        assessment_avg=round(float(np.mean(scores)), 1) if scores else 60.0,
        assignment_submission_rate=round(100 * sum(submissions) / len(submissions), 1) if submissions else 75.0,
        previous_gpa=previous_gpa if previous_gpa is not None else 2.8,
        consecutive_absences=float(longest_absence_run(attendance)),
        assessment_trend=score_trend(scores),
    )

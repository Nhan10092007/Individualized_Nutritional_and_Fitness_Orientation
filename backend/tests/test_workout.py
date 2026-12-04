import json
from pathlib import Path
from unittest.mock import MagicMock

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.algorithms.workout_generator import (
    generate_weekly_workout_schedule,
    is_exercise_safe,
)
from app.database import get_db
from app.dependencies import get_current_user
from app.models.exercise import Exercise
from app.models.user import User
from app.models.workout import WorkoutPlan
from app.routers import workout as workout_router


def _load_curated_exercises():
    data_path = Path(__file__).resolve().parent.parent / "data" / "exercises_65.json"
    raw = json.loads(data_path.read_text(encoding="utf-8"))
    pool = []
    orm_rows = []
    for idx, item in enumerate(raw, start=1):
        pool.append({
            "id": str(idx),
            "name": item.get("name_vi") or item.get("name_en"),
            "target_muscle": item.get("target_muscle"),
            "intensity_level": item.get("intensity_level") or "Moderate",
            "secondary_muscles": item.get("secondary_muscle") or [],
            "banned_for": item.get("banned_for") or [],
            "clinical_reason": item.get("clinical_reasons") or "",
        })
        orm_rows.append(
            Exercise(
                id=idx,
                name_vi=item.get("name_vi"),
                name_en=item.get("name_en"),
                target_muscle=item.get("target_muscle"),
                intensity_level=item.get("intensity_level") or "Moderate",
                secondary_muscle=item.get("secondary_muscle") or [],
                banned_for=item.get("banned_for") or [],
                clinical_reasons=item.get("clinical_reasons") or "",
            )
        )
    return pool, orm_rows


def _make_test_client(user: User, db_session):
    app = FastAPI()
    app.include_router(workout_router.router)
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db_session
    return TestClient(app, raise_server_exceptions=True)


def test_is_exercise_safe_case_and_whitespace_insensitive():
    ex = {"banned_for": ["knee_osteoarthritis", "Hypertension"]}
    assert is_exercise_safe(ex, [" Knee_Osteoarthritis "]) is False
    assert is_exercise_safe(ex, ["  HYPERTENSION"]) is False
    assert is_exercise_safe(ex, ["back_pain", ""]) is True


def test_rejects_duplicate_days_and_too_short_duration():
    pool, _ = _load_curated_exercises()

    dup_res = generate_weekly_workout_schedule(
        available_days=["Mon", "Mon", "Wed"],
        session_duration_mins=45,
        safe_pool=pool,
    )
    assert "error" in dup_res

    short_res = generate_weekly_workout_schedule(
        available_days=["Mon", "Wed", "Fri"],
        session_duration_mins=10,
        safe_pool=pool,
    )
    assert "error" in short_res

    user = User(
        id=1,
        email="u@test.local",
        hashed_password="x",
        full_name="Test",
        available_days=["Mon", "Mon", "Wed"],
        session_duration_mins=45,
    )
    client = _make_test_client(user, MagicMock())
    r = client.post("/api/workout/generate")
    assert r.status_code == 400


def test_short_muscle_gain_rotates_muscles_and_excludes_trailing_transition():
    pool, _ = _load_curated_exercises()
    res = generate_weekly_workout_schedule(
        available_days=["Mon", "Wed", "Fri"],
        session_duration_mins=30,
        safe_pool=pool,
        fitness_level="beginner",
        fitness_goal="muscle_gain",
    )
    assert "weekly_schedule" in res
    schedule = res["weekly_schedule"]
    assert len(schedule) == 3

    # Each 30-min muscle_gain session (414s work + 60s transition between exercises):
    # 4 exercises take 4*414 + 3*60 = 1836s > 1800s, wait: let's assert <= 30.0 mins AND >= 3 exercises,
    # and check actual_duration_mins excludes trailing transition!
    all_muscles_covered = set()
    for session in schedule:
        assert session["actual_duration_mins"] <= 30.0
        exercises = session["exercises"]
        assert len(exercises) >= 3
        expected_secs = sum(ex["estimated_time_seconds"] for ex in exercises) + max(0, len(exercises) - 1) * 60
        assert session["actual_duration_mins"] == round(expected_secs / 60.0, 1)
        for ex in exercises:
            all_muscles_covered.add(ex["target_muscle"])

    # Rotating muscle order across sessions ensures all 6 Full Body muscles are covered
    assert {"Chest", "Back", "Quadriceps", "Hamstrings", "Shoulders", "Abs"}.issubset(all_muscles_covered)


def test_plank_uses_duration_minutes_and_60s_per_set():
    pool, _ = _load_curated_exercises()
    res = generate_weekly_workout_schedule(
        available_days=["Mon", "Wed", "Fri"],
        session_duration_mins=60,
        safe_pool=pool,
        fitness_level="beginner",
        fitness_goal="fat_loss",
    )
    plank_entries = [
        ex
        for s in res["weekly_schedule"]
        for ex in s["exercises"]
        if "plank" in ex["name"].lower()
    ]
    assert plank_entries, "Expected Plank exercise in 60-min fat_loss Full Body plan"
    plank = plank_entries[0]
    assert plank.get("duration_minutes") == 1
    # 3 sets * 60s + 2 * 90s rest = 360s
    assert plank["estimated_time_seconds"] == 360


def test_swap_rejects_same_exercise_and_get_plan_updates_dynamic_warnings():
    _, orm_rows = _load_curated_exercises()
    vigorous_chest = next(ex for ex in orm_rows if ex.target_muscle == "Chest" and ex.intensity_level == "Vigorous")
    banned_quad = next(ex for ex in orm_rows if "knee_osteoarthritis" in (ex.banned_for or []))

    saved_schedule = [
        {
            "day": "Mon",
            "session_name": "Full Body - Session 1",
            "target_muscles": ["Chest", "Quadriceps"],
            "actual_duration_mins": 15.0,
            "max_allowed_mins": 45,
            "total_sets": 6,
            "exercise_count": 2,
            "exercises": [
                {
                    "exercise_id": str(vigorous_chest.id),
                    "name": vigorous_chest.name_vi,
                    "target_muscle": "Chest",
                    "intensity_level": "Vigorous",
                    "sets": 3,
                    "reps": 12,
                    "is_swapped": True,
                    "intensity_warning": {
                        "type": "danger",
                        "label": "Stale beginner warning",
                        "message": "Old warning",
                    },
                },
                {
                    "exercise_id": str(banned_quad.id),
                    "name": banned_quad.name_vi,
                    "target_muscle": banned_quad.target_muscle,
                    "intensity_level": banned_quad.intensity_level,
                    "sets": 3,
                    "reps": 12,
                },
            ],
        }
    ]
    plan = WorkoutPlan(id=1, user_id=1, split_type="Full Body", schedule_json=saved_schedule)

    # User upgraded to advanced AND added knee_osteoarthritis
    user = User(
        id=1,
        email="u@test.local",
        hashed_password="x",
        full_name="Test",
        fitness_level="advanced",
        medical_conditions=["knee_osteoarthritis"],
    )

    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.first.side_effect = [plan, vigorous_chest]
    mock_db.query.return_value.filter.return_value.all.return_value = [vigorous_chest, banned_quad]

    client = _make_test_client(user, mock_db)
    get_res = client.get("/api/workout/plan")
    assert get_res.status_code == 200
    exs = get_res.json()["workout_plan"]["weekly_schedule"][0]["exercises"]

    # Vigorous swapped exercise no longer has beginner warning for advanced user
    assert exs[0]["intensity_warning"] is None
    assert exs[0]["medical_warning"] is None

    # Newly contraindicated exercise gets red medical warning
    assert exs[1]["medical_warning"] is not None
    assert exs[1]["medical_warning"]["type"] == "medical"

    # Swapping to the same exercise ID is rejected with 400
    mock_db.query.return_value.filter.return_value.first.side_effect = [plan, vigorous_chest]
    swap_same = client.patch(
        "/api/workout/plan/swap-exercise",
        json={"day": "Mon", "exercise_index": 0, "new_exercise_id": vigorous_chest.id},
    )
    assert swap_same.status_code == 400

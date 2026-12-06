"""Benchmark & Evaluation Script cho hệ thống Workout (A3 + A4 + Progression Advisor).

Chạy trên tập dữ liệu thực tế `backend/data/exercises_65.json` và xuất báo cáo
định lượng chuẩn hóa (ASCII/Unicode table) sẵn sàng để chụp đưa vào slide thuyết trình.

Cách chạy (từ thư mục gốc project):
    $env:PYTHONPATH = "backend"
    .\\backend\\.venv\\Scripts\\python.exe backend\\scripts\\evaluate_workout_system.py
"""

from __future__ import annotations

import json
import statistics
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Tuple

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.algorithms.progression_advisor import evaluate_exercise_rep_notice  # noqa: E402
from app.algorithms.workout_generator import (  # noqa: E402
    GOAL_TIMING_CONFIG,
    determine_split_type,
    filter_and_substitute_workout,
    generate_weekly_workout_schedule,
    is_exercise_safe,
)


SUPPORTED_MEDICAL_CONDITIONS = ["hypertension", "knee_osteoarthritis"]


def _load_exercise_pool() -> Tuple[List[Dict[str, Any]], List[str]]:
    data_path = BACKEND_DIR / "data" / "exercises_65.json"
    raw_items = json.loads(data_path.read_text(encoding="utf-8"))

    pool: List[Dict[str, Any]] = []
    for ex in raw_items:
        if not ex.get("target_muscle"):
            continue
        banned_for = ex.get("banned_for") or []
        pool.append(
            {
                "id": str(ex["id"]),
                "name": ex.get("name_vi") or ex.get("name_en") or f"Exercise #{ex['id']}",
                "name_en": ex.get("name_en") or "",
                "target_muscle": ex["target_muscle"],
                "intensity_level": ex.get("intensity_level") or "Moderate",
                "secondary_muscles": ex.get("secondary_muscle") or [],
                "banned_for": banned_for,
                "clinical_reason": ex.get("clinical_reasons") or "",
            }
        )
    return pool, list(SUPPORTED_MEDICAL_CONDITIONS)


def _build_medical_profiles(all_conditions: List[str]) -> List[Tuple[str, List[str]]]:
    profiles: List[Tuple[str, List[str]]] = [("Khong benh ly", [])]
    for cond in all_conditions:
        profiles.append((cond, [cond]))
    if len(all_conditions) >= 2:
        pair = all_conditions[:2]
        profiles.append(("+".join(pair), pair))
    return profiles


def run_benchmark() -> Dict[str, Any]:
    pool, all_conditions = _load_exercise_pool()
    ex_by_id = {ex["id"]: ex for ex in pool}
    medical_profiles = _build_medical_profiles(all_conditions)

    days_options = [
        ["Mon", "Wed", "Fri"],                               # 3 ngay -> Full Body
        ["Mon", "Tue", "Thu", "Fri"],                        # 4 ngay -> Upper/Lower
        ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],          # 6 ngay -> Push/Pull/Legs
    ]
    durations = [30, 45, 60]
    goals = ["fat_loss", "muscle_gain", "general_fitness"]
    levels = ["beginner", "experienced", "advanced"]

    # 1. Suite A3 + A4: Ma tran kich ban nguoi dung
    total_profiles = 0
    gen_success = 0
    total_sessions = 0
    safe_sessions = 0
    duration_ok_sessions = 0
    volume_ok_sessions = 0
    nsca_ok_sessions = 0
    unique_ok_sessions = 0

    latencies_ms: List[float] = []
    time_utilizations: List[float] = []
    sets_per_session: List[int] = []
    ex_per_session: List[int] = []

    for days in days_options:
        expected_split = determine_split_type(len(days))
        for duration in durations:
            for goal in goals:
                expected_timing = GOAL_TIMING_CONFIG[goal]
                for level in levels:
                    for _label, conditions in medical_profiles:
                        total_profiles += 1
                        t0 = time.perf_counter()
                        safe_pool = [ex for ex in pool if is_exercise_safe(ex, conditions)]
                        plan = generate_weekly_workout_schedule(
                            available_days=days,
                            session_duration_mins=duration,
                            safe_pool=safe_pool,
                            fitness_level=level,
                            fitness_goal=goal,
                        )
                        elapsed_ms = (time.perf_counter() - t0) * 1000.0
                        latencies_ms.append(elapsed_ms)

                        if (
                            "error" not in plan
                            and plan.get("split_type") == expected_split
                            and plan.get("total_sessions") == len(days)
                            and len(plan.get("weekly_schedule") or []) == len(days)
                        ):
                            gen_success += 1
                        else:
                            continue

                        for sess in plan["weekly_schedule"]:
                            total_sessions += 1
                            exercises = sess.get("exercises") or []
                            ex_ids = [str(e.get("exercise_id")) for e in exercises]

                            # Safety check
                            if all(
                                is_exercise_safe(ex_by_id[eid], conditions)
                                for eid in ex_ids
                                if eid in ex_by_id
                            ):
                                safe_sessions += 1

                            # Duration cap check
                            actual_dur = float(sess.get("actual_duration_mins", 0.0))
                            max_dur = float(sess.get("max_allowed_mins", duration))
                            if actual_dur <= max_dur:
                                duration_ok_sessions += 1
                            if max_dur > 0:
                                time_utilizations.append((actual_dur / max_dur) * 100.0)

                            # Volume cap check (<= 20 sets)
                            total_sets = int(sess.get("total_sets", 0))
                            if total_sets <= 20:
                                volume_ok_sessions += 1
                            sets_per_session.append(total_sets)
                            ex_per_session.append(len(exercises))

                            # NSCA goal parameters check
                            if all(
                                int(e.get("reps", 0)) == expected_timing["reps"]
                                and int(e.get("rest_seconds", 0)) == int(expected_timing["rest_sec"])
                                for e in exercises
                            ):
                                nsca_ok_sessions += 1

                            # No duplicate exercises inside a session
                            if len(ex_ids) == len(set(ex_ids)):
                                unique_ok_sessions += 1

    # 2. Suite A3 Substitution (filter_and_substitute_workout)
    sub_total = 0
    sub_passed = 0
    sub_similarity_scores: List[float] = []
    for _label, conditions in medical_profiles:
        if not conditions:
            continue
        # Chon 6 bai bat ky co chua ca bai bi cam (neu co)
        banned_samples = [ex for ex in pool if not is_exercise_safe(ex, conditions)][:3]
        safe_samples = [ex for ex in pool if is_exercise_safe(ex, conditions)][:3]
        sample_routine = banned_samples + safe_samples
        if not sample_routine:
            continue
        sub_total += 1
        result = filter_and_substitute_workout(sample_routine, pool, conditions)
        final_routine = result.get("final_routine") or []
        final_ids = [ex["id"] for ex in final_routine]
        all_safe = all(is_exercise_safe(ex, conditions) for ex in final_routine)
        no_dups = len(final_ids) == len(set(final_ids))
        if all_safe and no_dups:
            sub_passed += 1
        for log in result.get("audit_log") or []:
            score = log.get("similarity_score")
            if isinstance(score, (int, float)):
                sub_similarity_scores.append(float(score))

    # 3. Suite Progression Advisor (evaluate_exercise_rep_notice)
    advisor_cases = [
        (
            "Increase weight (weighted)",
            evaluate_exercise_rep_notice(
                [{"weight_kg": 40, "reps": 12}, {"weight_kg": 40, "reps": 12}, {"weight_kg": 40, "reps": 13}],
                rep_min=8, rep_max=12, equipment="barbell", required_sets=3,
            ),
            "increase_weight",
        ),
        (
            "Increase difficulty (bodyweight)",
            evaluate_exercise_rep_notice(
                [{"weight_kg": 0, "reps": 15}, {"weight_kg": 0, "reps": 15}, {"weight_kg": 0, "reps": 16}],
                rep_min=10, rep_max=15, equipment="body only", required_sets=3,
            ),
            "increase_weight",
        ),
        (
            "Decrease weight (at/below rep_min)",
            evaluate_exercise_rep_notice(
                [{"weight_kg": 50, "reps": 6}, {"weight_kg": 50, "reps": 8}, {"weight_kg": 50, "reps": 7}],
                rep_min=8, rep_max=12, equipment="dumbbell", required_sets=3,
            ),
            "decrease_weight",
        ),
        (
            "Encourage (in-between reps)",
            evaluate_exercise_rep_notice(
                [{"weight_kg": 40, "reps": 10}, {"weight_kg": 40, "reps": 10}, {"weight_kg": 40, "reps": 11}],
                rep_min=8, rep_max=12, equipment="barbell", required_sets=3,
            ),
            "encourage",
        ),
        (
            "Encourage (<3 sets or 0-rep set)",
            evaluate_exercise_rep_notice(
                [{"weight_kg": 40, "reps": 10}, {"weight_kg": 40, "reps": 10}, {"weight_kg": 0, "reps": 0}],
                rep_min=8, rep_max=12, equipment="barbell", required_sets=3,
            ),
            "encourage",
        ),
        (
            "None (unlogged empty sets)",
            evaluate_exercise_rep_notice([], rep_min=8, rep_max=12, equipment="barbell", required_sets=3),
            None,
        ),
    ]
    advisor_passed = 0
    for _name, actual, expected_status in advisor_cases:
        actual_status = None if actual is None else actual.get("status")
        if actual_status == expected_status:
            advisor_passed += 1

    # 4. Suite Guardrails (Input validation)
    guardrail_checks = [
        "error" in generate_weekly_workout_schedule(["Mon", "Wed"], 45, pool),
        "error" in generate_weekly_workout_schedule(["Mon", "Tue", "Wed", "Thu", "Fri"], 45, pool),
        "error" in generate_weekly_workout_schedule(["Mon", "Wed", "Fri"], 10, pool),
    ]
    guardrail_passed = sum(1 for ok in guardrail_checks if ok)

    # 5. Case study minh hoa (uu tien hypertension hoac knee_osteoarthritis de minh hoa ro bo loc A3)
    if "hypertension" in all_conditions:
        demo_cond = ["hypertension"]
    elif "knee_osteoarthritis" in all_conditions:
        demo_cond = ["knee_osteoarthritis"]
    else:
        demo_cond = [all_conditions[0]] if all_conditions else []
    demo_safe_pool = [ex for ex in pool if is_exercise_safe(ex, demo_cond)]
    demo_banned = [ex for ex in pool if not is_exercise_safe(ex, demo_cond)]
    demo_plan = generate_weekly_workout_schedule(
        available_days=["Mon", "Tue", "Thu", "Fri"],
        session_duration_mins=45,
        safe_pool=demo_safe_pool,
        fitness_level="beginner",
        fitness_goal="fat_loss",
    )

    return {
        "catalog_size": len(pool),
        "conditions_tested": all_conditions,
        "total_profiles": total_profiles,
        "total_sessions": total_sessions,
        "metrics": [
            ("Schedule Generation Success", gen_success, total_profiles),
            ("Medical Safety Compliance (0% Violation)", safe_sessions, total_sessions),
            ("A3 Substitution Safety & Uniqueness", sub_passed, sub_total),
            ("Session Duration Cap (<= Target Mins)", duration_ok_sessions, total_sessions),
            ("NSCA Volume Cap (<= 20 Sets/Session)", volume_ok_sessions, total_sessions),
            ("NSCA Goal Parameters (Reps & Rest)", nsca_ok_sessions, total_sessions),
            ("Intra-Session Exercise Uniqueness", unique_ok_sessions, total_sessions),
            ("Progression Advisor Logic Accuracy", advisor_passed, len(advisor_cases)),
            ("Input Validation Guardrails", guardrail_passed, len(guardrail_checks)),
        ],
        "avg_latency_ms": round(statistics.mean(latencies_ms), 3) if latencies_ms else 0.0,
        "p95_latency_ms": round(sorted(latencies_ms)[int(0.95 * (len(latencies_ms) - 1))], 3) if latencies_ms else 0.0,
        "avg_time_util_pct": round(statistics.mean(time_utilizations), 1) if time_utilizations else 0.0,
        "avg_sets": round(statistics.mean(sets_per_session), 1) if sets_per_session else 0.0,
        "avg_exercises": round(statistics.mean(ex_per_session), 1) if ex_per_session else 0.0,
        "avg_sub_similarity": round(statistics.mean(sub_similarity_scores), 1) if sub_similarity_scores else 0.0,
        "demo": {
            "conditions": demo_cond,
            "banned_count": len(demo_banned),
            "safe_count": len(demo_safe_pool),
            "sample_banned": [ex.get("name_en") or ex["name"] for ex in demo_banned[:3]],
            "plan": demo_plan,
        },
    }


def print_report(report: Dict[str, Any]) -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    line = "=" * 78
    subline = "-" * 78
    print(line)
    print("  WORKOUT SYSTEM EVALUATION REPORT (A3 Safety + A4 Scheduler + Progression)")
    print(line)
    print(f"  Exercise Catalog       : {report['catalog_size']} curated exercises (exercises_65.json)")
    print(f"  Medical Conditions     : {len(report['conditions_tested'])} tags ({', '.join(report['conditions_tested'])})")
    print(f"  Test Matrix            : {report['total_profiles']} user profiles | {report['total_sessions']} generated sessions")
    print(subline)
    print(f"  {'Evaluation Metric':<44} {'Passed':>12} {'Rate':>9}  {'Status'}")
    print(subline)

    all_100 = True
    for name, passed, total in report["metrics"]:
        rate = (passed / total * 100.0) if total > 0 else 100.0
        status = "PASS" if passed == total else "FAIL"
        if passed != total:
            all_100 = False
        print(f"  {name:<44} {f'{passed}/{total}':>12} {f'{rate:6.2f}%':>9}  [{status}]")

    print(subline)
    print("  PERFORMANCE & QUALITY SUMMARY")
    print(f"  - Avg Generation Latency : {report['avg_latency_ms']} ms  (P95: {report['p95_latency_ms']} ms)")
    print(f"  - Avg Time Utilization   : {report['avg_time_util_pct']}% of target session duration")
    print(f"  - Avg Volume / Session   : {report['avg_exercises']} exercises | {report['avg_sets']} sets")
    if report["avg_sub_similarity"] > 0:
        print(f"  - Avg A3 Similarity Score: {report['avg_sub_similarity']}/100")
    print(subline)

    demo = report["demo"]
    print(f"  CASE STUDY: Beginner | Fat Loss | 45 mins | 4 days | Medical: {demo['conditions']}")
    print(f"  - A3 Filtered: {demo['banned_count']} banned exercises removed -> {demo['safe_count']}/{report['catalog_size']} safe pool")
    if demo["sample_banned"]:
        print(f"  - Sample Blocked: {', '.join(demo['sample_banned'])}")
    for sess in demo["plan"].get("weekly_schedule", []):
        print(
            f"    * {sess['day']:<3} | {sess['session_name']:<23} | "
            f"{sess['exercise_count']} ex | {sess['total_sets']:>2} sets | "
            f"{sess['actual_duration_mins']:>4.1f}/{sess['max_allowed_mins']} mins"
        )

    print(line)
    print(f"  OVERALL VERDICT: {'100% ALL CHECKS PASSED' if all_100 else 'SOME CHECKS FAILED'}")
    print(line)


if __name__ == "__main__":
    print_report(run_benchmark())

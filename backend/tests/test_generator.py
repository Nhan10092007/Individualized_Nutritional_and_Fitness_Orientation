import json
import random
import statistics
import sys
import time
from pathlib import Path

BACKEND_PATH = Path(__file__).resolve().parent.parent
if str(BACKEND_PATH) not in sys.path:
    sys.path.insert(0, str(BACKEND_PATH))

from app.algorithms.nutrition_calculator import compute_macro_percentages, generate_optimal_meal_plan
from app.algorithms.workout_generator import (
    filter_and_substitute_workout,
    generate_weekly_workout_schedule,
    is_exercise_safe,
)
from app.schemas.nutrition import MealPlanRequest
from tests.eval_a6_swap_metrics import EVAL_PROFILES, _load_food_db


def load_exercises():
    raw = json.loads((BACKEND_PATH / "data" / "exercises_65.json").read_text(encoding="utf-8"))
    for idx, ex in enumerate(raw):
        if "id" not in ex:
            ex["id"] = idx + 1
    return raw


def bench_workout():
    exercises = load_exercises()
    day_configs = [
        (["Mon", "Wed", "Fri"], "3d Full Body"),
        (["Mon", "Tue", "Thu", "Fri"], "4d Upper/Lower"),
        (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], "6d PPL"),
    ]
    durations = [30, 60, 90]
    med_configs = [
        ([], "Healthy"),
        (["knee_osteoarthritis"], "Knee OA"),
        (["hypertension"], "Hypertension"),
        (["knee_osteoarthritis", "hypertension"], "Knee OA + Hypertension"),
    ]
    goals = ["fat_loss", "muscle_gain", "general_fitness"]
    levels = ["beginner", "experienced"]

    total_plans = 0
    total_sessions = 0
    total_exercises_scheduled = 0
    med_leaks = 0
    time_cap_ok = 0
    set_cap_ok = 0
    no_dup_ok = 0
    latencies_ms = []

    # Baseline without A3 medical filter (on medical profiles only)
    baseline_med_plans = 0
    baseline_med_exercises = 0
    baseline_med_leaks = 0
    baseline_unsafe_plans = 0

    # Substitution check
    total_banned_found = 0
    total_substituted = 0
    sub_scores = []

    for idx_d, (days, _) in enumerate(day_configs):
        for idx_dur, dur in enumerate(durations):
            for idx_m, (meds, _) in enumerate(med_configs):
                goal = goals[(idx_d + idx_dur + idx_m) % len(goals)]
                level = levels[(idx_d + idx_m) % len(levels)]
                total_plans += 1

                t0 = time.perf_counter()
                safe_pool = [ex for ex in exercises if is_exercise_safe(ex, meds)]
                sched = generate_weekly_workout_schedule(
                    available_days=days,
                    session_duration_mins=dur,
                    safe_pool=safe_pool,
                    fitness_level=level,
                    fitness_goal=goal,
                )
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)

                ex_by_id = {ex["id"]: ex for ex in exercises}
                for sess in sched["weekly_schedule"]:
                    total_sessions += 1
                    sess_exs = sess["exercises"]
                    total_exercises_scheduled += len(sess_exs)
                    if sess["actual_duration_mins"] <= dur + 0.05:
                        time_cap_ok += 1
                    if sess["total_sets"] <= 20:
                        set_cap_ok += 1
                    ids = [e["exercise_id"] for e in sess_exs]
                    if len(ids) == len(set(ids)):
                        no_dup_ok += 1
                    for e in sess_exs:
                        orig = ex_by_id.get(e["exercise_id"], {})
                        if not is_exercise_safe(orig, meds):
                            med_leaks += 1

                # Baseline: unfiltered schedule on medical profiles
                if meds:
                    baseline_med_plans += 1
                    b_sched = generate_weekly_workout_schedule(
                        available_days=days,
                        session_duration_mins=dur,
                        safe_pool=exercises,
                        fitness_level=level,
                        fitness_goal=goal,
                    )
                    plan_had_leak = False
                    for sess in b_sched["weekly_schedule"]:
                        routine_objs = [ex_by_id[e["exercise_id"]] for e in sess["exercises"]]
                        for orig in routine_objs:
                            baseline_med_exercises += 1
                            if not is_exercise_safe(orig, meds):
                                baseline_med_leaks += 1
                                plan_had_leak = True
                        sub_res = filter_and_substitute_workout(routine_objs, exercises, meds)
                        for log in sub_res["audit_log"]:
                            total_banned_found += 1
                            if log["substitute_exercise_name"]:
                                total_substituted += 1
                                sub_scores.append(log["similarity_score"])
                    if plan_had_leak:
                        baseline_unsafe_plans += 1

    return {
        "total_plans_tested": total_plans,
        "total_sessions_tested": total_sessions,
        "total_exercises_scheduled": total_exercises_scheduled,
        "a3_a4_medical_safety_pct": round((1 - med_leaks / max(total_exercises_scheduled, 1)) * 100.0, 2),
        "a3_a4_medical_leaks": med_leaks,
        "time_cap_compliance_pct": round(time_cap_ok / max(total_sessions, 1) * 100.0, 2),
        "set_cap_compliance_pct": round(set_cap_ok / max(total_sessions, 1) * 100.0, 2),
        "zero_duplicate_sessions_pct": round(no_dup_ok / max(total_sessions, 1) * 100.0, 2),
        "avg_latency_ms": round(statistics.mean(latencies_ms), 3),
        "p95_latency_ms": round(sorted(latencies_ms)[int(0.95 * len(latencies_ms))], 3),
        "baseline_unfiltered_medical_plans": baseline_med_plans,
        "baseline_unsafe_plans_count": baseline_unsafe_plans,
        "baseline_unsafe_plans_pct": round(baseline_unsafe_plans / max(baseline_med_plans, 1) * 100.0, 2),
        "baseline_leaked_exercises": baseline_med_leaks,
        "baseline_total_med_exercises": baseline_med_exercises,
        "baseline_safe_exercise_pct": round((1 - baseline_med_leaks / max(baseline_med_exercises, 1)) * 100.0, 2),
        "substitution_recovery_pct": round(total_substituted / max(total_banned_found, 1) * 100.0, 2),
        "substitution_avg_similarity": round(statistics.mean(sub_scores), 1) if sub_scores else 0.0,
    }


def bench_meal_plan():
    random.seed(42)
    food_db = _load_food_db()

    total_days = 0
    bmr_ok = 0
    nin_ok = 0
    budget_ok = 0
    cal_mapes = []
    latencies_ms = []
    per_profile = []

    for prof in EVAL_PROFILES:
        hard_floor = 1500.0 if prof["gender"] == "male" else 1200.0
        floor = max(float(prof["bmr"]), hard_floor)
        # Enforce onboarding minimum budget of 80k VND for realistic A5 test where applicable,
        # while also testing exact EVAL_PROFILES budgets (including 50k/60k/70k tight-budget stress cases)
        req = MealPlanRequest(
            target_calories=float(prof["cal"]),
            target_protein_g=float(prof["p"]),
            target_carbs_g=float(prof["c"]),
            target_fat_g=float(prof["f"]),
            max_budget_vnd=float(prof["budget"]),
            min_calories_floor=floor,
            fitness_goal=prof["goal"],
            medical_conditions=prof["med"],
        )
        t0 = time.perf_counter()
        plan = generate_optimal_meal_plan(request=req, food_db=food_db, days=7)
        lat_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms.append(lat_ms)

        p_days = 0
        p_bmr = 0
        p_nin = 0
        p_bud = 0
        p_mapes = []

        for day in plan.weekly_plan:
            total_days += 1
            p_days += 1
            day_items = [i for m in day.meals for i in m.items]
            _, _, _, _, is_nin = compute_macro_percentages(day_items)
            if day.daily_total_calories >= (floor - 0.5):
                bmr_ok += 1
                p_bmr += 1
            if is_nin:
                nin_ok += 1
                p_nin += 1
            if day.daily_total_cost <= float(prof["budget"]) + 1.0:
                budget_ok += 1
                p_bud += 1
            err = abs(day.daily_total_calories - float(prof["cal"])) / max(float(prof["cal"]), 1.0) * 100.0
            cal_mapes.append(err)
            p_mapes.append(err)

        per_profile.append({
            "profile": prof["label"],
            "budget_vnd": prof["budget"],
            "bmr_pass": f"{p_bmr}/{p_days}",
            "nin_pass": f"{p_nin}/{p_days}",
            "budget_pass": f"{p_bud}/{p_days}",
            "cal_mape_pct": round(statistics.mean(p_mapes), 2),
            "latency_ms": round(lat_ms, 2),
        })

    return {
        "profiles_tested": len(EVAL_PROFILES),
        "total_days_generated": total_days,
        "bmr_floor_compliance_pct": round(bmr_ok / max(total_days, 1) * 100.0, 2),
        "nin_who_compliance_pct": round(nin_ok / max(total_days, 1) * 100.0, 2),
        "budget_compliance_pct": round(budget_ok / max(total_days, 1) * 100.0, 2),
        "daily_cal_mape_pct": round(statistics.mean(cal_mapes), 2),
        "avg_latency_7d_ms": round(statistics.mean(latencies_ms), 2),
        "p95_latency_7d_ms": round(sorted(latencies_ms)[int(0.95 * len(latencies_ms))], 2),
        "per_profile": per_profile,
    }


if __name__ == "__main__":
    print("=== WORKOUT GENERATOR (A3+A4) BENCHMARK ===")
    print(json.dumps(bench_workout(), ensure_ascii=False, indent=2))
    print("\n=== 7-DAY MEAL PLAN GENERATOR (A5) BENCHMARK ===")
    print(json.dumps(bench_meal_plan(), ensure_ascii=False, indent=2))

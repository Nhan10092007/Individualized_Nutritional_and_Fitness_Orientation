"""
Bộ đánh giá đầu ra (Evaluate Output — Computational Thinking) cho Phân hệ A6:
Constrained Iso-Macro Food Substitution (Swap Thực phẩm Tương đương).

So sánh đối chứng (Ablation Study):
  - Baseline Naive 1:1 Same-Gram Swap (đổi thẳng cùng số gam với món cùng nhóm, không kiểm định BMR/NIN)
  - Phân hệ A6 (Iso-Macro Target + Bounded Portion Grid Search + Hard BMR/NIN/Medical Gate)

Chạy:
    cd backend && python3 -m tests.eval_a6_swap_metrics
"""

from __future__ import annotations

import json
import random
import statistics
import time
from typing import Any, Dict, List

from app.algorithms.food_swapper import detect_food_role, find_swap_candidates
from app.algorithms.nutrition_calculator import (
    _build_selected_item,
    categorize_foods_by_macro,
    compute_macro_percentages,
    generate_optimal_meal_plan,
)
from app.config import BACKEND_DIR
from app.schemas.nutrition import MealPlanRequest

EVAL_PROFILES = [
    {"label": "Nam 70kg Giảm mỡ 80k", "gender": "male", "bmr": 1650, "cal": 1800, "p": 130, "c": 210, "f": 50, "budget": 80000, "goal": "fat_loss", "med": []},
    {"label": "Nam 85kg Huyết áp cao 100k", "gender": "male", "bmr": 1820, "cal": 1950, "p": 140, "c": 230, "f": 52, "budget": 100000, "goal": "fat_loss", "med": ["hypertension"]},
    {"label": "Nam 60kg Tăng cơ 120k", "gender": "male", "bmr": 1580, "cal": 2450, "p": 150, "c": 310, "f": 68, "budget": 120000, "goal": "muscle_gain", "med": []},
    {"label": "Nữ 52kg Duy trì 70k", "gender": "female", "bmr": 1260, "cal": 1650, "p": 95, "c": 210, "f": 46, "budget": 70000, "goal": "maintain", "med": []},
    {"label": "Nữ 65kg Giảm mỡ 60k", "gender": "female", "bmr": 1380, "cal": 1450, "p": 100, "c": 175, "f": 40, "budget": 60000, "goal": "fat_loss", "med": []},
    {"label": "Nữ 58kg Huyết áp cao 90k", "gender": "female", "bmr": 1310, "cal": 1600, "p": 100, "c": 200, "f": 44, "budget": 90000, "goal": "maintain", "med": ["hypertension"]},
    {"label": "Nam 75kg Sinh viên 50k", "gender": "male", "bmr": 1700, "cal": 2000, "p": 120, "c": 260, "f": 55, "budget": 50000, "goal": "maintain", "med": []},
    {"label": "Nam 90kg Tăng cơ 150k", "gender": "male", "bmr": 1920, "cal": 2700, "p": 175, "c": 335, "f": 72, "budget": 150000, "goal": "muscle_gain", "med": []},
]


def _load_food_db() -> List[Dict[str, Any]]:
    raw = json.loads((BACKEND_DIR / "data" / "vietnam_foods_curated.json").read_text(encoding="utf-8"))
    return [
        {
            "id": idx + 1,
            "name": f["name_vi"],
            "calories": float(f["calories_100g"]),
            "protein_g": float(f["protein_100g"]),
            "carbs_g": float(f["carbs_100g"]),
            "fat_g": float(f["fat_100g"]),
            "cost_per_100g": float(f["estimated_price_vnd"]),
        }
        for idx, f in enumerate(raw)
    ]


def run_evaluation() -> Dict[str, Any]:
    random.seed(42)
    food_db = _load_food_db()
    categorized = categorize_foods_by_macro(food_db)
    food_by_id = {f["id"]: f for f in food_db}

    total_slots = 0
    a6_slots_with_ge2 = 0
    a6_slots_with_ge1 = 0
    a6_total_outputs = 0
    a6_csr_pass = 0
    a6_top1_within_budget = 0
    a6_cal_mape: List[float] = []
    a6_latencies_ms: List[float] = []
    a6_rejected = 0

    base_total_outputs = 0
    base_csr_pass = 0
    base_cal_mape: List[float] = []

    for prof in EVAL_PROFILES:
        hard_floor = 1500.0 if prof["gender"] == "male" else 1200.0
        floor = max(float(prof["bmr"]), hard_floor)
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
        plan = generate_optimal_meal_plan(request=req, food_db=food_db, days=2)

        for day in plan.weekly_plan:
            day_items = [i for m in day.meals for i in m.items]
            for meal in day.meals:
                for item in meal.items:
                    total_slots += 1
                    t0 = time.perf_counter()
                    out = find_swap_candidates(
                        food_db=food_db,
                        day_items=day_items,
                        meal_items=meal.items,
                        old_item=item,
                        meal_type=meal.meal_name,
                        min_calories_floor=floor,
                        daily_budget_vnd=float(prof["budget"]),
                        fitness_goal=prof["goal"],
                        medical_conditions=prof["med"],
                        limit=5,
                    )
                    a6_latencies_ms.append((time.perf_counter() - t0) * 1000.0)
                    a6_rejected += out["rejected_count"]

                    cands = out["candidates"]
                    if len(cands) >= 1:
                        a6_slots_with_ge1 += 1
                        top = cands[0]
                        if top["within_budget"]:
                            a6_top1_within_budget += 1
                        a6_cal_mape.append(
                            abs(top["projected_daily_calories"] - day.daily_total_calories)
                            / max(day.daily_total_calories, 1.0)
                            * 100.0
                        )
                    if len(cands) >= 2:
                        a6_slots_with_ge2 += 1

                    for c in cands:
                        a6_total_outputs += 1
                        if c["projected_daily_calories"] >= (floor - 0.5) and c["is_nin_compliant"]:
                            a6_csr_pass += 1

                    # --- Baseline Naive 1:1 Same-Gram Swap ---
                    role = detect_food_role(item.food_id, categorized, food_by_id.get(item.food_id))
                    pool = [
                        f for f in categorized.get(role, [])
                        if f["id"] != item.food_id and f["id"] not in {mi.food_id for mi in meal.items}
                    ][:5]
                    other_day = []
                    removed = False
                    for di in day_items:
                        if not removed and di.food_id == item.food_id and abs(di.grams - item.grams) < 1e-3:
                            removed = True
                            continue
                        other_day.append(di)

                    for bf in pool:
                        base_total_outputs += 1
                        new_it = _build_selected_item(bf, item.grams, step_g=1)
                        proj = other_day + [new_it]
                        proj_cal = sum(x.calories for x in proj)
                        _, _, _, _, is_nin = compute_macro_percentages(proj)
                        base_cal_mape.append(
                            abs(proj_cal - day.daily_total_calories) / max(day.daily_total_calories, 1.0) * 100.0
                        )
                        if proj_cal >= (floor - 0.5) and is_nin:
                            base_csr_pass += 1

    return {
        "profiles_tested": len(EVAL_PROFILES),
        "total_food_slots_tested": total_slots,
        "a6_iso_macro_swap": {
            "CSR_pct": round(a6_csr_pass / max(a6_total_outputs, 1) * 100.0, 2),
            "SAR_ge1_pct": round(a6_slots_with_ge1 / max(total_slots, 1) * 100.0, 2),
            "SAR_ge2_pct": round(a6_slots_with_ge2 / max(total_slots, 1) * 100.0, 2),
            "MAPE_daily_cal_pct": round(statistics.mean(a6_cal_mape), 2) if a6_cal_mape else 0.0,
            "BPR_top1_pct": round(a6_top1_within_budget / max(a6_slots_with_ge1, 1) * 100.0, 2),
            "avg_latency_ms": round(statistics.mean(a6_latencies_ms), 3) if a6_latencies_ms else 0.0,
            "p95_latency_ms": round(sorted(a6_latencies_ms)[int(0.95 * len(a6_latencies_ms))], 3) if a6_latencies_ms else 0.0,
            "total_valid_candidates": a6_total_outputs,
            "rejected_for_invariants": a6_rejected,
        },
        "baseline_naive_same_gram": {
            "CSR_pct": round(base_csr_pass / max(base_total_outputs, 1) * 100.0, 2),
            "MAPE_daily_cal_pct": round(statistics.mean(base_cal_mape), 2) if base_cal_mape else 0.0,
            "total_candidates": base_total_outputs,
        },
    }


if __name__ == "__main__":
    print("=" * 72)
    print(" BÁO CÁO ĐÁNH GIÁ ĐẦU RA (EVALUATE OUTPUT) — PHÂN HỆ A6 (SWAP FOOD)")
    print("=" * 72)
    print(json.dumps(run_evaluation(), ensure_ascii=False, indent=2))

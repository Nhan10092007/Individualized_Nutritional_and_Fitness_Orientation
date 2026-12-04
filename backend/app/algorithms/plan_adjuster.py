"""
Module: plan_adjuster.py
Tự động tính lại chỉ số năng lượng (BMI, BMR, TDEE, Calo/Macro mục tiêu)
và quy đổi lại định lượng gam của thực đơn hiện hành khi cân nặng thay đổi.
"""

from datetime import date
import math
from types import SimpleNamespace
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.algorithms.food_swapper import detect_food_role
from app.algorithms.nutrition_calculator import (
    _get_portion_rules,
    categorize_foods_by_macro,
    compute_macro_percentages,
    generate_optimal_meal_plan,
    is_whole_egg,
)
from app.models.food import Food
from app.models.meal import MealPlan, MealPlanItem
from app.models.user import User
from app.schemas.nutrition import MealPlanRequest


def get_effective_energy_bounds(user: User) -> Tuple[float, float]:
    """Trả về (sàn calo hiệu lực, mục tiêu calo hiệu lực) của user."""
    gender = str(getattr(user, "gender", None) or "male").strip().lower()
    hard_floor = 1500.0 if gender == "male" else 1200.0
    bmr_floor = float(getattr(user, "bmr_kcal", None) or 0.0)
    eff_floor = max(hard_floor, bmr_floor)
    raw_target = float(getattr(user, "target_calorie_kcal", None) or 0.0)
    eff_target = max(raw_target, eff_floor) if raw_target > 0 else 0.0
    return eff_floor, eff_target


def recalculate_user_energy_targets(user: User, new_weight_kg: float) -> bool:
    """
    Tính lại BMI, BMR, TDEE, Target Calo và Macro khi user thay đổi cân nặng.
    Dùng đúng công thức chuẩn Mifflin-St Jeor & hệ số PAL của InputValidator.
    """
    try:
        weight = round(float(new_weight_kg), 1)
    except (TypeError, ValueError):
        return False

    if weight < 35.0 or weight > 150.0:
        return False

    if not user.height_cm or not user.age or not user.gender:
        return False

    height_cm = float(user.height_cm)
    age = int(user.age)
    gender = str(user.gender).strip().lower()
    goal = str(user.fitness_goal or "maintain").strip().lower()
    available_days = user.available_days if isinstance(user.available_days, list) else []

    height_m = height_cm / 100.0
    bmi = round(weight / (height_m * height_m), 1)

    if gender == "male":
        bmr_kcal = round(10.0 * weight + 6.25 * height_cm - 5.0 * age + 5.0, 1)
        hard_floor = 1500.0
    else:
        bmr_kcal = round(10.0 * weight + 6.25 * height_cm - 5.0 * age - 161.0, 1)
        hard_floor = 1200.0

    days_count = len(available_days) if available_days else 3
    pal = 1.55 if days_count <= 5 else 1.725
    tdee_kcal = round(bmr_kcal * pal, 1)

    if goal == "fat_loss":
        calc_target = tdee_kcal - 500.0
        p_pct, c_pct, f_pct = 0.35, 0.45, 0.20
    elif goal == "muscle_gain":
        calc_target = tdee_kcal + 300.0
        p_pct, c_pct, f_pct = 0.30, 0.45, 0.25
    else:
        calc_target = tdee_kcal
        p_pct, c_pct, f_pct = 0.20, 0.50, 0.30

    if calc_target < bmr_kcal or calc_target < hard_floor:
        target_calorie_kcal = round(max(bmr_kcal, hard_floor), 0)
    else:
        target_calorie_kcal = round(calc_target, 0)

    user.weight_kg = weight
    user.bmi = bmi
    user.bmr_kcal = bmr_kcal
    user.tdee_kcal = tdee_kcal
    user.target_calorie_kcal = target_calorie_kcal
    user.protein_g = round((target_calorie_kcal * p_pct) / 4.0)
    user.carb_g = round((target_calorie_kcal * c_pct) / 4.0)
    user.fat_g = round((target_calorie_kcal * f_pct) / 9.0)
    return True


def _round_grams_nearest(
    grams: float,
    step_g: float,
    min_g: float,
    max_g: float,
) -> float:
    """Làm tròn định lượng gam về bội số step_g gần nhất trong biên [min_g, max_g]."""
    step = max(float(step_g), 1.0)
    low = float(min_g)
    high = max(float(max_g), low)
    clamped = min(max(float(grams), low), high)
    rounded = round(clamped / step) * step
    if rounded < low:
        rounded = math.ceil(low / step) * step
    if rounded > high:
        rounded = math.floor(high / step) * step
    rounded = min(max(rounded, low), high)
    return float(round(rounded, 1))


def _compute_item_macros(food_obj: Food, grams: float) -> Dict[str, float]:
    """Tính lại năng lượng, đa lượng và chi phí theo định lượng gam mới."""
    factor = float(grams) / 100.0
    return {
        "grams": float(grams),
        "calories": round(float(food_obj.calories_100g) * factor, 1),
        "protein_g": round(float(food_obj.protein_100g) * factor, 1),
        "carbs_g": round(float(food_obj.carbs_100g) * factor, 1),
        "fat_g": round(float(food_obj.fat_100g) * factor, 1),
        "cost_vnd": round(float(food_obj.estimated_price_vnd) * factor, 0),
    }


def _apply_candidate_grams(cand: Dict[str, Any], new_grams: float) -> None:
    """Cập nhật giá trị dự kiến cho một dòng món ăn trong bộ nhớ."""
    cand.update(_compute_item_macros(cand["food"], new_grams))


def _summarize_candidate_day(cand_items: List[Dict[str, Any]]):
    """Tính tổng calo, chi phí và tỷ lệ macro NIN/WHO cho một ngày dự kiến."""
    total_cal = sum(c["calories"] for c in cand_items)
    total_cost = sum(c["cost_vnd"] for c in cand_items)
    pseudo_items = [
        SimpleNamespace(
            name=c["food"].name_vi,
            protein_g=c["protein_g"],
            carbs_g=c["carbs_g"],
            fat_g=c["fat_g"],
        )
        for c in cand_items
    ]
    pro_pct, carb_pct, fat_pct, sat_fat_pct, compliant = compute_macro_percentages(pseudo_items)
    return total_cal, total_cost, pro_pct, carb_pct, fat_pct, sat_fat_pct, compliant


def _repair_candidate_day_nin_macros(
    cand_items: List[Dict[str, Any]],
    budget: float,
    min_cal_floor: float,
) -> None:
    """Tinh chỉnh nhẹ 1-2 bước gam nếu làm tròn khiến tỷ lệ macro lệch sát biên NIN/WHO."""
    for _ in range(16):
        day_cal, day_cost, pro_pct, carb_pct, fat_pct, sat_pct, compliant = (
            _summarize_candidate_day(cand_items)
        )
        if compliant and day_cal >= min_cal_floor:
            break

        moves: List[Tuple[str, int]] = []
        if carb_pct < 45.0:
            moves = [("carb", +1), ("protein", -1), ("fat", -1)]
        elif fat_pct >= 29.9 or sat_pct >= 10.0:
            moves = [("fat", -1), ("carb", +1), ("protein", -1)]
        elif carb_pct > 65.0:
            moves = [("carb", -1), ("protein", +1)]
        elif pro_pct > 35.0:
            moves = [("protein", -1), ("carb", +1)]
        elif fat_pct < 20.0:
            moves = [("fat", +1), ("carb", -1)]
        elif pro_pct < 10.0:
            moves = [("protein", +1), ("carb", -1)]

        applied = False
        for role, direction in moves:
            eligible = [
                c
                for c in cand_items
                if c["role"] == role
                and (
                    (direction > 0 and c["grams"] + c["step_g"] <= c["max_g"] + 1e-6)
                    or (direction < 0 and c["grams"] - c["step_g"] >= c["min_g"] - 1e-6)
                )
            ]
            eligible.sort(
                key=lambda c: c["cost_per_kcal"],
                reverse=(direction < 0),
            )
            for cand in eligible:
                prev_grams = cand["grams"]
                next_grams = round(prev_grams + direction * cand["step_g"], 1)
                _apply_candidate_grams(cand, next_grams)
                after_cal, after_cost, *_ = _summarize_candidate_day(cand_items)
                if (
                    after_cal >= min_cal_floor
                    and (budget <= 0 or round(after_cost, 0) <= budget or after_cost <= day_cost)
                ):
                    applied = True
                    break
                _apply_candidate_grams(cand, prev_grams)
            if applied:
                break

        if not applied:
            break


def _trim_candidate_day_to_budget(
    cand_items: List[Dict[str, Any]],
    budget: float,
    min_cal_floor: float,
    new_target_cal: float,
) -> None:
    """Cắt giảm món đắt theo bước hợp lệ (và bù tinh bột rẻ nếu cần) để giữ chi phí <= ngân sách."""
    for _ in range(120):
        day_cal, day_cost, pro_pct, _carb_pct, fat_pct, _sat_pct, _ = _summarize_candidate_day(cand_items)
        if round(day_cost, 0) <= budget:
            break

        trim_roles: List[str] = ["side"]
        if pro_pct > 14.0:
            trim_roles.append("protein")
        if fat_pct > 21.0:
            trim_roles.append("fat")
        if _carb_pct > 47.0:
            trim_roles.append("carb")
        for fallback_role in ("protein", "fat", "carb"):
            if fallback_role not in trim_roles:
                trim_roles.append(fallback_role)

        moved = False
        cost_before = day_cost
        for role in trim_roles:
            eligible = [
                c
                for c in cand_items
                if c["role"] == role and c["grams"] - c["step_g"] >= c["min_g"] - 1e-6
            ]
            eligible.sort(key=lambda c: c["cost_per_kcal"], reverse=True)
            for cand in eligible:
                prev_grams = cand["grams"]
                delta = (
                    cand["step_g"]
                    if cand["step_g"] > 1
                    else min(5.0, max(1.0, prev_grams - cand["min_g"]))
                )
                next_grams = round(max(cand["min_g"], prev_grams - delta), 1)
                _apply_candidate_grams(cand, next_grams)
                after_cal, after_cost, *_ = _summarize_candidate_day(cand_items)
                if after_cal < min_cal_floor:
                    _apply_candidate_grams(cand, prev_grams)
                    continue
                moved = True
                if after_cal < new_target_cal * 0.94:
                    carb_boosts = [
                        c
                        for c in cand_items
                        if c["role"] == "carb" and c["grams"] + c["step_g"] <= c["max_g"] + 1e-6
                    ]
                    carb_boosts.sort(key=lambda c: c["cost_per_kcal"])
                    for carb_cand in carb_boosts:
                        prev_c_grams = carb_cand["grams"]
                        _apply_candidate_grams(carb_cand, round(prev_c_grams + carb_cand["step_g"], 1))
                        _, boost_cost, _, boost_carb_pct, *_ = _summarize_candidate_day(cand_items)
                        if (boost_cost <= budget or boost_cost < cost_before) and boost_carb_pct <= 64.0:
                            break
                        _apply_candidate_grams(carb_cand, prev_c_grams)
                break
            if moved:
                break

        if not moved:
            break


def _regenerate_meal_plan_for_user(
    db: Session,
    user: User,
    latest_plan: MealPlan,
    food_db: List[Dict[str, Any]],
) -> bool:
    """Sinh lại thực đơn mới bằng thuật toán A5 trên bản ghi MealPlan hiện có."""
    num_days = max(1, min(len({it.day_of_week for it in latest_plan.items}) or 7, 7))
    min_calories_floor, eff_target = get_effective_energy_bounds(user)

    req = MealPlanRequest(
        target_calories=eff_target or max(2000.0, min_calories_floor),
        target_protein_g=float(user.protein_g or 150.0),
        target_carbs_g=float(user.carb_g or 200.0),
        target_fat_g=float(user.fat_g or 60.0),
        max_budget_vnd=max(float(user.daily_budget_vnd or 100000.0), 1000.0),
        min_calories_floor=min_calories_floor,
        fitness_goal=user.fitness_goal or "maintain",
        medical_conditions=list(user.medical_conditions or []),
    )

    try:
        plan_result = generate_optimal_meal_plan(
            request=req,
            food_db=food_db,
            days=num_days,
        )
    except ValueError:
        return False

    latest_plan.items.clear()
    db.flush()

    latest_plan.generated_date = date.today()
    latest_plan.total_calories = plan_result.total_calories
    latest_plan.total_protein = plan_result.total_protein_g
    latest_plan.total_carbs = plan_result.total_carbs_g
    latest_plan.total_fat = plan_result.total_fat_g
    latest_plan.total_cost_vnd = plan_result.total_cost_vnd

    for daily_plan in plan_result.weekly_plan:
        for meal in daily_plan.meals:
            for item in meal.items:
                latest_plan.items.append(
                    MealPlanItem(
                        food_id=item.food_id,
                        day_of_week=daily_plan.day_of_week,
                        meal_type=meal.meal_name,
                        grams=item.grams,
                        calories=item.calories,
                        protein_g=item.protein_g,
                        carbs_g=item.carbs_g,
                        fat_g=item.fat_g,
                        cost_vnd=item.cost_vnd,
                    )
                )

    db.flush()
    return True


def rescale_meal_plan_for_user(
    db: Session,
    user: User,
    *,
    force_regenerate: bool = False,
    allow_regenerate_on_budget_overflow: bool = True,
) -> bool:
    """
    Quy đổi lại định lượng gam các món trong thực đơn hiện có của user theo mục tiêu mới,
    khóa chặt trần ngân sách ngày và tự động sinh lại bằng A5 nếu không thể đáp ứng ngân sách/chuẩn NIN.
    """
    latest_plan = (
        db.query(MealPlan)
        .filter(MealPlan.user_id == user.id)
        .order_by(MealPlan.created_at.desc(), MealPlan.id.desc())
        .first()
    )
    if not latest_plan or not latest_plan.items:
        return False

    all_foods = db.query(Food).all()
    if not all_foods:
        return False

    food_map: Dict[int, Food] = {f.id: f for f in all_foods}
    food_db: List[Dict[str, Any]] = [
        {
            "id": f.id,
            "name": f.name_vi,
            "calories": float(f.calories_100g),
            "protein_g": float(f.protein_100g),
            "carbs_g": float(f.carbs_100g),
            "fat_g": float(f.fat_100g),
            "cost_per_100g": float(f.estimated_price_vnd),
        }
        for f in all_foods
    ]

    if force_regenerate:
        return _regenerate_meal_plan_for_user(db, user, latest_plan, food_db)

    min_cal_floor, eff_target = get_effective_energy_bounds(user)
    new_target_cal = eff_target or max(2000.0, min_cal_floor)
    budget = float(user.daily_budget_vnd or 0.0)

    food_dict_by_id = {f["id"]: f for f in food_db}
    categorized = categorize_foods_by_macro(food_db)
    conds = {str(c).strip().lower() for c in (user.medical_conditions or [])}
    is_hypertension = "hypertension" in conds

    items_by_day: Dict[int, List[MealPlanItem]] = {}
    for item in latest_plan.items:
        items_by_day.setdefault(item.day_of_week, []).append(item)

    pending_candidates: List[List[Dict[str, Any]]] = []
    changed_any = False
    needs_regenerate = False

    for day_items in items_by_day.values():
        current_day_cal = sum(float(it.calories or 0.0) for it in day_items)
        current_day_cost = sum(float(it.cost_vnd or 0.0) for it in day_items)
        if current_day_cal <= 0:
            continue

        orig_pseudo = []
        for it in day_items:
            f_obj = food_map.get(it.food_id)
            if not f_obj:
                continue
            orig_pseudo.append(
                SimpleNamespace(
                    name=f_obj.name_vi,
                    protein_g=float(it.protein_g or 0.0),
                    carbs_g=float(it.carbs_g or 0.0),
                    fat_g=float(it.fat_g or 0.0),
                )
            )
        *_, orig_compliant = compute_macro_percentages(orig_pseudo)

        orig_day_cost = round(current_day_cost, 0)
        was_over_budget = budget > 0 and orig_day_cost > budget
        effective_day_budget = max(budget, orig_day_cost) if was_over_budget else budget

        diff_ratio = abs(new_target_cal - current_day_cal) / current_day_cal
        need_adjust = (diff_ratio >= 0.015) or (current_day_cal < min_cal_floor - 1.0)

        ratio = min(max(new_target_cal / current_day_cal, 0.65), 1.55)
        meal_cals: Dict[str, float] = {}
        for it in day_items:
            meal_cals[it.meal_type] = meal_cals.get(it.meal_type, 0.0) + float(it.calories or 0.0)

        cand_items: List[Dict[str, Any]] = []
        for it in day_items:
            food_obj = food_map.get(it.food_id)
            if not food_obj:
                continue

            role = detect_food_role(it.food_id, categorized, food_dict_by_id.get(it.food_id))
            meal_cal = max(meal_cals.get(it.meal_type, 500.0) * ratio, 350.0)
            min_g, max_g, step_g = _get_portion_rules(
                food_obj.name_vi,
                role,
                meal_cal,
                is_hypertension=is_hypertension,
            )
            cur_grams = float(it.grams or 0.0)
            eff_max = (
                float(max_g)
                if is_whole_egg(food_obj.name_vi)
                else max(
                    float(max_g)
                    * (1.25 if meal_cal >= 1050.0 and role in ("carb", "protein") else 1.0),
                    cur_grams,
                )
            )

            cand = {
                "orm": it,
                "food": food_obj,
                "role": role,
                "min_g": float(min_g),
                "max_g": float(eff_max),
                "step_g": float(step_g),
                "cost_per_kcal": float(food_obj.estimated_price_vnd) / max(float(food_obj.calories_100g), 1.0),
                "grams": cur_grams,
                "calories": float(it.calories or 0.0),
                "protein_g": float(it.protein_g or 0.0),
                "carbs_g": float(it.carbs_g or 0.0),
                "fat_g": float(it.fat_g or 0.0),
                "cost_vnd": float(it.cost_vnd or 0.0),
            }

            if need_adjust:
                if role == "veggie":
                    new_grams = _round_grams_nearest(cur_grams, step_g, min_g, eff_max)
                else:
                    new_grams = _round_grams_nearest(cur_grams * ratio, step_g, min_g, eff_max)
                if abs(new_grams - cur_grams) >= 0.5:
                    _apply_candidate_grams(cand, new_grams)

            cand_items.append(cand)

        if need_adjust and effective_day_budget > 0:
            _trim_candidate_day_to_budget(cand_items, effective_day_budget, min_cal_floor, new_target_cal)

        if orig_compliant:
            cand_compliant = _summarize_candidate_day(cand_items)[-1]
            if not cand_compliant:
                _repair_candidate_day_nin_macros(cand_items, effective_day_budget, min_cal_floor)

        cand_cal, cand_cost, _, _, _, _, cand_compliant = _summarize_candidate_day(cand_items)
        budget_ok = (effective_day_budget <= 0) or (round(cand_cost, 0) <= effective_day_budget)
        floor_ok = cand_cal >= min_cal_floor - 5.0
        target_ok = (abs(cand_cal - new_target_cal) / new_target_cal <= 0.12) or (
            cand_cal >= min(current_day_cal * 0.95, new_target_cal * 0.88)
            and cand_cal <= new_target_cal * 1.12
        )
        macro_ok = cand_compliant or (not orig_compliant)

        if not (budget_ok and floor_ok and target_ok and macro_ok):
            needs_regenerate = True
            break

        for cand in cand_items:
            if abs(cand["grams"] - float(cand["orm"].grams or 0.0)) >= 0.5:
                changed_any = True
        pending_candidates.append(cand_items)

    if needs_regenerate:
        if allow_regenerate_on_budget_overflow:
            return _regenerate_meal_plan_for_user(db, user, latest_plan, food_db)
        return False

    if changed_any:
        for cand_items in pending_candidates:
            for cand in cand_items:
                it = cand["orm"]
                if abs(cand["grams"] - float(it.grams or 0.0)) < 0.5:
                    continue
                it.grams = cand["grams"]
                it.calories = cand["calories"]
                it.protein_g = cand["protein_g"]
                it.carbs_g = cand["carbs_g"]
                it.fat_g = cand["fat_g"]
                it.cost_vnd = cand["cost_vnd"]

        num_days = max(len(items_by_day), 1)
        latest_plan.total_calories = round(sum(it.calories for it in latest_plan.items) / num_days, 1)
        latest_plan.total_protein = round(sum(it.protein_g for it in latest_plan.items) / num_days, 1)
        latest_plan.total_carbs = round(sum(it.carbs_g for it in latest_plan.items) / num_days, 1)
        latest_plan.total_fat = round(sum(it.fat_g for it in latest_plan.items) / num_days, 1)
        latest_plan.total_cost_vnd = round(sum(it.cost_vnd for it in latest_plan.items) / num_days, 0)

    return changed_any

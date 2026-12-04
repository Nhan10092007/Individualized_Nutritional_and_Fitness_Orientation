"""
Module: plan_adjuster.py
Tự động tính lại chỉ số năng lượng (BMI, BMR, TDEE, Calo/Macro mục tiêu)
và quy đổi lại định lượng gam của thực đơn hiện hành khi cân nặng thay đổi.
"""

from typing import Any, Dict, List
from sqlalchemy.orm import Session

from app.algorithms.food_swapper import detect_food_role
from app.algorithms.nutrition_calculator import (
    _get_portion_rules,
    _round_grams_up,
    categorize_foods_by_macro,
)
from app.models.food import Food
from app.models.meal import MealPlan, MealPlanItem
from app.models.user import User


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


def rescale_meal_plan_for_user(db: Session, user: User) -> bool:
    """
    Quy đổi lại định lượng gam các món trong thực đơn hiện có của user
    theo mức calo mục tiêu mới (giữ nguyên danh sách món ăn & các món đã swap).
    """
    latest_plan = (
        db.query(MealPlan)
        .filter(MealPlan.user_id == user.id)
        .order_by(MealPlan.created_at.desc(), MealPlan.id.desc())
        .first()
    )
    if not latest_plan or not latest_plan.items:
        return False

    gender = str(user.gender or "male").strip().lower()
    hard_floor = 1500.0 if gender == "male" else 1200.0
    bmr_floor = float(user.bmr_kcal or 0.0)
    new_target_cal = max(
        float(user.target_calorie_kcal or 2000.0),
        hard_floor,
        bmr_floor,
    )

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
    food_dict_by_id = {f["id"]: f for f in food_db}
    categorized = categorize_foods_by_macro(food_db)

    conds = {str(c).strip().lower() for c in (user.medical_conditions or [])}
    is_hypertension = "hypertension" in conds

    items_by_day: Dict[int, List[MealPlanItem]] = {}
    for item in latest_plan.items:
        items_by_day.setdefault(item.day_of_week, []).append(item)

    changed_any = False
    for day_items in items_by_day.values():
        current_day_cal = sum(float(it.calories or 0.0) for it in day_items)
        if current_day_cal <= 0:
            continue

        diff_ratio = abs(new_target_cal - current_day_cal) / current_day_cal
        if diff_ratio < 0.015:
            continue

        ratio = min(max(new_target_cal / current_day_cal, 0.65), 1.55)
        meal_cals: Dict[str, float] = {}
        for it in day_items:
            meal_cals[it.meal_type] = meal_cals.get(it.meal_type, 0.0) + float(it.calories or 0.0)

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

            if role == "veggie":
                target_g = min(max(float(it.grams or min_g), min_g), max_g)
                new_grams = _round_grams_up(target_g, step_g)
            else:
                scaled_g = float(it.grams or 0.0) * ratio
                eff_max = max_g if "trứng" in food_obj.name_vi.lower() else max_g * 1.25
                clamped_g = min(max(scaled_g, min_g), eff_max)
                new_grams = _round_grams_up(clamped_g, step_g)

            if abs(new_grams - float(it.grams or 0.0)) < 0.5:
                continue

            factor = new_grams / 100.0
            it.grams = new_grams
            it.calories = round(float(food_obj.calories_100g) * factor, 1)
            it.protein_g = round(float(food_obj.protein_100g) * factor, 1)
            it.carbs_g = round(float(food_obj.carbs_100g) * factor, 1)
            it.fat_g = round(float(food_obj.fat_100g) * factor, 1)
            it.cost_vnd = round(float(food_obj.estimated_price_vnd) * factor, 0)
            changed_any = True

    if changed_any:
        num_days = max(len(items_by_day), 1)
        latest_plan.total_calories = round(sum(it.calories for it in latest_plan.items) / num_days, 1)
        latest_plan.total_protein = round(sum(it.protein_g for it in latest_plan.items) / num_days, 1)
        latest_plan.total_carbs = round(sum(it.carbs_g for it in latest_plan.items) / num_days, 1)
        latest_plan.total_fat = round(sum(it.fat_g for it in latest_plan.items) / num_days, 1)
        latest_plan.total_cost_vnd = round(sum(it.cost_vnd for it in latest_plan.items) / num_days, 0)

    return changed_any

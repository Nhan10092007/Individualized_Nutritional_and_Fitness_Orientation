"""
Phân hệ A6: Thuật toán Thay thế Thực phẩm Tương đương có Ràng buộc
(Constrained Iso-Macro Food Substitution).

Đảm bảo mọi phương án thay thế (vd: Cơm trắng <-> Bún tươi, Ức gà <-> Cá hồi):
  1. Cùng vai trò dinh dưỡng (carb / protein / fat / veggie) theo chuẩn A5.
  2. Quy đổi định lượng gam tương đương (Iso-Macro + Bounded Grid Search trong [min_g, max_g]).
  3. Bảo toàn 100% ràng buộc cứng của đồ án:
     - Sàn calo an toàn: DailyCal_after >= max(BMR, 1500 nam / 1200 nữ)
     - Chuẩn Viện Dinh Dưỡng TP.HCM & WHO: P 10-35%, C 45-65%, F 20-29.9%, SatFat < 10%
     - An toàn bệnh lý nền (hypertension) & mục tiêu (fat_loss)
     - Không trùng thực phẩm trong cùng 1 bữa ăn
  4. Ưu tiên xếp món nằm trong ngân sách ngày lên trước, vẫn cho hiện món đắt hơn kèm delta chi phí.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Set, Tuple

from app.algorithms.nutrition_calculator import (
    BREAKFAST_CARB_KEYWORDS,
    MAIN_MEAL_CARB_KEYWORDS,
    _build_selected_item,
    _filter_fats_for_profile,
    _filter_proteins_for_profile,
    _filter_sides_for_profile,
    _get_portion_rules,
    _matches_any,
    _round_grams_up,
    categorize_foods_by_macro,
    compute_macro_percentages,
    get_side_subgroup,
    is_whole_egg,
)
from app.schemas.nutrition import SelectedFoodItem

ROLE_LABELS: Dict[str, str] = {
    "carb": "Tinh bột",
    "protein": "Đạm",
    "fat": "Chất béo",
    "veggie": "Rau củ",
    "side": "Tráng miệng & Sữa",
}


def detect_food_role(
    food_id: int,
    categorized: Dict[str, List[Dict[str, Any]]],
    fallback_food: Optional[Dict[str, Any]] = None,
) -> str:
    """Xác định vai trò (carb | protein | fat | veggie | side) của một thực phẩm theo phân nhóm A5."""
    for role in ("side", "protein", "carb", "fat", "veggie"):
        if any(f["id"] == food_id for f in categorized.get(role, [])):
            return role

    # Fallback theo mật độ macro nếu thực phẩm không thuộc 4 nhóm lõi
    if fallback_food:
        p = float(fallback_food.get("protein_g", 0.0))
        c = float(fallback_food.get("carbs_g", 0.0))
        f = float(fallback_food.get("fat_g", 0.0))
        if f >= 14.0 and p < 15.0 and c < 20.0:
            return "fat"
        if p >= 12.0:
            return "protein"
        if c >= 18.0:
            return "carb"
    return "veggie"


def _compute_iso_macro_target_grams(
    old_item: SelectedFoodItem,
    candidate_food: Dict[str, Any],
    role: str,
) -> float:
    """Tính khối lượng mục tiêu (g) giữ tương đương macro chủ đạo của vai trò."""
    if role == "carb":
        c100 = float(candidate_food.get("carbs_g", 0.0))
        if c100 > 1.0 and old_item.carbs_g > 0:
            return (old_item.carbs_g / c100) * 100.0
    elif role == "protein":
        p100 = float(candidate_food.get("protein_g", 0.0))
        if p100 > 1.0 and old_item.protein_g > 0:
            return (old_item.protein_g / p100) * 100.0
    elif role == "fat":
        f100 = float(candidate_food.get("fat_g", 0.0))
        if f100 > 1.0 and old_item.fat_g > 0:
            return (old_item.fat_g / f100) * 100.0
    elif role == "veggie":
        return float(old_item.grams)

    cal100 = float(candidate_food.get("calories", 0.0))
    if cal100 > 1.0 and old_item.calories > 0:
        return (old_item.calories / cal100) * 100.0
    return float(old_item.grams)


def _generate_portion_grid(
    target_g: float,
    min_g: float,
    max_g: float,
    step_g: int,
) -> List[float]:
    """Tạo lưới cục bộ tối đa 15 định lượng khả thi trong [min_g, max_g] quanh target_g."""
    clamped = max(min_g, min(max_g, target_g))
    multipliers = (
        1.00, 0.95, 1.05, 0.90, 1.10, 0.85, 1.15,
        0.80, 1.20, 0.75, 1.25, 0.70, 1.30, 0.65, 1.35,
    )
    seen: Set[float] = set()
    grid: List[float] = []
    for mul in multipliers:
        raw = max(min_g, min(max_g, clamped * mul))
        rounded = _round_grams_up(raw, step_g)
        if rounded > max_g:
            rounded = float(int(max_g // max(step_g, 1)) * max(step_g, 1))
        if rounded < min_g:
            rounded = _round_grams_up(min_g, step_g)
        if min_g <= rounded <= max_g and rounded not in seen:
            seen.add(rounded)
            grid.append(rounded)
    # Luôn đảm bảo có điểm biên min_g & max_g để cứu các ca sát sàn BMR
    for edge in (min_g, max_g):
        r_edge = float(int(edge // max(step_g, 1)) * max(step_g, 1)) if edge == max_g else _round_grams_up(edge, step_g)
        if min_g <= r_edge <= max_g and r_edge not in seen:
            seen.add(r_edge)
            grid.append(r_edge)
    return grid


def _meal_fit_bonus(food_name: str, role: str, meal_type: str) -> float:
    """Ưu tiên nhẹ thực phẩm tự nhiên với khung bữa (Sáng vs Trưa/Tối)."""
    if role != "carb":
        return 0.0
    low_meal = (meal_type or "").strip().lower()
    if "sáng" in low_meal or "breakfast" in low_meal:
        return 0.08 if _matches_any(food_name, BREAKFAST_CARB_KEYWORDS) else 0.0
    return 0.08 if _matches_any(food_name, MAIN_MEAL_CARB_KEYWORDS) else 0.0


def _primary_macro_value(item: SelectedFoodItem, role: str) -> float:
    if role == "carb":
        return float(item.carbs_g)
    if role == "protein":
        return float(item.protein_g)
    if role == "fat":
        return float(item.fat_g)
    return float(item.calories)


def _search_best_portion_in_grid(
    *,
    grid: List[float],
    candidate_food: Dict[str, Any],
    role: str,
    step_g: int,
    old_item: SelectedFoodItem,
    other_day_items: List[SelectedFoodItem],
    other_cal: float,
    other_cost: float,
    old_primary: float,
    min_calories_floor: float,
    daily_budget_vnd: float,
) -> Optional[Tuple[float, SelectedFoodItem, Dict[str, Any]]]:
    """Quét lưới định lượng g* sao cho đạt chuẩn BMR/Hard Floor & chuẩn Viện Dinh Dưỡng (NIN/WHO)."""
    best_valid: Optional[Tuple[float, SelectedFoodItem, Dict[str, Any]]] = None

    for g in grid:
        new_item = _build_selected_item(candidate_food, g, step_g=step_g)
        projected_items = other_day_items + [new_item]
        proj_cal = round(other_cal + new_item.calories, 1)
        proj_cost = round(other_cost + new_item.cost_vnd, 0)

        # Kiểm định cứng 1: Vượt sàn calo BMR / Hard Floor
        if min_calories_floor > 0 and proj_cal < (min_calories_floor - 0.5):
            continue

        # Kiểm định cứng 2: Chuẩn Viện Dinh Dưỡng (NIN) & WHO (tái sử dụng hàm A5)
        pro_pct, carb_pct, fat_pct, sat_fat_pct, is_nin = compute_macro_percentages(projected_items)
        if not is_nin:
            continue

        # Hàm mất mát: tối ưu giữ nguyên Calo & Macro chính của vai trò
        cal_err = abs(new_item.calories - old_item.calories) / max(old_item.calories, 50.0)
        new_primary = _primary_macro_value(new_item, role)
        macro_err = abs(new_primary - old_primary) / max(old_primary, 5.0)
        loss = cal_err + 0.55 * macro_err

        meta = {
            "projected_daily_calories": proj_cal,
            "projected_daily_cost": proj_cost,
            "protein_pct": pro_pct,
            "carbs_pct": carb_pct,
            "fat_pct": fat_pct,
            "saturated_fat_pct": sat_fat_pct,
            "is_nin_compliant": is_nin,
            "within_budget": (daily_budget_vnd <= 0) or (proj_cost <= daily_budget_vnd),
        }
        if best_valid is None or loss < best_valid[0]:
            best_valid = (loss, new_item, meta)

    return best_valid


def _evaluate_candidate_food(
    *,
    candidate_food: Dict[str, Any],
    role: str,
    old_item: SelectedFoodItem,
    other_day_items: List[SelectedFoodItem],
    meal_type: str,
    meal_total_calories: float,
    min_calories_floor: float,
    daily_budget_vnd: float,
    is_hypertension: bool,
    old_side_subgroup: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Tìm định lượng g* tối ưu cho 1 thực phẩm ứng viên sao cho bảo toàn 100%
    ràng buộc cứng BMR/Hard Floor & chuẩn Viện Dinh Dưỡng (NIN/WHO).
    """
    min_g, max_g, step_g = _get_portion_rules(
        candidate_food["name"],
        role,
        meal_total_calories,
        is_hypertension=is_hypertension,
    )
    target_g = _compute_iso_macro_target_grams(old_item, candidate_food, role)

    other_cal = sum(i.calories for i in other_day_items)
    other_cost = sum(i.cost_vnd for i in other_day_items)
    old_primary = _primary_macro_value(old_item, role)

    grid = _generate_portion_grid(target_g, min_g, max_g, step_g)
    best_valid = _search_best_portion_in_grid(
        grid=grid,
        candidate_food=candidate_food,
        role=role,
        step_g=step_g,
        old_item=old_item,
        other_day_items=other_day_items,
        other_cal=other_cal,
        other_cost=other_cost,
        old_primary=old_primary,
        min_calories_floor=min_calories_floor,
        daily_budget_vnd=daily_budget_vnd,
    )

    if (
        best_valid is None
        and role in ("carb", "protein")
        and not is_whole_egg(candidate_food["name"])
        and meal_total_calories >= 800.0
    ):
        relaxed_max = round(max_g * 1.35, 1)
        relaxed_grid = _generate_portion_grid(target_g, min_g, relaxed_max, step_g)
        best_valid = _search_best_portion_in_grid(
            grid=relaxed_grid,
            candidate_food=candidate_food,
            role=role,
            step_g=step_g,
            old_item=old_item,
            other_day_items=other_day_items,
            other_cal=other_cal,
            other_cost=other_cost,
            old_primary=old_primary,
            min_calories_floor=min_calories_floor,
            daily_budget_vnd=daily_budget_vnd,
        )

    if best_valid is None:
        return None

    loss, new_item, meta = best_valid
    fit_bonus = _meal_fit_bonus(candidate_food["name"], role, meal_type)
    same_subgroup_rank = (
        0
        if (role != "side" or get_side_subgroup(candidate_food["name"]) == old_side_subgroup)
        else 1
    )
    # Điểm xếp hạng ưu tiên: trong ngân sách -> cùng phân nhóm (sữa/trái cây) -> sát calo/macro + hợp bữa
    rank_tuple = (
        0 if meta["within_budget"] else 1,
        same_subgroup_rank,
        round(loss - fit_bonus, 4),
        new_item.cost_vnd,
        new_item.name,
    )

    return {
        "rank_tuple": rank_tuple,
        "food_id": new_item.food_id,
        "name": new_item.name,
        "role": role,
        "role_label": ROLE_LABELS.get(role, role),
        "grams": new_item.grams,
        "unit_hint": new_item.unit_hint,
        "calories": new_item.calories,
        "protein_g": new_item.protein_g,
        "carbs_g": new_item.carbs_g,
        "fat_g": new_item.fat_g,
        "cost_vnd": new_item.cost_vnd,
        "delta_calories": round(new_item.calories - old_item.calories, 1),
        "delta_protein_g": round(new_item.protein_g - old_item.protein_g, 1),
        "delta_carbs_g": round(new_item.carbs_g - old_item.carbs_g, 1),
        "delta_fat_g": round(new_item.fat_g - old_item.fat_g, 1),
        "delta_cost_vnd": round(new_item.cost_vnd - old_item.cost_vnd, 0),
        "projected_daily_calories": meta["projected_daily_calories"],
        "projected_daily_cost": meta["projected_daily_cost"],
        "within_budget": meta["within_budget"],
        "protein_pct": meta["protein_pct"],
        "carbs_pct": meta["carbs_pct"],
        "fat_pct": meta["fat_pct"],
        "saturated_fat_pct": meta["saturated_fat_pct"],
        "is_nin_compliant": meta["is_nin_compliant"],
    }


def find_swap_candidates(
    *,
    food_db: List[Dict[str, Any]],
    day_items: List[SelectedFoodItem],
    meal_items: List[SelectedFoodItem],
    old_item: SelectedFoodItem,
    meal_type: str,
    min_calories_floor: float,
    daily_budget_vnd: float,
    fitness_goal: Optional[str] = "maintain",
    medical_conditions: Optional[List[str]] = None,
    limit: Optional[int] = 5,
) -> Dict[str, Any]:
    """
    Trả về danh sách tối đa `limit` thực phẩm thay thế hợp lệ cùng vai trò,
    đã được kiểm định cứng 100% thỏa sàn BMR/Hard Floor, chuẩn NIN/WHO và bệnh nền.
    """
    conds = {c.strip().lower() for c in (medical_conditions or [])}
    is_hypertension = "hypertension" in conds

    categorized = categorize_foods_by_macro(food_db)
    food_by_id = {f["id"]: f for f in food_db}
    role = detect_food_role(old_item.food_id, categorized, food_by_id.get(old_item.food_id))

    pool = list(categorized.get(role, []))
    if role == "protein":
        pool = _filter_proteins_for_profile(pool, fitness_goal, list(conds))
    elif role == "fat":
        pool = _filter_fats_for_profile(pool, list(conds))
    elif role == "side":
        pool = _filter_sides_for_profile(pool, fitness_goal, list(conds))

    old_side_subgroup = get_side_subgroup(old_item.name) if role == "side" else None

    # Loại thực phẩm hiện tại và các thực phẩm đã có trong cùng bữa ăn
    existing_meal_ids = {i.food_id for i in meal_items}
    pool = [f for f in pool if f["id"] != old_item.food_id and f["id"] not in existing_meal_ids]

    # Tách các thực phẩm còn lại trong ngày (bỏ đúng 1 lần xuất hiện của old_item trong bữa hiện tại)
    other_day_items: List[SelectedFoodItem] = []
    removed_once = False
    for it in day_items:
        if (
            not removed_once
            and it.food_id == old_item.food_id
            and abs(it.grams - old_item.grams) < 1e-3
            and abs(it.calories - old_item.calories) < 1e-3
        ):
            removed_once = True
            continue
        other_day_items.append(it)

    meal_total_cal = sum(i.calories for i in meal_items)
    valid_candidates: List[Dict[str, Any]] = []
    rejected_count = 0

    for cand_food in pool:
        evaluated = _evaluate_candidate_food(
            candidate_food=cand_food,
            role=role,
            old_item=old_item,
            other_day_items=other_day_items,
            meal_type=meal_type,
            meal_total_calories=meal_total_cal,
            min_calories_floor=min_calories_floor,
            daily_budget_vnd=daily_budget_vnd,
            is_hypertension=is_hypertension,
            old_side_subgroup=old_side_subgroup,
        )
        if evaluated is None:
            rejected_count += 1
        else:
            valid_candidates.append(evaluated)

    valid_candidates.sort(key=lambda c: c["rank_tuple"])
    selected_candidates = valid_candidates if limit is None else valid_candidates[:limit]
    top_candidates = [
        {k: v for k, v in c.items() if k != "rank_tuple"}
        for c in selected_candidates
    ]

    return {
        "role": role,
        "role_label": ROLE_LABELS.get(role, role),
        "candidates": top_candidates,
        "evaluated_count": len(pool),
        "rejected_count": rejected_count,
    }


def validate_and_compute_swap(
    *,
    food_db: List[Dict[str, Any]],
    day_items: List[SelectedFoodItem],
    meal_items: List[SelectedFoodItem],
    old_item: SelectedFoodItem,
    new_food_id: int,
    meal_type: str,
    min_calories_floor: float,
    daily_budget_vnd: float,
    fitness_goal: Optional[str] = "maintain",
    medical_conditions: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Xác thực phía server và tính định lượng mới cho 1 lần PATCH swap-food."""
    all_valid = find_swap_candidates(
        food_db=food_db,
        day_items=day_items,
        meal_items=meal_items,
        old_item=old_item,
        meal_type=meal_type,
        min_calories_floor=min_calories_floor,
        daily_budget_vnd=daily_budget_vnd,
        fitness_goal=fitness_goal,
        medical_conditions=medical_conditions,
        limit=None,
    )
    chosen = next((c for c in all_valid["candidates"] if c["food_id"] == new_food_id), None)
    if chosen is None:
        raise ValueError(
            "Thực phẩm thay thế không cùng nhóm hoặc không đáp ứng đủ tiêu chuẩn an toàn BMR/NIN và bệnh nền."
        )
    return chosen

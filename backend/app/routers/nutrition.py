import math
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import date
from typing import Dict, List, Literal

from app.database import get_db
from app.models.user import User
from app.models.food import Food
from app.models.meal import MealPlan, MealPlanItem
from app.schemas.nutrition import (
    GeneratePlanRequest,
    MealPlanResponse,
    SingleMealOutput,
    SelectedFoodItem,
    DailyMealPlan,
    SwapFoodCandidateOut,
    SwapFoodOptionsResponse,
    SwapFoodRequest,
)
from app.algorithms.nutrition_calculator import (
    FIXED_3_MEAL_RATIOS,
    build_dietary_notes,
    build_unit_hint,
    compute_macro_percentages,
    format_budget_warning,
    format_swap_budget_warning,
    generate_optimal_meal_plan,
    MealPlanRequest,
)
from app.algorithms.food_swapper import (
    find_swap_candidates,
    validate_and_compute_swap,
)
from app.dependencies import get_current_user

router = APIRouter(prefix="/api/nutrition", tags=["Nutrition"])

MEAL_ORDER = {name: idx for idx, (name, _) in enumerate(FIXED_3_MEAL_RATIOS)}


def _compute_user_min_calories_floor(user: User) -> float:
    """Tính ngưỡng sàn calo an toàn tối thiểu/ngày = max(BMR, Hard Floor theo giới tính)."""
    gender = (getattr(user, "gender", None) or "male").strip().lower()
    hard_floor = 1500.0 if gender == "male" else 1200.0
    bmr_kcal = float(getattr(user, "bmr_kcal", None) or 0.0)
    return max(bmr_kcal, hard_floor)


def _serialize_food_db(raw_foods: List[Food]) -> List[Dict[str, object]]:
    return [
        {
            "id": f.id,
            "name": f.name_vi,
            "calories": float(f.calories_100g),
            "protein_g": float(f.protein_100g),
            "carbs_g": float(f.carbs_100g),
            "fat_g": float(f.fat_100g),
            "cost_per_100g": float(f.estimated_price_vnd),
        }
        for f in raw_foods
    ]


def _build_meal_plan_response(
    latest_plan: MealPlan,
    current_user: User,
    db: Session,
) -> MealPlanResponse:
    """Chuyển đổi ORM MealPlan + MealPlanItem sang MealPlanResponse kèm chỉ số NIN & ngân sách."""
    food_ids = {item.food_id for item in latest_plan.items}
    food_map: Dict[int, str] = {}
    if food_ids:
        foods = db.query(Food).filter(Food.id.in_(food_ids)).all()
        food_map = {f.id: f.name_vi for f in foods}

    weekly_dict: Dict[int, Dict[str, List[SelectedFoodItem]]] = {}
    for item in latest_plan.items:
        day_meals = weekly_dict.setdefault(item.day_of_week, {})
        meal_items = day_meals.setdefault(item.meal_type, [])
        food_name = food_map.get(item.food_id, "Unknown")
        meal_items.append(
            SelectedFoodItem(
                food_id=item.food_id,
                name=food_name,
                grams=item.grams,
                unit_hint=build_unit_hint(food_name, item.grams),
                calories=item.calories,
                protein_g=item.protein_g,
                carbs_g=item.carbs_g,
                fat_g=item.fat_g,
                cost_vnd=item.cost_vnd,
            )
        )

    budget = float(current_user.daily_budget_vnd or 0)
    min_calories_floor = _compute_user_min_calories_floor(current_user)
    max_extra_budget = 0.0
    has_floor_shortfall = False
    days_over_budget = 0
    all_plan_items: List[SelectedFoodItem] = []

    weekly_output: List[DailyMealPlan] = []
    for day in sorted(weekly_dict.keys()):
        daily_meals: List[SingleMealOutput] = []
        daily_cal = daily_cost = 0.0
        day_items: List[SelectedFoodItem] = []

        ordered_meal_types = sorted(
            weekly_dict[day].keys(),
            key=lambda m: MEAL_ORDER.get(m, 99),
        )
        for m_type in ordered_meal_types:
            items_list = weekly_dict[day][m_type]
            m_cal = sum(i.calories for i in items_list)
            m_cost = sum(i.cost_vnd for i in items_list)
            daily_cal += m_cal
            daily_cost += m_cost
            day_items.extend(items_list)
            all_plan_items.extend(items_list)

            daily_meals.append(
                SingleMealOutput(
                    meal_name=m_type,
                    total_calories=round(m_cal, 1),
                    total_cost_vnd=round(m_cost, 0),
                    items=items_list,
                )
            )

        rounded_daily_cost = round(daily_cost, 0)
        day_extra = 0.0
        day_warning = None
        if budget > 0 and rounded_daily_cost > budget:
            day_extra = float(math.ceil(rounded_daily_cost - budget))
            is_floor_shortfall = daily_cal <= (min_calories_floor * 1.08)
            if is_floor_shortfall:
                day_warning = format_budget_warning(day_extra)
                has_floor_shortfall = True
            else:
                day_warning = format_swap_budget_warning(day_extra)
            days_over_budget += 1
            if day_extra > max_extra_budget:
                max_extra_budget = day_extra
        d_pro_pct, d_carb_pct, d_fat_pct, d_sat_pct, d_compliant = compute_macro_percentages(day_items)

        weekly_output.append(
            DailyMealPlan(
                day_of_week=day,
                daily_total_calories=round(daily_cal, 1),
                daily_total_cost=rounded_daily_cost,
                extra_budget_needed_vnd=day_extra,
                budget_warning=day_warning,
                meals=daily_meals,
                protein_pct=d_pro_pct,
                carbs_pct=d_carb_pct,
                fat_pct=d_fat_pct,
                saturated_fat_pct=d_sat_pct,
                is_nin_compliant=d_compliant,
            )
        )

    overall_warning = (
        (
            format_budget_warning(max_extra_budget)
            if has_floor_shortfall
            else format_swap_budget_warning(max_extra_budget)
        )
        if max_extra_budget > 0
        else None
    )
    w_pro_pct, w_carb_pct, w_fat_pct, w_sat_pct, w_compliant = compute_macro_percentages(all_plan_items)
    all_days_compliant = all(bool(d.is_nin_compliant) for d in weekly_output) and w_compliant

    num_days = len(weekly_output)
    if num_days > 0:
        avg_calories = round(sum(d.daily_total_calories for d in weekly_output) / num_days, 1)
        avg_protein = round(sum(i.protein_g for i in all_plan_items) / num_days, 1)
        avg_carbs = round(sum(i.carbs_g for i in all_plan_items) / num_days, 1)
        avg_fat = round(sum(i.fat_g for i in all_plan_items) / num_days, 1)
        avg_cost = round(sum(d.daily_total_cost for d in weekly_output) / num_days, 0)
    else:
        avg_calories = latest_plan.total_calories
        avg_protein = latest_plan.total_protein
        avg_carbs = latest_plan.total_carbs
        avg_fat = latest_plan.total_fat
        avg_cost = latest_plan.total_cost_vnd

    budget_remaining = round(budget - avg_cost, 0) if budget > 0 else 0.0

    return MealPlanResponse(
        total_calories=avg_calories,
        total_protein_g=avg_protein,
        total_carbs_g=avg_carbs,
        total_fat_g=avg_fat,
        total_cost_vnd=avg_cost,
        budget_remaining_vnd=budget_remaining,
        min_calories_floor=round(min_calories_floor, 1),
        extra_budget_needed_vnd=max_extra_budget,
        days_over_budget=days_over_budget,
        budget_warning=overall_warning,
        protein_pct=w_pro_pct,
        carbs_pct=w_carb_pct,
        fat_pct=w_fat_pct,
        saturated_fat_pct=w_sat_pct,
        is_nin_compliant=all_days_compliant,
        dietary_notes=build_dietary_notes(
            getattr(current_user, "fitness_goal", "maintain"),
            list(getattr(current_user, "medical_conditions", None) or []),
            target_calories=getattr(current_user, "target_calorie_kcal", None),
        ),
        weekly_plan=weekly_output,
    )


def _extract_day_and_meal_items(
    latest_plan: MealPlan,
    day_of_week: int,
    meal_type: str,
    target_food_id: int,
    food_name_map: Dict[int, str],
):
    day_items: List[SelectedFoodItem] = []
    meal_items: List[SelectedFoodItem] = []
    target_orm: MealPlanItem | None = None
    target_selected: SelectedFoodItem | None = None

    for item in latest_plan.items:
        if item.day_of_week != day_of_week:
            continue
        f_name = food_name_map.get(item.food_id, "Unknown")
        sel = SelectedFoodItem(
            food_id=item.food_id,
            name=f_name,
            grams=item.grams,
            unit_hint=build_unit_hint(f_name, item.grams),
            calories=item.calories,
            protein_g=item.protein_g,
            carbs_g=item.carbs_g,
            fat_g=item.fat_g,
            cost_vnd=item.cost_vnd,
        )
        day_items.append(sel)
        if item.meal_type == meal_type:
            meal_items.append(sel)
            if item.food_id == target_food_id and target_orm is None:
                target_orm = item
                target_selected = sel

    return day_items, meal_items, target_orm, target_selected


@router.post("/generate", response_model=MealPlanResponse)
def generate_meal_plan(
    payload: GeneratePlanRequest = Body(default_factory=GeneratePlanRequest),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Sinh thực đơn tối ưu mới theo số ngày yêu cầu (mặc định 7 ngày) và lưu vào DB."""
    min_calories_floor = _compute_user_min_calories_floor(current_user)
    req = MealPlanRequest(
        target_calories=float(current_user.target_calorie_kcal or 2000),
        target_protein_g=float(current_user.protein_g or 100),
        target_carbs_g=float(current_user.carb_g or 200),
        target_fat_g=float(current_user.fat_g or 50),
        max_budget_vnd=max(float(current_user.daily_budget_vnd or 100000), 1000.0),
        min_calories_floor=min_calories_floor,
        fitness_goal=current_user.fitness_goal or "maintain",
        medical_conditions=list(current_user.medical_conditions or []),
    )

    raw_foods = db.query(Food).all()
    if not raw_foods:
        raise HTTPException(
            status_code=404,
            detail="Kho thực phẩm rỗng. Vui lòng seed dữ liệu bảng foods trước.",
        )

    food_list = _serialize_food_db(raw_foods)

    try:
        plan_result = generate_optimal_meal_plan(
            request=req,
            food_db=food_list,
            days=payload.days,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    old_plan_ids = [
        pid
        for (pid,) in db.query(MealPlan.id)
        .filter(MealPlan.user_id == current_user.id)
        .all()
    ]
    if old_plan_ids:
        db.query(MealPlanItem).filter(
            MealPlanItem.plan_id.in_(old_plan_ids)
        ).delete(synchronize_session=False)
        db.query(MealPlan).filter(MealPlan.id.in_(old_plan_ids)).delete(
            synchronize_session=False
        )
    db.query(MealPlanItem).filter(
        ~MealPlanItem.plan_id.in_(db.query(MealPlan.id))
    ).delete(synchronize_session=False)
    db.flush()

    new_plan = MealPlan(
        user_id=current_user.id,
        generated_date=date.today(),
        total_calories=plan_result.total_calories,
        total_protein=plan_result.total_protein_g,
        total_carbs=plan_result.total_carbs_g,
        total_fat=plan_result.total_fat_g,
        total_cost_vnd=plan_result.total_cost_vnd,
    )
    db.add(new_plan)
    db.flush()

    for daily_plan in plan_result.weekly_plan:
        for meal in daily_plan.meals:
            for item in meal.items:
                db.add(
                    MealPlanItem(
                        plan_id=new_plan.id,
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

    db.commit()
    return plan_result


@router.get("/plan", response_model=MealPlanResponse)
def get_current_meal_plan(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy thực đơn gần nhất của người dùng."""
    latest_plan = (
        db.query(MealPlan)
        .filter(MealPlan.user_id == current_user.id)
        .order_by(MealPlan.created_at.desc(), MealPlan.id.desc())
        .first()
    )

    if not latest_plan:
        raise HTTPException(status_code=404, detail="Chưa có thực đơn nào.")

    return _build_meal_plan_response(latest_plan, current_user, db)


@router.get("/plan/swap-options", response_model=SwapFoodOptionsResponse)
def get_swap_food_options(
    day_of_week: int = Query(..., ge=1, le=7),
    meal_type: Literal["Bữa Sáng", "Bữa Trưa", "Bữa Tối"] = Query(...),
    food_id: int = Query(..., gt=0),
    limit: int = Query(default=5, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy danh sách thực phẩm cùng nhóm có thể swap, đảm bảo đạt sàn BMR & chuẩn NIN."""
    latest_plan = (
        db.query(MealPlan)
        .filter(MealPlan.user_id == current_user.id)
        .order_by(MealPlan.created_at.desc(), MealPlan.id.desc())
        .first()
    )
    if not latest_plan:
        raise HTTPException(status_code=404, detail="Chưa có thực đơn nào.")

    raw_foods = db.query(Food).all()
    if not raw_foods:
        raise HTTPException(status_code=404, detail="Kho thực phẩm rỗng.")

    food_list = _serialize_food_db(raw_foods)
    food_name_map = {f.id: f.name_vi for f in raw_foods}

    day_items, meal_items, target_orm, target_sel = _extract_day_and_meal_items(
        latest_plan, day_of_week, meal_type, food_id, food_name_map
    )
    if target_orm is None or target_sel is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy thực phẩm cần đổi trong bữa ăn này.")

    result = find_swap_candidates(
        food_db=food_list,
        day_items=day_items,
        meal_items=meal_items,
        old_item=target_sel,
        meal_type=meal_type,
        min_calories_floor=_compute_user_min_calories_floor(current_user),
        daily_budget_vnd=float(current_user.daily_budget_vnd or 0),
        fitness_goal=current_user.fitness_goal or "maintain",
        medical_conditions=list(current_user.medical_conditions or []),
        limit=limit,
    )

    return SwapFoodOptionsResponse(
        day_of_week=day_of_week,
        meal_type=meal_type,
        role=result["role"],
        role_label=result["role_label"],
        current_item=target_sel,
        candidates=[SwapFoodCandidateOut(**c) for c in result["candidates"]],
        evaluated_count=result["evaluated_count"],
        rejected_count=result["rejected_count"],
    )


@router.patch("/plan/swap-food", response_model=MealPlanResponse)
def swap_meal_plan_food(
    payload: SwapFoodRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Đổi riêng 1 thực phẩm trong bữa ăn đã chọn sang thực phẩm tương đương và lưu DB."""
    if payload.new_food_id == payload.old_food_id:
        raise HTTPException(
            status_code=400,
            detail="Thực phẩm mới phải khác thực phẩm hiện tại.",
        )

    latest_plan = (
        db.query(MealPlan)
        .filter(MealPlan.user_id == current_user.id)
        .order_by(MealPlan.created_at.desc(), MealPlan.id.desc())
        .first()
    )
    if not latest_plan:
        raise HTTPException(status_code=404, detail="Chưa có thực đơn nào để chỉnh sửa.")

    raw_foods = db.query(Food).all()
    if not raw_foods:
        raise HTTPException(status_code=404, detail="Kho thực phẩm rỗng.")

    food_list = _serialize_food_db(raw_foods)
    food_name_map = {f.id: f.name_vi for f in raw_foods}

    day_items, meal_items, target_orm, target_sel = _extract_day_and_meal_items(
        latest_plan, payload.day_of_week, payload.meal_type, payload.old_food_id, food_name_map
    )
    if target_orm is None or target_sel is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy thực phẩm cần đổi trong bữa ăn này.")

    try:
        chosen = validate_and_compute_swap(
            food_db=food_list,
            day_items=day_items,
            meal_items=meal_items,
            old_item=target_sel,
            new_food_id=payload.new_food_id,
            meal_type=payload.meal_type,
            min_calories_floor=_compute_user_min_calories_floor(current_user),
            daily_budget_vnd=float(current_user.daily_budget_vnd or 0),
            fitness_goal=current_user.fitness_goal or "maintain",
            medical_conditions=list(current_user.medical_conditions or []),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # Cập nhật đúng dòng MealPlanItem của bữa đang chọn
    target_orm.food_id = chosen["food_id"]
    target_orm.grams = chosen["grams"]
    target_orm.calories = chosen["calories"]
    target_orm.protein_g = chosen["protein_g"]
    target_orm.carbs_g = chosen["carbs_g"]
    target_orm.fat_g = chosen["fat_g"]
    target_orm.cost_vnd = chosen["cost_vnd"]

    # Tính lại trung bình ngày của toàn bộ MealPlan
    num_days = max(len({i.day_of_week for i in latest_plan.items}), 1)
    latest_plan.total_calories = round(sum(i.calories for i in latest_plan.items) / num_days, 1)
    latest_plan.total_protein = round(sum(i.protein_g for i in latest_plan.items) / num_days, 1)
    latest_plan.total_carbs = round(sum(i.carbs_g for i in latest_plan.items) / num_days, 1)
    latest_plan.total_fat = round(sum(i.fat_g for i in latest_plan.items) / num_days, 1)
    latest_plan.total_cost_vnd = round(sum(i.cost_vnd for i in latest_plan.items) / num_days, 0)

    db.commit()
    db.refresh(latest_plan)
    return _build_meal_plan_response(latest_plan, current_user, db)

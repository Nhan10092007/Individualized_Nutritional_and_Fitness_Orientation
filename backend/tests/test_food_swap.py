import json
from datetime import date

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.algorithms.food_swapper import find_swap_candidates
from app.algorithms.nutrition_calculator import generate_optimal_meal_plan
from app.config import BACKEND_DIR
from app.database import Base, get_db
from app.dependencies import get_current_user
from app.models.food import Food
from app.models.meal import MealPlan, MealPlanItem
from app.models.user import User
from app.routers import nutrition as nutrition_router
from app.schemas.nutrition import MealPlanRequest


def _load_curated_foods():
    return json.loads((BACKEND_DIR / "data" / "vietnam_foods_curated.json").read_text(encoding="utf-8"))


def _build_sqlite_swap_env(*, medical_conditions=None, fitness_goal="maintain", bmr_kcal=1650.0, target_cal=1900.0):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionTesting = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionTesting()

    user = User(
        email="swapper@example.com",
        hashed_password="pw",
        full_name="Swap Tester",
        gender="male",
        age=26,
        height_cm=173.0,
        weight_kg=72.0,
        bmr_kcal=bmr_kcal,
        target_calorie_kcal=target_cal,
        protein_g=120.0,
        carb_g=235.0,
        fat_g=52.0,
        daily_budget_vnd=90000.0,
        fitness_goal=fitness_goal,
        medical_conditions=medical_conditions or [],
    )
    db.add(user)
    db.flush()

    raw_foods = _load_curated_foods()
    for item in raw_foods:
        db.add(Food(**item))
    db.commit()

    app = FastAPI()
    app.include_router(nutrition_router.router)
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app, raise_server_exceptions=True), db, user


def test_swap_carb_rice_to_noodles_and_single_meal_independence():
    client, db, _ = _build_sqlite_swap_env()
    try:
        # 1. Sinh thực đơn 3 ngày
        gen_resp = client.post("/api/nutrition/generate", json={"days": 3})
        assert gen_resp.status_code == 200
        plan = gen_resp.json()

        day1 = plan["weekly_plan"][0]
        lunch = next(m for m in day1["meals"] if m["meal_name"] == "Bữa Trưa")
        dinner = next(m for m in day1["meals"] if m["meal_name"] == "Bữa Tối")

        # Lấy món tinh bột ở Bữa Trưa (vd Cơm trắng, Bánh phở, Bún, Mỳ sợi, Khoai...)
        carb_item = next(
            i
            for i in lunch["items"]
            if any(
                k in i["name"].lower()
                for k in ("cơm", "bún", "bánh phở", "mỳ sợi", "miến dong", "khoai", "ngô", "bắp", "bánh mì")
            )
        )
        dinner_food_ids_before = [i["food_id"] for i in dinner["items"]]

        # 2. Gọi GET /api/nutrition/plan/swap-options
        opt_resp = client.get(
            "/api/nutrition/plan/swap-options",
            params={
                "day_of_week": 1,
                "meal_type": "Bữa Trưa",
                "food_id": carb_item["food_id"],
                "limit": 5,
            },
        )
        assert opt_resp.status_code == 200
        opt_data = opt_resp.json()
        assert opt_data["role"] == "carb"
        assert len(opt_data["candidates"]) >= 1

        # Mọi ứng viên phải vượt sàn BMR và đạt chuẩn NIN
        for cand in opt_data["candidates"]:
            assert cand["projected_daily_calories"] >= 1649.5
            assert cand["is_nin_compliant"] is True
            assert cand["grams"] > 0

        # 3. Thực hiện PATCH /api/nutrition/plan/swap-food
        chosen = opt_data["candidates"][0]
        swap_resp = client.patch(
            "/api/nutrition/plan/swap-food",
            json={
                "day_of_week": 1,
                "meal_type": "Bữa Trưa",
                "old_food_id": carb_item["food_id"],
                "new_food_id": chosen["food_id"],
            },
        )
        assert swap_resp.status_code == 200
        updated_plan = swap_resp.json()

        updated_day1 = updated_plan["weekly_plan"][0]
        updated_lunch = next(m for m in updated_day1["meals"] if m["meal_name"] == "Bữa Trưa")
        updated_dinner = next(m for m in updated_day1["meals"] if m["meal_name"] == "Bữa Tối")

        # Bữa Trưa đã đổi sang món mới, Bữa Tối giữ nguyên (độc lập từng bữa)
        assert any(i["food_id"] == chosen["food_id"] for i in updated_lunch["items"])
        assert not any(i["food_id"] == carb_item["food_id"] for i in updated_lunch["items"])
        assert [i["food_id"] for i in updated_dinner["items"]] == dinner_food_ids_before

        # Toàn bộ ngày sau swap vẫn đạt sàn BMR & chuẩn NIN
        assert updated_day1["daily_total_calories"] >= 1649.5
        assert updated_day1["is_nin_compliant"] is True
    finally:
        db.close()


def test_swap_protein_respects_hypertension_and_rejects_cross_role():
    client, db, _ = _build_sqlite_swap_env(
        medical_conditions=["hypertension"],
        fitness_goal="fat_loss",
        bmr_kcal=1700.0,
        target_cal=1850.0,
    )
    try:
        gen_resp = client.post("/api/nutrition/generate", json={"days": 2})
        assert gen_resp.status_code == 200
        plan = gen_resp.json()

        lunch = next(m for m in plan["weekly_plan"][0]["meals"] if m["meal_name"] == "Bữa Trưa")
        # Chọn món đạm trong Bữa Trưa
        pro_item = max(lunch["items"], key=lambda x: x["protein_g"])

        opt_resp = client.get(
            "/api/nutrition/plan/swap-options",
            params={
                "day_of_week": 1,
                "meal_type": "Bữa Trưa",
                "food_id": pro_item["food_id"],
                "limit": 10,
            },
        )
        assert opt_resp.status_code == 200
        opt_data = opt_resp.json()
        assert opt_data["role"] == "protein"

        # Không chứa các món mỡ bão hòa cao bị cấm với huyết áp cao
        banned_kws = ("ba chỉ", "ba rọi", "sườn non", "cánh gà", "đùi gà góc tư", "heo xay", "bò xay")
        for cand in opt_data["candidates"]:
            assert not any(k in cand["name"].lower() for k in banned_kws)
            assert cand["projected_daily_calories"] >= 1699.5
            assert cand["is_nin_compliant"] is True
            assert cand["saturated_fat_pct"] < 10.0

        # Thử đổi chéo nhóm (đạm -> cơm trắng) phải bị từ chối 400
        rice = db.query(Food).filter(Food.name_vi.ilike("%Cơm trắng%")).first()
        bad_resp = client.patch(
            "/api/nutrition/plan/swap-food",
            json={
                "day_of_week": 1,
                "meal_type": "Bữa Trưa",
                "old_food_id": pro_item["food_id"],
                "new_food_id": rice.id,
            },
        )
        assert bad_resp.status_code == 400
    finally:
        db.close()


def test_find_swap_candidates_prioritizes_within_budget_but_keeps_premium():
    raw_foods = _load_curated_foods()
    food_db = [
        {
            "id": idx + 1,
            "name": f["name_vi"],
            "calories": float(f["calories_100g"]),
            "protein_g": float(f["protein_100g"]),
            "carbs_g": float(f["carbs_100g"]),
            "fat_g": float(f["fat_100g"]),
            "cost_per_100g": float(f["estimated_price_vnd"]),
        }
        for idx, f in enumerate(raw_foods)
    ]
    req = MealPlanRequest(
        target_calories=1900,
        target_protein_g=120,
        target_carbs_g=235,
        target_fat_g=52,
        max_budget_vnd=90000,
        min_calories_floor=1650,
        fitness_goal="maintain",
        medical_conditions=[],
    )
    plan = generate_optimal_meal_plan(request=req, food_db=food_db, days=1)
    day = plan.weekly_plan[0]
    day_items = [i for m in day.meals for i in m.items]
    lunch = next(m for m in day.meals if m.meal_name == "Bữa Trưa")
    pro_item = max(lunch.items, key=lambda x: x.protein_g)

    res = find_swap_candidates(
        food_db=food_db,
        day_items=day_items,
        meal_items=lunch.items,
        old_item=pro_item,
        meal_type="Bữa Trưa",
        min_calories_floor=1650,
        daily_budget_vnd=90000,
        fitness_goal="maintain",
        medical_conditions=[],
        limit=10,
    )
    assert len(res["candidates"]) >= 2
    # Các món trong ngân sách luôn xếp trước các món vượt ngân sách
    seen_over = False
    for c in res["candidates"]:
        if not c["within_budget"]:
            seen_over = True
        else:
            assert not seen_over, "Món trong ngân sách phải luôn xếp trước món vượt ngân sách"

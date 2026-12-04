from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.algorithms.food_swapper import find_swap_candidates
from app.algorithms.nutrition_calculator import generate_optimal_meal_plan
from app.database import Base, get_db
from app.dependencies import get_current_user
from app.models.exercise import Exercise
from app.models.food import Food
from app.models.meal import MealPlan, MealPlanItem
from app.models.user import User
from app.models.workout import WorkoutPlan
from app.routers import nutrition as nutrition_router
from app.routers import progress as progress_router
from app.routers import users as users_router
from app.schemas.nutrition import MealPlanRequest


SAMPLE_FOODS = [
    {"code": "F1", "name_vi": "Cơm trắng", "category": "Carb", "source": "VN_FCT", "calories_100g": 130.0, "protein_100g": 2.7, "carbs_100g": 28.0, "fat_100g": 0.3, "estimated_price_vnd": 3000.0},
    {"code": "F2", "name_vi": "Yến mạch cán dẹt", "category": "Carb", "source": "USDA", "calories_100g": 389.0, "protein_100g": 16.9, "carbs_100g": 66.3, "fat_100g": 6.9, "estimated_price_vnd": 9000.0},
    {"code": "F3", "name_vi": "Bánh mì nguyên cám", "category": "Carb", "source": "VN_FCT", "calories_100g": 247.0, "protein_100g": 13.0, "carbs_100g": 41.0, "fat_100g": 3.4, "estimated_price_vnd": 7000.0},
    {"code": "F4", "name_vi": "Khoai lang luộc", "category": "Carb", "source": "VN_FCT", "calories_100g": 86.0, "protein_100g": 1.6, "carbs_100g": 20.1, "fat_100g": 0.1, "estimated_price_vnd": 4500.0},
    {"code": "F5", "name_vi": "Ức gà phi lê", "category": "Protein", "source": "VN_FCT", "calories_100g": 165.0, "protein_100g": 31.0, "carbs_100g": 0.0, "fat_100g": 3.6, "estimated_price_vnd": 12000.0},
    {"code": "F6", "name_vi": "Thịt bò thăn", "category": "Protein", "source": "VN_FCT", "calories_100g": 250.0, "protein_100g": 26.0, "carbs_100g": 0.0, "fat_100g": 15.0, "estimated_price_vnd": 35000.0},
    {"code": "F7", "name_vi": "Cá hồi phi lê", "category": "Protein", "source": "USDA", "calories_100g": 208.0, "protein_100g": 20.0, "carbs_100g": 0.0, "fat_100g": 13.0, "estimated_price_vnd": 45000.0},
    {"code": "F8", "name_vi": "Trứng gà luộc", "category": "Protein", "source": "VN_FCT", "calories_100g": 155.0, "protein_100g": 13.0, "carbs_100g": 1.1, "fat_100g": 11.0, "estimated_price_vnd": 6000.0},
    {"code": "F9", "name_vi": "Đậu hũ non", "category": "Protein", "source": "VN_FCT", "calories_100g": 76.0, "protein_100g": 8.0, "carbs_100g": 1.9, "fat_100g": 4.8, "estimated_price_vnd": 4000.0},
    {"code": "F10", "name_vi": "Bông cải xanh", "category": "Veggie", "source": "VN_FCT", "calories_100g": 34.0, "protein_100g": 2.8, "carbs_100g": 7.0, "fat_100g": 0.4, "estimated_price_vnd": 6000.0},
    {"code": "F11", "name_vi": "Cải thìa luộc", "category": "Veggie", "source": "VN_FCT", "calories_100g": 13.0, "protein_100g": 1.5, "carbs_100g": 2.2, "fat_100g": 0.2, "estimated_price_vnd": 4000.0},
    {"code": "F12", "name_vi": "Dưa leo tươi", "category": "Veggie", "source": "VN_FCT", "calories_100g": 15.0, "protein_100g": 0.7, "carbs_100g": 3.6, "fat_100g": 0.1, "estimated_price_vnd": 3500.0},
    {"code": "F13", "name_vi": "Dầu ô-liu nguyên chất", "category": "Fat", "source": "USDA", "calories_100g": 884.0, "protein_100g": 0.0, "carbs_100g": 0.0, "fat_100g": 100.0, "estimated_price_vnd": 6000.0},
    {"code": "F14", "name_vi": "Hạt hạnh nhân", "category": "Fat", "source": "USDA", "calories_100g": 579.0, "protein_100g": 21.2, "carbs_100g": 21.6, "fat_100g": 49.9, "estimated_price_vnd": 25000.0},
]


def _snapshot_plan(db, user_id):
    plan = db.query(MealPlan).filter(MealPlan.user_id == user_id).first()
    if not plan:
        return None
    items = sorted(
        [
            (it.day_of_week, it.meal_type, it.food_id, it.grams, it.calories, it.cost_vnd)
            for it in plan.items
        ]
    )
    return {
        "total_calories": plan.total_calories,
        "total_cost_vnd": plan.total_cost_vnd,
        "items": items,
    }


def _daily_totals(db, user_id):
    plan = db.query(MealPlan).filter(MealPlan.user_id == user_id).first()
    by_day = {}
    for it in plan.items:
        d = by_day.setdefault(it.day_of_week, {"cal": 0.0, "cost": 0.0, "food_ids": []})
        d["cal"] += float(it.calories)
        d["cost"] += float(it.cost_vnd)
        d["food_ids"].append(it.food_id)
    return by_day


class TestPlanAdjusterBudgetAndGuards(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()

        self.foods = {}
        for row in SAMPLE_FOODS:
            food = Food(**row)
            self.db.add(food)
            self.db.flush()
            self.foods[row["name_vi"]] = food

        self.user = User(
            email="budget_guard@example.com",
            hashed_password="fake",
            full_name="Budget Test",
            gender="male",
            age=25,
            height_cm=170.0,
            weight_kg=65.0,
            bmi=22.5,
            ibw_kg=65.8,
            fitness_goal="maintain",
            fitness_level="beginner",
            available_days=["Mon", "Wed", "Fri"],
            session_duration_mins=45,
            bmr_kcal=1592.5,
            tdee_kcal=2468.4,
            target_calorie_kcal=2468.0,
            protein_g=123,
            carb_g=309,
            fat_g=82,
            daily_budget_vnd=150000.0,
            budget_tier="high",
            medical_conditions=[],
            banned_exercise_tags=[],
            onboarded_at=datetime.now(timezone.utc) - timedelta(days=10),
            created_at=datetime.now(timezone.utc) - timedelta(days=20),
        )
        self.db.add(self.user)
        self.db.flush()

        self.exercise = Exercise(
            category="Strength",
            name_vi="Đẩy ngực ngang tạ đòn",
            name_en="Barbell Bench Press",
            intensity_level="Vigorous",
            equipment="barbell",
            target_muscle="Chest",
        )
        self.db.add(self.exercise)
        self.db.flush()

        self.workout_plan = WorkoutPlan(
            user_id=self.user.id,
            split_type="Full Body",
            schedule_json=[
                {
                    "day": "Mon",
                    "session_name": "Full Body - Session 1",
                    "target_muscles": ["Chest"],
                    "exercises": [
                        {
                            "exercise_id": str(self.exercise.id),
                            "name": self.exercise.name_vi,
                            "target_muscle": "Chest",
                            "sets": 3,
                            "reps": 10,
                            "rep_min": 8,
                            "rep_max": 12,
                        }
                    ],
                }
            ],
        )
        self.db.add(self.workout_plan)
        self.db.commit()

        self.app = FastAPI()
        self.app.include_router(users_router.router)
        self.app.include_router(nutrition_router.router)
        self.app.include_router(progress_router.router)
        self.app.dependency_overrides[get_current_user] = lambda: self.user

        def _override_get_db():
            yield self.db

        self.app.dependency_overrides[get_db] = _override_get_db
        self.client = TestClient(self.app, raise_server_exceptions=True)

        self.base_onboarding_payload = {
            "gender": "male",
            "age": 25,
            "height_cm": 170.0,
            "weight_kg": 65.0,
            "fitness_goal": "maintain",
            "fitness_level": "beginner",
            "available_days": ["Mon", "Wed", "Fri"],
            "session_duration_mins": 45,
            "medical_conditions": [],
            "daily_budget_vnd": 150000.0,
        }

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def _seed_tight_budget_plan(self, daily_budget_vnd: float = 85000.0):
        """Tạo meal plan ngồi ngay sát ngân sách (<= 85k) nhưng thấp hơn target_calorie_kcal."""
        self.user.daily_budget_vnd = daily_budget_vnd
        self.db.commit()

        plan = MealPlan(
            user_id=self.user.id,
            generated_date=date.today(),
            total_calories=2214.1,
            total_protein=96.0,
            total_carbs=299.0,
            total_fat=66.0,
            total_cost_vnd=84400.0,
        )
        self.db.add(plan)
        self.db.flush()

        # 3 meals/day (~2214 kcal, ~84,400 VND <= 85,000 VND)
        day_entries = [
            ("Bữa Sáng", self.foods["Bánh mì nguyên cám"], 100.0),
            ("Bữa Sáng", self.foods["Trứng gà luộc"], 100.0),
            ("Bữa Sáng", self.foods["Dưa leo tươi"], 100.0),
            ("Bữa Sáng", self.foods["Dầu ô-liu nguyên chất"], 10.0),
            ("Bữa Trưa", self.foods["Cơm trắng"], 450.0),
            ("Bữa Trưa", self.foods["Thịt bò thăn"], 60.0),
            ("Bữa Trưa", self.foods["Bông cải xanh"], 100.0),
            ("Bữa Trưa", self.foods["Dầu ô-liu nguyên chất"], 15.0),
            ("Bữa Tối", self.foods["Cơm trắng"], 420.0),
            ("Bữa Tối", self.foods["Ức gà phi lê"], 70.0),
            ("Bữa Tối", self.foods["Cải thìa luộc"], 100.0),
            ("Bữa Tối", self.foods["Dầu ô-liu nguyên chất"], 15.0),
        ]
        for day in (1, 2):
            for meal_type, f, g in day_entries:
                factor = g / 100.0
                plan.items.append(
                    MealPlanItem(
                        food_id=f.id,
                        day_of_week=day,
                        meal_type=meal_type,
                        grams=g,
                        calories=round(f.calories_100g * factor, 1),
                        protein_g=round(f.protein_100g * factor, 1),
                        carbs_g=round(f.carbs_100g * factor, 1),
                        fat_g=round(f.fat_100g * factor, 1),
                        cost_vnd=round(f.estimated_price_vnd * factor, 0),
                    )
                )
        self.db.commit()

    def test_a_non_nutrition_profile_edit_keeps_meal_plan_untouched(self):
        self._seed_tight_budget_plan(daily_budget_vnd=85000.0)
        before = _snapshot_plan(self.db, self.user.id)

        payload = dict(self.base_onboarding_payload)
        payload["daily_budget_vnd"] = 85000.0
        payload["fitness_level"] = "advanced"
        payload["session_duration_mins"] = 90
        payload["available_days"] = ["Mon", "Tue", "Thu", "Sat"]  # 3 -> 4 days, same PAL 1.55

        res = self.client.post("/api/users/onboarding", json=payload)
        self.assertEqual(res.status_code, 200)

        after = _snapshot_plan(self.db, self.user.id)
        self.assertEqual(before, after)

    def test_b_progress_save_without_weight_change_keeps_meal_plan_untouched(self):
        self._seed_tight_budget_plan(daily_budget_vnd=85000.0)
        before = _snapshot_plan(self.db, self.user.id)

        today_str = date.today().isoformat()
        res = self.client.put(
            f"/api/progress/day/{today_str}",
            json={
                "session_index": 0,
                "body_weight_kg": 65.0,
                "exercises": [
                    {
                        "exercise_id": self.exercise.id,
                        "sets": [{"weight_kg": 50.0, "reps": 10}],
                    }
                ],
            },
        )
        self.assertEqual(res.status_code, 200)

        after = _snapshot_plan(self.db, self.user.id)
        self.assertEqual(before, after)

    def test_c_small_weight_increase_with_comfortable_budget_rescales_in_place(self):
        self.user.daily_budget_vnd = 250000.0
        self.db.commit()

        res_gen = self.client.post("/api/nutrition/generate", json={"days": 3})
        self.assertEqual(res_gen.status_code, 200)
        before_days = _daily_totals(self.db, self.user.id)
        before_food_sets = {d: sorted(v["food_ids"]) for d, v in before_days.items()}

        today_str = date.today().isoformat()
        res_upd = self.client.put(
            f"/api/progress/day/{today_str}",
            json={
                "session_index": 0,
                "body_weight_kg": 68.0,
                "exercises": [
                    {
                        "exercise_id": self.exercise.id,
                        "sets": [{"weight_kg": 50.0, "reps": 10}],
                    }
                ],
            },
        )
        self.assertEqual(res_upd.status_code, 200)

        after_days = _daily_totals(self.db, self.user.id)
        after_food_sets = {d: sorted(v["food_ids"]) for d, v in after_days.items()}
        self.assertEqual(before_food_sets, after_food_sets)
        for day_stat in after_days.values():
            self.assertLessEqual(round(day_stat["cost"], 0), self.user.daily_budget_vnd)

    def test_d_weight_jump_on_tight_budget_never_exceeds_budget(self):
        # Đặt kế hoạch chứa món đắt (Thịt bò thăn / Cá hồi) sát ngân sách 85k rồi tăng cân mạnh lên 85kg
        self._seed_tight_budget_plan(daily_budget_vnd=85000.0)
        payload = dict(self.base_onboarding_payload)
        payload["daily_budget_vnd"] = 85000.0
        payload["weight_kg"] = 85.0

        res = self.client.post("/api/users/onboarding", json=payload)
        self.assertEqual(res.status_code, 200)

        floor = max(1500.0, float(self.user.bmr_kcal or 0.0))
        after_days = _daily_totals(self.db, self.user.id)
        for day_stat in after_days.values():
            self.assertLessEqual(round(day_stat["cost"], 0), 85000.0)
            self.assertGreaterEqual(day_stat["cal"], floor - 5.0)

    def test_e_budget_goal_and_medical_changes_regenerate_compliant_plan(self):
        res_gen = self.client.post("/api/nutrition/generate", json={"days": 3})
        self.assertEqual(res_gen.status_code, 200)

        # 1) Giảm ngân sách từ 150k -> 80k và chuyển mục tiêu -> fat_loss + bệnh hypertension
        payload = dict(self.base_onboarding_payload)
        payload["daily_budget_vnd"] = 80000.0
        payload["fitness_goal"] = "fat_loss"
        payload["medical_conditions"] = ["hypertension"]

        res = self.client.post("/api/users/onboarding", json=payload)
        self.assertEqual(res.status_code, 200)

        res_plan = self.client.get("/api/nutrition/plan")
        self.assertEqual(res_plan.status_code, 200)
        plan_json = res_plan.json()
        self.assertEqual(len(plan_json["weekly_plan"]), 3)
        self.assertTrue(plan_json["is_nin_compliant"])
        self.assertTrue(any("Huyết áp cao" in note for note in plan_json["dietary_notes"]))
        for d in plan_json["weekly_plan"]:
            self.assertLessEqual(d["daily_total_cost"], 80000.0)
            self.assertTrue(d["is_nin_compliant"])
            for m in d["meals"]:
                for it in m["items"]:
                    if "trứng" in it["name"].lower():
                        self.assertLessEqual(it["grams"], 100.0)

    def test_f_manual_over_budget_swap_warning_and_preserved_on_weight_update(self):
        self.user.daily_budget_vnd = 85000.0
        self.db.commit()

        res_gen = self.client.post("/api/nutrition/generate", json={"days": 2})
        self.assertEqual(res_gen.status_code, 200)
        gen_plan = res_gen.json()
        day1 = next(d for d in gen_plan["weekly_plan"] if d["day_of_week"] == 1)

        chosen_swap = None
        for meal in day1["meals"]:
            for it in meal["items"]:
                opt_res = self.client.get(
                    "/api/nutrition/plan/swap-options",
                    params={
                        "day_of_week": 1,
                        "meal_type": meal["meal_name"],
                        "food_id": it["food_id"],
                        "limit": 20,
                    },
                )
                self.assertEqual(opt_res.status_code, 200)
                over_cand = next(
                    (c for c in opt_res.json()["candidates"] if not c["within_budget"]),
                    None,
                )
                if over_cand is not None:
                    chosen_swap = (meal["meal_name"], it["food_id"], over_cand)
                    break
            if chosen_swap is not None:
                break

        self.assertIsNotNone(chosen_swap)
        meal_name, old_food_id, over_cand = chosen_swap
        new_food_id = over_cand["food_id"]

        res_swap = self.client.patch(
            "/api/nutrition/plan/swap-food",
            json={
                "day_of_week": 1,
                "meal_type": meal_name,
                "old_food_id": old_food_id,
                "new_food_id": new_food_id,
            },
        )
        self.assertEqual(res_swap.status_code, 200)
        swapped_plan = res_swap.json()
        self.assertGreaterEqual(swapped_plan["days_over_budget"], 1)
        self.assertIsNotNone(swapped_plan["budget_warning"])
        self.assertNotIn("đủ lượng calories", swapped_plan["budget_warning"])
        self.assertIn("vượt ngân sách", swapped_plan["budget_warning"])

        day1_before = next(d for d in swapped_plan["weekly_plan"] if d["day_of_week"] == 1)
        orig_day1_cost = day1_before["daily_total_cost"]

        today_str = date.today().isoformat()
        res_wt = self.client.put(
            f"/api/progress/day/{today_str}",
            json={
                "session_index": 0,
                "body_weight_kg": 67.0,
                "exercises": [],
            },
        )
        self.assertEqual(res_wt.status_code, 200)

        after_days = _daily_totals(self.db, self.user.id)
        self.assertIn(new_food_id, after_days[1]["food_ids"])
        self.assertLessEqual(round(after_days[1]["cost"], 0), orig_day1_cost)

    def test_g_high_calorie_plan_has_zero_swap_dead_ends_with_curated_foods(self):
        curated_path = Path(__file__).resolve().parents[1] / "data" / "vietnam_foods_curated.json"
        with curated_path.open(encoding="utf-8") as f:
            raw = json.load(f)
        food_db = [
            {
                "id": idx + 1,
                "name": r["name_vi"],
                "calories": float(r["calories_100g"]),
                "protein_g": float(r["protein_100g"]),
                "carbs_g": float(r["carbs_100g"]),
                "fat_g": float(r["fat_100g"]),
                "cost_per_100g": float(r["estimated_price_vnd"]),
            }
            for idx, r in enumerate(raw)
        ]
        req = MealPlanRequest(
            target_calories=3222.0,
            target_protein_g=242.0,
            target_carbs_g=362.0,
            target_fat_g=90.0,
            max_budget_vnd=80000.0,
            min_calories_floor=1694.0,
            fitness_goal="muscle_gain",
            medical_conditions=[],
        )
        res = generate_optimal_meal_plan(req, food_db, days=3, seed=42)
        for d in res.weekly_plan:
            day_items = [it for m in d.meals for it in m.items]
            for m in d.meals:
                for it in m.items:
                    sw = find_swap_candidates(
                        food_db=food_db,
                        day_items=day_items,
                        meal_items=m.items,
                        old_item=it,
                        meal_type=m.meal_name,
                        min_calories_floor=1694.0,
                        daily_budget_vnd=80000.0,
                        fitness_goal="muscle_gain",
                        medical_conditions=[],
                        limit=5,
                    )
                    self.assertGreater(
                        len(sw["candidates"]),
                        0,
                        msg=f"Day {d.day_of_week} {m.meal_name} {it.name} had 0 swap candidates",
                    )

    def test_h_high_tdee_profile_has_snack_note_and_preserves_plan_on_small_weight_edit(self):
        payload = dict(self.base_onboarding_payload)
        payload["age"] = 22
        payload["height_cm"] = 185.0
        payload["weight_kg"] = 95.0
        payload["fitness_goal"] = "muscle_gain"
        payload["available_days"] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        payload["daily_budget_vnd"] = 200000.0

        res_onb = self.client.post("/api/users/onboarding", json=payload)
        self.assertEqual(res_onb.status_code, 200)
        self.assertGreater(self.user.target_calorie_kcal, 3500.0)

        res_gen = self.client.post("/api/nutrition/generate", json={"days": 3})
        self.assertEqual(res_gen.status_code, 200)
        plan_json = res_gen.json()
        self.assertTrue(any("3.500 kcal" in note for note in plan_json["dietary_notes"]))

        before_days = _daily_totals(self.db, self.user.id)
        before_food_sets = {d: sorted(v["food_ids"]) for d, v in before_days.items()}

        today_str = date.today().isoformat()
        res_wt = self.client.put(
            f"/api/progress/day/{today_str}",
            json={
                "session_index": 0,
                "body_weight_kg": 96.0,
                "exercises": [],
            },
        )
        self.assertEqual(res_wt.status_code, 200)

        after_days = _daily_totals(self.db, self.user.id)
        after_food_sets = {d: sorted(v["food_ids"]) for d, v in after_days.items()}
        self.assertEqual(before_food_sets, after_food_sets)

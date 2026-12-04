import json
from pathlib import Path
import unittest

from app.algorithms.food_swapper import detect_food_role, find_swap_candidates
from app.algorithms.nutrition_calculator import (
    CARB_CORE_KEYWORDS,
    EXCLUDED_FOOD_KEYWORDS,
    NOODLE_CARB_KEYWORDS,
    OLIVE_OIL_KEYWORDS,
    PHO_CARB_KEYWORDS,
    PHO_PRO_KEYWORDS,
    SIDE_CORE_KEYWORDS,
    SIDE_SWEET_KEYWORDS,
    SWAP_ONLY_CARB_KEYWORDS,
    SWAP_ONLY_FAT_KEYWORDS,
    SWAP_ONLY_SIDE_KEYWORDS,
    SWAP_ONLY_VEGGIE_KEYWORDS,
    _matches_any,
    categorize_foods_by_macro,
    generate_optimal_meal_plan,
    get_side_subgroup,
    is_whole_egg,
)
from app.schemas.nutrition import MealPlanRequest


def _load_curated_food_db():
    curated_path = Path(__file__).resolve().parents[1] / "data" / "vietnam_foods_curated.json"
    raw = json.loads(curated_path.read_text(encoding="utf-8"))
    return [
        {
            "id": idx + 1,
            "name": row["name_vi"],
            "calories": float(row["calories_100g"]),
            "protein_g": float(row["protein_100g"]),
            "carbs_g": float(row["carbs_100g"]),
            "fat_g": float(row["fat_100g"]),
            "cost_per_100g": float(row["estimated_price_vnd"]),
        }
        for idx, row in enumerate(raw)
    ]


class TestCuratedFoodsExpansion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.food_db = _load_curated_food_db()
        cls.cats = categorize_foods_by_macro(cls.food_db)

    def test_1_excludes_raw_flours_seasonings_drinks_and_after_chocolate(self):
        all_mapped = {
            f["name"]
            for lst in self.cats.values()
            for f in lst
        }
        total_mapped = sum(len(v) for v in self.cats.values())
        self.assertGreaterEqual(total_mapped, 100)
        for role in ("protein", "carb", "fat", "veggie", "side"):
            self.assertGreater(len(self.cats[role]), 0)

        must_be_excluded = [
            "Gạo tẻ máy (gạo trắng)",
            "Bột mì đa dụng",
            "Mỡ lợn nước",
            "Bơ thực vật (Margarine)",
            "Chanh tươi",
            "Ngao biển trắng",
            "Lòng đỏ trứng vịt",
            "Bột cà ri",
            "Nước mắm cá đặc biệt",
            "Bia nhẹ (4.5% cồn)",
            "Rượu vang đỏ",
        ]
        for excluded_name in must_be_excluded:
            self.assertNotIn(excluded_name, all_mapped)

        # Đồ uống chỉ giữ Sữa đậu nành nguyên chất
        self.assertIn("Sữa đậu nành nguyên chất", all_mapped)
        # Mục cuối cùng #171 được phép
        self.assertIn("Sô cô la thanh", all_mapped)

    def test_2_swap_only_tubers_in_swap_options_never_auto_generated(self):
        swap_only_names = {c["name"] for c in self.cats["carb"] if _matches_any(c["name"], SWAP_ONLY_CARB_KEYWORDS)}
        self.assertGreaterEqual(len(swap_only_names), 5)

        req = MealPlanRequest(
            target_calories=2400.0,
            target_protein_g=140.0,
            target_carbs_g=300.0,
            target_fat_g=70.0,
            max_budget_vnd=150000.0,
            min_calories_floor=1600.0,
            fitness_goal="maintain",
            medical_conditions=[],
        )
        plan = generate_optimal_meal_plan(req, self.food_db, days=7, seed=42)
        auto_item_names = {
            it.name for d in plan.weekly_plan for m in d.meals for it in m.items
        }
        for name in auto_item_names:
            self.assertFalse(
                _matches_any(name, SWAP_ONLY_CARB_KEYWORDS),
                msg=f"Auto-generated plan should not pick swap-only tuber: {name}",
            )

        # Kiểm tra Swap carb vẫn tìm được các củ ít phổ biến khi limit lớn
        day1 = plan.weekly_plan[0]
        day_items = [it for m in day1.meals for it in m.items]
        lunch = next(m for m in day1.meals if m.meal_name == "Bữa Trưa")
        carb_item = next(
            it for it in lunch.items if detect_food_role(it.food_id, self.cats) == "carb"
        )
        sw = find_swap_candidates(
            food_db=self.food_db,
            day_items=day_items,
            meal_items=lunch.items,
            old_item=carb_item,
            meal_type="Bữa Trưa",
            min_calories_floor=1600.0,
            daily_budget_vnd=150000.0,
            fitness_goal="maintain",
            medical_conditions=[],
            limit=50,
        )
        cand_names = {c["name"] for c in sw["candidates"]}
        self.assertTrue(any(_matches_any(n, SWAP_ONLY_CARB_KEYWORDS) for n in cand_names))

    def test_3_fat_loss_and_hypertension_ban_sweets_duck_gio_fried_tofu_balut_cheese(self):
        banned_hypertension = (
            SIDE_SWEET_KEYWORDS
            + ("sữa đặc", "sữa chua có đường", "thịt vịt", "giò lụa", "chả lụa", "đậu hũ chiên", "trứng vịt lộn", "trứng cá", "phô mai")
        )
        for goal, conds in [("fat_loss", []), ("maintain", ["hypertension"]), ("fat_loss", ["hypertension"])]:
            req = MealPlanRequest(
                target_calories=1800.0,
                target_protein_g=130.0,
                target_carbs_g=215.0,
                target_fat_g=48.0,
                max_budget_vnd=150000.0,
                min_calories_floor=1500.0,
                fitness_goal=goal,
                medical_conditions=conds,
            )
            plan = generate_optimal_meal_plan(req, self.food_db, days=7, seed=7)
            self.assertTrue(plan.is_nin_compliant)
            for d in plan.weekly_plan:
                for m in d.meals:
                    for it in m.items:
                        low = it.name.lower()
                        if "hypertension" in conds:
                            self.assertFalse(
                                _matches_any(low, banned_hypertension),
                                msg=f"Hypertension plan included banned food {it.name}",
                            )
                        else:
                            self.assertFalse(
                                _matches_any(low, SIDE_SWEET_KEYWORDS + ("sữa đặc", "sữa chua có đường", "thịt vịt", "giò lụa", "đậu hũ chiên")),
                                msg=f"Fat loss plan included banned food {it.name}",
                            )

    def test_4_lunch_dinner_cooked_parity_dessert_max_one_and_side_swap_subgroup_order(self):
        req = MealPlanRequest(
            target_calories=2900.0,
            target_protein_g=190.0,
            target_carbs_g=350.0,
            target_fat_g=80.0,
            max_budget_vnd=200000.0,
            min_calories_floor=1700.0,
            fitness_goal="muscle_gain",
            medical_conditions=[],
        )
        plan = generate_optimal_meal_plan(req, self.food_db, days=7, seed=11)
        sweet_days = 0
        for d in plan.weekly_plan:
            lunch = next(m for m in d.meals if m.meal_name == "Bữa Trưa")
            dinner = next(m for m in d.meals if m.meal_name == "Bữa Tối")

            l_cooked = sorted(it.food_id for it in lunch.items if detect_food_role(it.food_id, self.cats) != "side")
            d_cooked = sorted(it.food_id for it in dinner.items if detect_food_role(it.food_id, self.cats) != "side")
            self.assertEqual(l_cooked, d_cooked)

            l_sides = [it for it in lunch.items if detect_food_role(it.food_id, self.cats) == "side"]
            d_sides = [it for it in dinner.items if detect_food_role(it.food_id, self.cats) == "side"]
            self.assertLessEqual(len(l_sides) + len(d_sides), 1)

            day_items = [it for m in d.meals for it in m.items]
            if any(_matches_any(it.name, SIDE_SWEET_KEYWORDS) for it in day_items):
                sweet_days += 1
                for it in day_items:
                    if _matches_any(it.name, SIDE_SWEET_KEYWORDS):
                        self.assertGreaterEqual(it.grams, 20.0)
                        self.assertLessEqual(it.grams, 35.0)
        self.assertLessEqual(sweet_days, 2)

        # Kiểm tra xếp hạng phân nhóm con trong Swap A6 cho vai trò side
        dairy_day = next(
            (
                (d, m, it)
                for d in plan.weekly_plan
                for m in d.meals
                for it in m.items
                if detect_food_role(it.food_id, self.cats) == "side" and get_side_subgroup(it.name) == "dairy"
            ),
            None,
        )
        if dairy_day is not None:
            d, m, old_milk = dairy_day
            day_items = [it for meal in d.meals for it in meal.items]
            sw = find_swap_candidates(
                food_db=self.food_db,
                day_items=day_items,
                meal_items=m.items,
                old_item=old_milk,
                meal_type=m.meal_name,
                min_calories_floor=1700.0,
                daily_budget_vnd=200000.0,
                fitness_goal="muscle_gain",
                medical_conditions=[],
                limit=8,
            )
            self.assertEqual(sw["role"], "side")
            self.assertGreater(len(sw["candidates"]), 0)
            self.assertEqual(get_side_subgroup(sw["candidates"][0]["name"]), "dairy")

    def test_5_whole_egg_rounding_for_chicken_duck_and_quail(self):
        req = MealPlanRequest(
            target_calories=2400.0,
            target_protein_g=140.0,
            target_carbs_g=300.0,
            target_fat_g=70.0,
            max_budget_vnd=150000.0,
            min_calories_floor=1600.0,
            fitness_goal="maintain",
            medical_conditions=[],
        )
        for seed in (1, 2, 3, 4, 5):
            plan = generate_optimal_meal_plan(req, self.food_db, days=7, seed=seed)
            for d in plan.weekly_plan:
                for m in d.meals:
                    for it in m.items:
                        low = it.name.lower()
                        if is_whole_egg(low):
                            if "trứng vịt" in low:
                                self.assertEqual(int(round(it.grams)) % 70, 0)
                            elif "trứng chim cút" in low:
                                self.assertEqual(int(round(it.grams)) % 10, 0)
                            else:
                                self.assertEqual(int(round(it.grams)) % 50, 0)

    def test_6_weekly_pantry_and_real_life_vietnamese_pairing(self):
        swap_only_all = (
            SWAP_ONLY_VEGGIE_KEYWORDS
            + SWAP_ONLY_FAT_KEYWORDS
            + SWAP_ONLY_SIDE_KEYWORDS
        )
        configs = [
            (2400.0, 140.0, 300.0, 70.0, 100000.0, 1600.0, "maintain", []),
            (3200.0, 220.0, 360.0, 88.0, 200000.0, 1750.0, "muscle_gain", []),
            (1600.0, 130.0, 180.0, 38.0, 80000.0, 1500.0, "fat_loss", []),
        ]
        for cal, p, c, f_g, budget, floor, goal, conds in configs:
            for seed in (17, 42):
                req = MealPlanRequest(
                    target_calories=cal,
                    target_protein_g=p,
                    target_carbs_g=c,
                    target_fat_g=f_g,
                    max_budget_vnd=budget,
                    min_calories_floor=floor,
                    fitness_goal=goal,
                    medical_conditions=conds,
                )
                plan = generate_optimal_meal_plan(req, self.food_db, days=7, seed=seed)
                self.assertTrue(plan.is_nin_compliant)

                week_oils = set()
                week_milks = set()
                week_yogurts = set()
                week_fruits_seq = []

                for d in plan.weekly_plan:
                    day_fruits = set()
                    for m in d.meals:
                        meal_names = [it.name.lower() for it in m.items]
                        for it in m.items:
                            low = it.name.lower()
                            role = detect_food_role(it.food_id, self.cats)

                            # Không tự sinh Hành tây tươi, Sữa đặc, Dầu hạt bông, Sữa dê
                            self.assertFalse(
                                _matches_any(low, swap_only_all),
                                msg=f"Auto plan included swap-only item: {it.name}",
                            )
                            if m.meal_name == "Bữa Sáng":
                                self.assertNotIn("trứng cá", low)

                            if role == "fat" and _matches_any(low, OLIVE_OIL_KEYWORDS):
                                week_oils.add(it.food_id)
                            elif role == "side":
                                sg = get_side_subgroup(low)
                                if sg == "dairy":
                                    if "sữa chua" in low:
                                        week_yogurts.add(it.food_id)
                                    else:
                                        week_milks.add(it.food_id)
                                elif sg == "fruit":
                                    day_fruits.add(it.food_id)
                                    week_fruits_seq.append(it.food_id)

                        # Tối đa 1 loại trái cây mỗi ngày, không uống sữa cùng Bún/Phở/Mỳ/Miến
                        if m.meal_name == "Bữa Sáng" and any(_matches_any(n, NOODLE_CARB_KEYWORDS) for n in meal_names):
                            for it in m.items:
                                if detect_food_role(it.food_id, self.cats) == "side" and get_side_subgroup(it.name) == "dairy":
                                    self.assertIn("sữa chua", it.name.lower())

                        # Bánh phở chỉ đi với bò / gà
                        if any(_matches_any(n, PHO_CARB_KEYWORDS) for n in meal_names):
                            has_pho_pro = any(
                                detect_food_role(it.food_id, self.cats) == "protein"
                                and _matches_any(it.name, PHO_PRO_KEYWORDS)
                                for it in m.items
                            )
                            self.assertTrue(has_pho_pro, msg=f"Pho paired with unexpected protein in {meal_names}")

                    self.assertLessEqual(len(day_fruits), 1)

                # Giỏ đi chợ tuần: <= 1 chai dầu ăn, <= 1 sữa uống, <= 1 sữa chua, <= 2 trái cây liên tiếp
                self.assertLessEqual(len(week_oils), 1)
                self.assertLessEqual(len(week_milks), 1)
                self.assertLessEqual(len(week_yogurts), 1)
                self.assertLessEqual(len(set(week_fruits_seq)), 2)
                transitions = sum(
                    1 for idx in range(1, len(week_fruits_seq)) if week_fruits_seq[idx] != week_fruits_seq[idx - 1]
                )
                self.assertLessEqual(transitions, 1)

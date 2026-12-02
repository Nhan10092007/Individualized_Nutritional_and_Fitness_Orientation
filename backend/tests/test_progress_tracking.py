"""
Unit & Integration tests cho tính năng Tiến độ tập luyện:
- Đánh giá thông báo Rep Max / Rep Min (3 trạng thái: increase_weight, decrease_weight, encourage)
- Đọc rep_min / rep_max từ lịch tập (ưu tiên trường sẵn có, fallback khi chưa có)
- Auto-Carryover (previous_sets từ buổi tập gần nhất trước đó)
- Session Summary (2 KPI: Bài tập hoàn thành, Tổng hiệp đã tập + Khối Kỷ lục mới PR)
"""

import unittest
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.algorithms.progression_advisor import (
    build_session_summary,
    evaluate_exercise_rep_notice,
    resolve_rep_bounds,
)
from app.database import Base
from app.models.exercise import Exercise
from app.models.user import User
from app.models.workout import WorkoutPlan
from app.routers.progress import (
    delete_progress_sessions,
    get_day_progress,
    get_exercise_progress,
    get_logged_exercises,
    get_weekly_summary,
    save_day_progress,
)
from app.schemas.progress import (
    DeleteSessionsRequest,
    ExerciseSetsInput,
    SaveDayProgressRequest,
    SetInput,
)


class TestProgressionAdvisor(unittest.TestCase):
    def test_resolve_rep_bounds_prefers_explicit_fields(self):
        self.assertEqual(
            resolve_rep_bounds({"rep_min": 8, "rep_max": 12}, planned_reps=10),
            (8, 12),
        )
        self.assertEqual(
            resolve_rep_bounds({"rep_min": 5, "rep_max": 8}, planned_reps=12),
            (5, 8),
        )

    def test_resolve_rep_bounds_fallback_when_missing(self):
        self.assertEqual(resolve_rep_bounds({}, planned_reps=10), (8, 12))
        self.assertEqual(resolve_rep_bounds({}, planned_reps=8), (6, 10))

    def test_notice_increase_weight_when_all_sets_at_or_above_max(self):
        sets = [
            {"weight_kg": 40, "reps": 12},
            {"weight_kg": 40, "reps": 13},
            {"weight_kg": 40, "reps": 12},
        ]
        res = evaluate_exercise_rep_notice(sets, rep_min=8, rep_max=12, equipment="barbell")
        self.assertIsNotNone(res)
        self.assertEqual(res["status"], "increase_weight")
        self.assertEqual(res["tone"], "success")
        self.assertIn("tăng", res["message"].lower())

    def test_notice_increase_bodyweight_when_no_weight(self):
        sets = [{"weight_kg": 0, "reps": 15}, {"weight_kg": 0, "reps": 15}]
        res = evaluate_exercise_rep_notice(sets, rep_min=10, rep_max=15, equipment="body only")
        self.assertIsNotNone(res)
        self.assertEqual(res["status"], "increase_weight")
        self.assertIn("nâng độ khó", res["message"].lower())

    def test_notice_decrease_weight_when_all_sets_at_or_below_min(self):
        sets = [
            {"weight_kg": 50, "reps": 6},
            {"weight_kg": 50, "reps": 8},
        ]
        res = evaluate_exercise_rep_notice(sets, rep_min=8, rep_max=12, equipment="dumbbell")
        self.assertIsNotNone(res)
        self.assertEqual(res["status"], "decrease_weight")
        self.assertEqual(res["tone"], "warning")
        self.assertIn("giảm", res["message"].lower())

    def test_notice_encourage_when_in_between_or_mixed(self):
        in_between = [
            {"weight_kg": 40, "reps": 10},
            {"weight_kg": 40, "reps": 10},
        ]
        res1 = evaluate_exercise_rep_notice(in_between, rep_min=8, rep_max=12, equipment="barbell")
        self.assertIsNotNone(res1)
        self.assertEqual(res1["status"], "encourage")
        self.assertEqual(res1["tone"], "info")

        mixed = [
            {"weight_kg": 40, "reps": 12},
            {"weight_kg": 40, "reps": 9},
        ]
        res2 = evaluate_exercise_rep_notice(mixed, rep_min=8, rep_max=12, equipment="barbell")
        self.assertIsNotNone(res2)
        self.assertEqual(res2["status"], "encourage")

    def test_notice_none_when_incomplete_sets(self):
        # Bài yêu cầu 3 set nhưng mới nhập 1 hoặc 2 set -> không hiện thông báo
        one_set = [{"weight_kg": 0, "reps": 13}]
        self.assertIsNone(
            evaluate_exercise_rep_notice(one_set, rep_min=4, rep_max=8, required_sets=3)
        )
        two_sets = [{"weight_kg": 40, "reps": 12}, {"weight_kg": 40, "reps": 12}]
        self.assertIsNone(
            evaluate_exercise_rep_notice(two_sets, rep_min=8, rep_max=12, required_sets=3)
        )

    def test_notice_none_when_no_valid_sets(self):
        self.assertIsNone(evaluate_exercise_rep_notice([], rep_min=8, rep_max=12))
        self.assertIsNone(
            evaluate_exercise_rep_notice([{"weight_kg": 20, "reps": 0}], rep_min=8, rep_max=12)
        )


class TestProgressCarryoverAndSummary(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()

        self.user = User(
            email="test_progress@example.com",
            hashed_password="fake",
            full_name="Test User",
            fitness_goal="general_fitness",
            fitness_level="beginner",
            created_at=datetime.now(timezone.utc) - timedelta(days=30),
        )
        self.db.add(self.user)
        self.db.flush()

        self.ex1 = Exercise(
            category="Strength",
            name_vi="Đẩy ngực ngang tạ đòn",
            name_en="Barbell Bench Press",
            intensity_level="Vigorous",
            equipment="barbell",
            target_muscle="Chest",
        )
        self.ex2 = Exercise(
            category="Strength",
            name_vi="Hít đất tiêu chuẩn",
            name_en="Pushups",
            intensity_level="Moderate",
            equipment="body only",
            target_muscle="Chest",
        )
        self.db.add_all([self.ex1, self.ex2])
        self.db.flush()

        self.plan = WorkoutPlan(
            user_id=self.user.id,
            split_type="Full Body",
            schedule_json=[
                {
                    "day": "Mon",
                    "session_name": "Full Body - Session 1",
                    "target_muscles": ["Chest"],
                    "exercises": [
                        {
                            "exercise_id": str(self.ex1.id),
                            "name": self.ex1.name_vi,
                            "target_muscle": "Chest",
                            "sets": 3,
                            "reps": 10,
                            "rep_min": 8,
                            "rep_max": 12,
                        },
                        {
                            "exercise_id": str(self.ex2.id),
                            "name": self.ex2.name_vi,
                            "target_muscle": "Chest",
                            "sets": 2,
                            "reps": 10,
                            "rep_min": 8,
                            "rep_max": 12,
                        },
                    ],
                }
            ],
        )
        self.db.add(self.plan)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_carryover_previous_sets_and_new_pr_summary(self):
        day1 = date.today() - timedelta(days=2)
        day2 = date.today()

        # Ngày 1: lưu ex1 đạt Max (12, 12, 12 @ 40kg), bỏ qua ex2
        res1 = save_day_progress(
            logged_date=day1,
            payload=SaveDayProgressRequest(
                session_index=0,
                exercises=[
                    ExerciseSetsInput(
                        exercise_id=self.ex1.id,
                        sets=[
                            SetInput(weight_kg=40.0, reps=12),
                            SetInput(weight_kg=40.0, reps=12),
                            SetInput(weight_kg=40.0, reps=12),
                        ],
                    )
                ],
            ),
            current_user=self.user,
            db=self.db,
        )

        self.assertTrue(res1["is_saved"])
        self.assertEqual(res1["session_summary"]["completed_exercises"], 1)
        self.assertEqual(res1["session_summary"]["planned_exercises"], 2)
        self.assertEqual(res1["session_summary"]["total_sets_completed"], 3)
        self.assertEqual(res1["session_summary"]["total_sets_planned"], 5)
        self.assertEqual(len(res1["session_summary"]["new_prs"]), 1)
        self.assertTrue(res1["session_summary"]["new_prs"][0]["is_first_record"])
        self.assertEqual(res1["exercises"][0]["rep_notice"]["status"], "increase_weight")

        # Ngày 2 (chưa lưu): kiểm tra previous_sets tự lấy từ Ngày 1 cho ex1, còn ex2 rỗng (fallback planned_reps)
        day2_get = get_day_progress(
            logged_date=day2,
            session_index=0,
            current_user=self.user,
            db=self.db,
        )
        self.assertFalse(day2_get["is_saved"])
        ex1_day2 = day2_get["exercises"][0]
        ex2_day2 = day2_get["exercises"][1]
        self.assertEqual(ex1_day2["previous_logged_date"], day1.isoformat())
        self.assertEqual(len(ex1_day2["previous_sets"]), 3)
        self.assertEqual(ex1_day2["previous_sets"][0]["weight_kg"], 40.0)
        self.assertEqual(ex1_day2["previous_sets"][0]["reps"], 12)
        self.assertEqual(ex2_day2["previous_sets"], [])
        self.assertEqual(ex2_day2["planned_reps"], 10)

        # Ngày 2 (lưu): tăng tạ lên 45kg cho ex1 (8, 8, 8 -> chạm Min) và tập ex2 (10, 10 -> Encourage)
        res2 = save_day_progress(
            logged_date=day2,
            payload=SaveDayProgressRequest(
                session_index=0,
                exercises=[
                    ExerciseSetsInput(
                        exercise_id=self.ex1.id,
                        sets=[
                            SetInput(weight_kg=45.0, reps=8),
                            SetInput(weight_kg=45.0, reps=8),
                            SetInput(weight_kg=45.0, reps=8),
                        ],
                    ),
                    ExerciseSetsInput(
                        exercise_id=self.ex2.id,
                        sets=[
                            SetInput(weight_kg=0.0, reps=10),
                            SetInput(weight_kg=0.0, reps=10),
                        ],
                    ),
                ],
            ),
            current_user=self.user,
            db=self.db,
        )

        summary2 = res2["session_summary"]
        self.assertEqual(summary2["completed_exercises"], 2)
        self.assertEqual(summary2["completion_pct"], 100.0)
        self.assertEqual(summary2["total_sets_completed"], 5)
        self.assertEqual(len(summary2["new_prs"]), 1)
        self.assertFalse(summary2["new_prs"][0]["is_first_record"])
        self.assertEqual(summary2["new_prs"][0]["previous_max_weight_kg"], 40.0)
        self.assertEqual(summary2["new_prs"][0]["new_max_weight_kg"], 45.0)
        self.assertEqual(res2["exercises"][0]["rep_notice"]["status"], "decrease_weight")
        self.assertEqual(res2["exercises"][1]["rep_notice"]["status"], "encourage")
        self.assertEqual(len(summary2["rep_progressions"]), 2)
        self.assertEqual(summary2["rep_progressions"][0]["prev_avg_reps"], 12.0)
        self.assertEqual(summary2["rep_progressions"][0]["today_avg_reps"], 8.0)

        # Kiểm tra lưu trữ gom nhóm theo ngày (mới nhất lên đầu)
        archive = get_logged_exercises(current_user=self.user, db=self.db)
        self.assertEqual(archive["total_days"], 2)
        self.assertEqual(archive["sessions_by_date"][0]["logged_date"], day2.isoformat())
        self.assertEqual(len(archive["sessions_by_date"][0]["exercises"]), 2)
        self.assertEqual(archive["sessions_by_date"][1]["logged_date"], day1.isoformat())
        self.assertEqual(len(archive["sessions_by_date"][1]["exercises"]), 1)

        # Kiểm tra thống kê tuần theo set & tuân thủ kế hoạch (Weekly Summary)
        weekly = get_weekly_summary(anchor_date=day2, current_user=self.user, db=self.db)
        self.assertTrue(weekly["has_workout_plan"])
        self.assertEqual(weekly["planned_sessions"], 1)
        self.assertGreaterEqual(weekly["completed_sessions"], 1)
        self.assertGreaterEqual(weekly["completed_total_sets"], 5)
        chest_vol = next(
            (m for m in weekly["muscle_volumes"] if m["target_muscle"] == "Chest"),
            None,
        )
        self.assertIsNotNone(chest_vol)
        self.assertGreaterEqual(chest_vol["sets"], 5)

        # Kiểm tra biểu đồ Rep đơn giản & xu hướng tăng tiến (rep_chart + rep_trend)
        ex_prog = get_exercise_progress(exercise_id=self.ex1.id, current_user=self.user, db=self.db)
        self.assertTrue(ex_prog["has_data"])
        self.assertEqual(len(ex_prog["rep_chart"]), 2)
        self.assertEqual(ex_prog["rep_chart"][0]["avg_reps"], 12.0)
        self.assertEqual(ex_prog["rep_chart"][1]["avg_reps"], 8.0)
        self.assertEqual(ex_prog["rep_trend"]["status"], "progressing")

        # Kiểm tra xóa buổi tập đã chọn theo danh sách ngày
        del_res = delete_progress_sessions(
            payload=DeleteSessionsRequest(logged_dates=[day1]),
            current_user=self.user,
            db=self.db,
        )
        self.assertEqual(del_res["deleted_count"], 1)
        archive_after = get_logged_exercises(current_user=self.user, db=self.db)
        self.assertEqual(archive_after["total_days"], 1)
        self.assertEqual(archive_after["sessions_by_date"][0]["logged_date"], day2.isoformat())

    def test_carryover_isolated_by_session_type_upper_vs_lower(self):
        # Giả lập lịch Upper/Lower dùng chung 1 bài tập (VD: ex1)
        self.plan.split_type = "Upper/Lower"
        self.plan.schedule_json = [
            {
                "day": "Mon",
                "session_name": "Upper/Lower - Session 1",
                "target_muscles": ["Chest", "Back"],
                "exercises": [
                    {
                        "exercise_id": str(self.ex1.id),
                        "name": self.ex1.name_vi,
                        "target_muscle": "Chest",
                        "sets": 3,
                        "reps": 10,
                        "rep_min": 6,
                        "rep_max": 12,
                    }
                ],
            },
            {
                "day": "Tue",
                "session_name": "Upper/Lower - Session 2",
                "target_muscles": ["Quadriceps", "Hamstrings"],
                "exercises": [
                    {
                        "exercise_id": str(self.ex1.id),
                        "name": self.ex1.name_vi,
                        "target_muscle": "Chest",
                        "sets": 3,
                        "reps": 10,
                        "rep_min": 6,
                        "rep_max": 12,
                    }
                ],
            },
        ]
        self.db.commit()

        mon = date.today() - timedelta(days=1)
        tue = date.today()
        save_day_progress(
            logged_date=mon,
            payload=SaveDayProgressRequest(
                session_index=0,
                exercises=[
                    ExerciseSetsInput(
                        exercise_id=self.ex1.id,
                        sets=[SetInput(weight_kg=60.0, reps=10)],
                    )
                ],
            ),
            current_user=self.user,
            db=self.db,
        )

        # Mở buổi Lower (session_index=1) -> KHÔNG được đồng bộ số liệu từ buổi Upper (session_index=0)
        lower_day = get_day_progress(
            logged_date=tue,
            session_index=1,
            current_user=self.user,
            db=self.db,
        )
        self.assertEqual(lower_day["exercises"][0]["previous_sets"], [])

        # Mở lại buổi Upper (session_index=0) -> ĐƯỢC đồng bộ số liệu từ buổi Upper trước đó
        upper_next = get_day_progress(
            logged_date=tue,
            session_index=0,
            current_user=self.user,
            db=self.db,
        )
        self.assertEqual(len(upper_next["exercises"][0]["previous_sets"]), 1)
        self.assertEqual(upper_next["exercises"][0]["previous_sets"][0]["weight_kg"], 60.0)


if __name__ == "__main__":
    unittest.main()

"""
Module: progression_advisor.py
Đánh giá thông báo ngưỡng Rep Max / Rep Min cho từng bài tập
và tổng hợp thống kê sau buổi tập (Session Summary + Kỷ lục mới PR).
"""

from typing import Any, Dict, List, Optional, Tuple


def resolve_rep_bounds(
    scheduled_item: Dict[str, Any],
    planned_reps: int,
) -> Tuple[int, int]:
    """
    Đọc trực tiếp `rep_min` và `rep_max` từ dữ liệu bài tập trong lịch (nếu có).
    Nếu trường chưa được gắn vào lịch tập, tạm fallback nhẹ nhàng quanh `planned_reps`
    để không gây lỗi và tự động ưu tiên giá trị thật ngay khi lịch có sẵn `rep_min`/`rep_max`.
    """
    raw_min = scheduled_item.get("rep_min")
    raw_max = scheduled_item.get("rep_max")

    try:
        rep_min = int(raw_min) if raw_min is not None else None
    except (TypeError, ValueError):
        rep_min = None

    try:
        rep_max = int(raw_max) if raw_max is not None else None
    except (TypeError, ValueError):
        rep_max = None

    if rep_min is not None and rep_max is not None and rep_min > 0 and rep_max >= rep_min:
        return rep_min, rep_max

    base = max(1, int(planned_reps or 10))
    fallback_min = max(1, base - 2)
    fallback_max = base + 2
    return fallback_min, fallback_max


def evaluate_exercise_rep_notice(
    sets: List[Dict[str, Any]],
    rep_min: Optional[int],
    rep_max: Optional[int],
    equipment: Optional[str] = None,
    required_sets: int = 1,
) -> Optional[Dict[str, Any]]:
    """
    Tính thông báo chung trên TẤT CẢ các set hợp lệ (reps > 0) của riêng 1 bài tập.
    - Nếu chưa có set nào được ghi nhận (`not sets`) -> trả về None.
    - Nếu đã ghi nhận nhưng chưa đủ số hiệp hợp lệ (`len(valid_sets) < required_sets`,
      bao gồm trường hợp tập dưới 3 set hoặc có set nhập 0 rep) -> đề xuất cố gắng hơn để đảm bảo đủ volume.
    - Nếu đã đủ số hiệp hợp lệ:
      1. Tất cả các set đều >= rep_max -> gợi ý tăng mức tạ (hoặc tăng độ khó nếu bodyweight).
      2. Tất cả các set đều <= rep_min -> gợi ý giảm nhẹ mức tạ (hoặc ưu tiên kỹ thuật nếu bodyweight).
      3. Còn lại -> thông báo khích lệ cố gắng hơn ở buổi tập tới.
    """
    if not sets or rep_min is None or rep_max is None:
        return None

    valid_sets = [s for s in sets if int(s.get("reps") or 0) > 0]
    min_required = max(1, int(required_sets or 1))
    if len(valid_sets) < min_required:
        return {
            "status": "encourage",
            "tone": "info",
            "title": "Cố gắng hơn nhé!",
            "message": (
                f"Bạn mới hoàn thành {len(valid_sets)}/{min_required} hiệp hợp lệ — "
                "hãy cố gắng tập đủ số hiệp để đảm bảo đủ volume, cố lên!"
            ),
            "rep_min": rep_min,
            "rep_max": rep_max,
        }

    reps_list = [int(s["reps"]) for s in valid_sets]
    has_weight = any(float(s.get("weight_kg") or 0.0) > 0.0 for s in valid_sets)
    equip_clean = str(equipment or "").strip().lower()
    is_bodyweight = (equip_clean in ("", "body only", "bodyweight", "none")) and not has_weight

    if all(r >= rep_max for r in reps_list):
        return {
            "status": "increase_weight",
            "tone": "success",
            "title": "Gợi ý nâng độ khó" if is_bodyweight else "Gợi ý tăng mức tạ",
            "message": (
                "Tuyệt vời! Tất cả các hiệp đều đạt ngưỡng tối đa — buổi tới bạn có thể thử nâng độ khó hoặc tăng thêm hiệp."
                if is_bodyweight
                else "Tuyệt vời! Tất cả các hiệp đều đạt ngưỡng tối đa — buổi tới bạn có thể thử tăng nhẹ mức tạ."
            ),
            "rep_min": rep_min,
            "rep_max": rep_max,
        }

    if all(r <= rep_min for r in reps_list):
        return {
            "status": "decrease_weight",
            "tone": "warning",
            "title": "Chú ý kỹ thuật" if is_bodyweight else "Gợi ý giảm mức tạ",
            "message": (
                "Các hiệp đang ở mức tối thiểu hoặc thấp hơn — hãy nghỉ giữa hiệp đủ lâu và tập trung giữ chuẩn kỹ thuật."
                if is_bodyweight
                else "Các hiệp đang ở mức tối thiểu hoặc thấp hơn — buổi tới nên giảm nhẹ mức tạ để tập chuẩn kỹ thuật."
            ),
            "rep_min": rep_min,
            "rep_max": rep_max,
        }

    return {
        "status": "encourage",
        "tone": "info",
        "title": "Cố gắng hơn nhé!",
        "message": "Bạn đang duy trì nhịp tập ổn định — hãy tiếp tục cố gắng hơn nữa ở buổi tới nhé!",
        "rep_min": rep_min,
        "rep_max": rep_max,
    }


def build_session_summary(
    exercises_payload: List[Dict[str, Any]],
    historical_max_weights: Dict[int, Optional[float]],
    historical_max_reps: Optional[Dict[int, Optional[int]]] = None,
) -> Dict[str, Any]:
    """
    Tổng hợp dữ liệu thống kê sau buổi tập:
    - KPI 1: Bài tập hoàn thành (completed_exercises / planned_exercises & completion_pct)
    - KPI 2: Tổng hiệp đã tập (total_sets_completed / total_sets_planned)
    - Khối Kỷ lục mới (PR): Các bài vượt mức tạ cao nhất lịch sử trước ngày hôm nay
    - Danh sách ghi chú Rep Max / Min của các bài đã tập
    """
    planned_exercises = len(exercises_payload)
    completed_exercises = 0
    total_sets_completed = 0
    total_sets_planned = 0
    new_prs: List[Dict[str, Any]] = []
    exercise_notices: List[Dict[str, Any]] = []
    rep_progressions: List[Dict[str, Any]] = []

    for ex in exercises_payload:
        ex_id = int(ex["exercise_id"])
        logged_sets = ex.get("logged_sets") or []
        total_sets_planned += int(ex.get("planned_sets") or 0)

        if logged_sets:
            completed_exercises += 1
            total_sets_completed += len(logged_sets)

            today_max_w = round(
                max(float(s.get("weight_kg") or 0.0) for s in logged_sets), 2
            )
            today_avg_reps = round(
                sum(int(s.get("reps") or 0) for s in logged_sets) / len(logged_sets), 1
            )
            prev_sets = ex.get("previous_sets") or []
            prev_avg_reps = (
                round(
                    sum(int(s.get("reps") or 0) for s in prev_sets) / len(prev_sets), 1
                )
                if prev_sets
                else None
            )
            rep_progressions.append(
                {
                    "exercise_id": ex_id,
                    "name_en": ex.get("name_en"),
                    "name_vi": ex.get("name_vi"),
                    "prev_avg_reps": prev_avg_reps,
                    "today_avg_reps": today_avg_reps,
                    "today_max_weight_kg": today_max_w,
                }
            )
            prev_max_w = historical_max_weights.get(ex_id)

            if today_max_w > 0:
                if prev_max_w is None:
                    new_prs.append(
                        {
                            "exercise_id": ex_id,
                            "name_en": ex.get("name_en"),
                            "name_vi": ex.get("name_vi"),
                            "pr_type": "weight",
                            "previous_max_weight_kg": None,
                            "new_max_weight_kg": today_max_w,
                            "is_first_record": True,
                        }
                    )
                elif today_max_w > round(float(prev_max_w), 2):
                    new_prs.append(
                        {
                            "exercise_id": ex_id,
                            "name_en": ex.get("name_en"),
                            "name_vi": ex.get("name_vi"),
                            "pr_type": "weight",
                            "previous_max_weight_kg": round(float(prev_max_w), 2),
                            "new_max_weight_kg": today_max_w,
                            "is_first_record": False,
                        }
                    )
            else:
                today_max_reps = max(int(s.get("reps") or 0) for s in logged_sets)
                if today_max_reps > 0:
                    prev_max_r = (historical_max_reps or {}).get(ex_id)
                    if prev_max_r is None:
                        new_prs.append(
                            {
                                "exercise_id": ex_id,
                                "name_en": ex.get("name_en"),
                                "name_vi": ex.get("name_vi"),
                                "pr_type": "reps",
                                "previous_max_reps": None,
                                "new_max_reps": today_max_reps,
                                "previous_max_weight_kg": None,
                                "new_max_weight_kg": 0.0,
                                "is_first_record": True,
                            }
                        )
                    elif today_max_reps > int(prev_max_r):
                        new_prs.append(
                            {
                                "exercise_id": ex_id,
                                "name_en": ex.get("name_en"),
                                "name_vi": ex.get("name_vi"),
                                "pr_type": "reps",
                                "previous_max_reps": int(prev_max_r),
                                "new_max_reps": today_max_reps,
                                "previous_max_weight_kg": None,
                                "new_max_weight_kg": 0.0,
                                "is_first_record": False,
                            }
                        )

            notice = ex.get("rep_notice")
            if notice:
                exercise_notices.append(
                    {
                        "exercise_id": ex_id,
                        "name_en": ex.get("name_en"),
                        "name_vi": ex.get("name_vi"),
                        "sets_count": len(logged_sets),
                        "reps_list": [int(s["reps"]) for s in logged_sets],
                        "max_weight_kg": today_max_w,
                        "rep_notice": notice,
                    }
                )

    completion_pct = (
        round((completed_exercises / planned_exercises) * 100.0, 1)
        if planned_exercises > 0
        else 0.0
    )

    return {
        "planned_exercises": planned_exercises,
        "completed_exercises": completed_exercises,
        "completion_pct": completion_pct,
        "total_sets_completed": total_sets_completed,
        "total_sets_planned": total_sets_planned,
        "new_prs": new_prs,
        "exercise_notices": exercise_notices,
        "rep_progressions": rep_progressions,
    }

"""
Router: progress.py
Theo dõi tiến độ tập luyện kiểu Hevy:
- Lịch tuần/tháng (giới hạn từ tháng tạo tài khoản trở đi)
- Tự động xác định buổi tập thứ mấy trong tuần và ghi nhận từng Set (mức tạ x reps)
- Tính % hoàn thành theo số bài đã tập trong buổi
- Thống kê mức tạ cao nhất, biểu đồ mức tạ, biểu đồ volume và lịch sử chi tiết từng bài tập
"""

import re
from datetime import date, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, func, tuple_
from sqlalchemy.orm import Session

from app.algorithms.plan_adjuster import (
    get_effective_energy_bounds,
    recalculate_user_energy_targets,
    rescale_meal_plan_for_user,
)
from app.algorithms.progression_advisor import (
    build_session_summary,
    evaluate_exercise_rep_notice,
    resolve_rep_bounds,
)
from app.algorithms.workout_generator import is_exercise_safe
from app.database import get_db
from app.dependencies import get_current_user
from app.models.exercise import Exercise
from app.models.progress import ExerciseSetLog, WorkoutSessionLog
from app.models.user import User
from app.models.workout import WorkoutPlan
from app.schemas.progress import DeleteSessionsRequest, SaveDayProgressRequest

router = APIRouter(prefix="/api/progress", tags=["Progress"])


def _get_account_created_date(user: User) -> date:
    """Trả về ngày tạo tài khoản của người dùng (mặc định hôm nay nếu thiếu)."""
    if getattr(user, "created_at", None):
        return user.created_at.date()
    return date.today()


def _get_min_month_start(user: User) -> date:
    """Ngày đầu tháng tạo tài khoản — mốc giới hạn đầu tiên của Calendar."""
    created_date = _get_account_created_date(user)
    return date(created_date.year, created_date.month, 1)


def _clean_session_name(raw_name: Optional[str], fallback_split: Optional[str], session_index: int) -> str:
    """Chuẩn hóa tên buổi tập hiển thị theo đúng split (Upper/Lower, Push/Pull/Legs, Full Body)."""
    split_norm = str(fallback_split or raw_name or "").strip().lower()
    if "upper/lower" in split_norm:
        return "Upper" if session_index % 2 == 0 else "Lower"
    if "push/pull/legs" in split_norm:
        return ("Push", "Pull", "Legs")[session_index % 3]
    if "full body" in split_norm:
        return "Full Body"
    cleaned = re.sub(r"\s*[-–]?\s*Session\s*\d*", "", str(raw_name or ""), flags=re.IGNORECASE).strip()
    return cleaned or (fallback_split or f"Buổi {session_index + 1}")


def _get_plan_start_date(plan: Optional[WorkoutPlan]) -> Optional[date]:
    """Ngày bắt đầu chu kỳ lịch tập = ngày gần nhất tạo/sinh lại WorkoutPlan."""
    if not plan:
        return None
    ts = getattr(plan, "updated_at", None) or getattr(plan, "created_at", None)
    if not ts:
        return None
    try:
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        return ts.astimezone().date()
    except Exception:
        return ts.date()


def _resolve_planned_session_for_date(
    logged_date: date,
    plan: Optional[WorkoutPlan],
) -> Tuple[Optional[int], bool]:
    """
    Ánh xạ ngày `logged_date` vào lịch tập lặp 7 ngày bắt đầu từ ngày sinh lịch (`plan_start_date`):
    - Buổi 1 (index 0: Upper / Push / Full Body) luôn bắt đầu ngay tại `plan_start_date`.
    - 3 ngày (Full Body): ngày tập ở offset 0, 2, 4; nghỉ ở 1, 3, 5, 6.
    - 4 ngày (Upper/Lower): ngày tập ở offset 0 (Upper), 1 (Lower), 3 (Upper), 4 (Lower); nghỉ ở 2, 5, 6.
    - 6 ngày (Push/Pull/Legs): ngày tập ở offset 0..5 (Push, Pull, Legs x2); nghỉ ở 6.
    Trả về `(planned_session_index, is_rest_day)`.
    """
    schedule = plan.schedule_json if (plan and isinstance(plan.schedule_json, list)) else []
    k = len(schedule)
    if k == 0:
        return None, False

    start_date = _get_plan_start_date(plan)
    if start_date is None:
        return 0, False

    delta = (logged_date - start_date).days
    if delta < 0:
        return None, False

    offset = delta % 7
    if k == 3:
        mapping = {0: 0, 2: 1, 4: 2}
    elif k == 4:
        mapping = {0: 0, 1: 1, 3: 2, 4: 3}
    elif k == 6:
        mapping = {0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5}
    else:
        mapping = {i: i for i in range(min(k, 7))}

    if offset in mapping:
        return mapping[offset], False
    return None, True


REST_DAY_NOTE = (
    "Hôm nay là ngày nghỉ phục hồi theo lịch tập của bạn. "
    "Bạn nên nghỉ ngơi, ngủ đủ giấc, uống đủ nước và giãn cơ nhẹ "
    "để cơ bắp phục hồi tối ưu cho buổi tập tiếp theo!"
)


def _serialize_exercise_meta(ex: Exercise, medical_conditions: List[str]) -> Dict[str, Any]:
    """Chuyển Exercise ORM sang dict đầy đủ cho modal 4 tab."""
    banned_for = ex.banned_for or []
    return {
        "id": ex.id,
        "name_en": ex.name_en,
        "name_vi": ex.name_vi,
        "category": ex.category,
        "target_muscle": ex.target_muscle,
        "secondary_muscle": ex.secondary_muscle or [],
        "intensity_level": ex.intensity_level,
        "description": ex.description,
        "equipment": ex.equipment,
        "instructions": ex.instructions or [],
        "common_mistakes": ex.common_mistakes or [],
        "image": ex.image,
        "video_url": ex.video_url,
        "banned_for": banned_for,
        "clinical_reasons": ex.clinical_reasons,
        "source": ex.source,
        "is_safe_for_user": is_exercise_safe({"banned_for": banned_for}, medical_conditions),
    }


def _build_available_sessions(schedule: List[Dict[str, Any]], split_type: str) -> List[Dict[str, Any]]:
    sessions: List[Dict[str, Any]] = []
    for idx, sess in enumerate(schedule):
        sessions.append(
            {
                "session_index": idx,
                "session_number": idx + 1,
                "day": sess.get("day"),
                "session_name": _clean_session_name(sess.get("session_name"), split_type, idx),
                "target_muscles": sess.get("target_muscles") or [],
                "exercise_count": len(sess.get("exercises") or []),
            }
        )
    return sessions


def _resolve_day_session_index(
    db: Session,
    user_id: int,
    logged_date: date,
    total_sessions: int,
    requested_session_index: Optional[int] = None,
    existing_log: Optional[WorkoutSessionLog] = None,
) -> int:
    """
    Xác định buổi tập cho 1 ngày trong tuần ISO (Thứ 2 - Chủ nhật):
    1. Nếu client chọn đích danh `session_index` hợp lệ -> dùng luôn.
    2. Nếu ngày đó đã từng lưu `WorkoutSessionLog` -> giữ nguyên `session_index` đã lưu.
    3. Ngược lại -> lấy các `session_index` đã dùng trong tuần đó (trừ ngày hiện tại)
       và chọn buổi chưa tập nhỏ nhất theo thứ tự (0, 1, 2...).
    """
    if requested_session_index is not None and 0 <= requested_session_index < total_sessions:
        return requested_session_index

    if existing_log is not None and 0 <= existing_log.session_index < total_sessions:
        return existing_log.session_index

    week_start = logged_date - timedelta(days=logged_date.weekday())
    week_end = week_start + timedelta(days=6)
    other_logs = (
        db.query(WorkoutSessionLog)
        .filter(
            WorkoutSessionLog.user_id == user_id,
            WorkoutSessionLog.logged_date >= week_start,
            WorkoutSessionLog.logged_date <= week_end,
            WorkoutSessionLog.logged_date != logged_date,
        )
        .all()
    )
    used_indices = {log.session_index for log in other_logs if 0 <= log.session_index < total_sessions}
    for idx in range(total_sessions):
        if idx not in used_indices:
            return idx
    return len(other_logs) % total_sessions


def _build_user_metrics_snapshot(user: User) -> Optional[Dict[str, Any]]:
    if user.bmi is None and user.tdee_kcal is None and user.target_calorie_kcal is None:
        return None
    return {
        "weight_kg": user.weight_kg,
        "bmi": user.bmi,
        "bmr_kcal": user.bmr_kcal,
        "tdee_kcal": user.tdee_kcal,
        "target_calorie_kcal": user.target_calorie_kcal,
        "protein_g": user.protein_g,
        "carb_g": user.carb_g,
        "fat_g": user.fat_g,
    }


def _sync_user_metrics_from_latest_weight(db: Session, current_user: User) -> bool:
    latest_row = (
        db.query(WorkoutSessionLog.body_weight_kg)
        .filter(
            WorkoutSessionLog.user_id == current_user.id,
            WorkoutSessionLog.body_weight_kg.isnot(None),
        )
        .order_by(WorkoutSessionLog.logged_date.desc())
        .first()
    )
    if not latest_row or latest_row[0] is None:
        return False

    latest_weight = round(float(latest_row[0]), 1)
    prev_eff_floor, prev_eff_target = get_effective_energy_bounds(current_user)

    if latest_weight > 0:
        current_user.weight_kg = latest_weight
        if current_user.height_cm and current_user.height_cm > 0:
            height_m = float(current_user.height_cm) / 100.0
            current_user.bmi = round(latest_weight / (height_m * height_m), 1)

    if recalculate_user_energy_targets(current_user, latest_weight):
        new_eff_floor, new_eff_target = get_effective_energy_bounds(current_user)
        if abs(new_eff_target - prev_eff_target) >= 1.0 or abs(new_eff_floor - prev_eff_floor) >= 1.0:
            rescale_meal_plan_for_user(
                db,
                current_user,
                allow_regenerate_on_budget_overflow=True,
            )
        return True
    return latest_weight > 0


def _get_previous_body_weight(
    db: Session,
    user_id: int,
    logged_date: date,
) -> Optional[float]:
    """Lấy cân nặng cơ thể gần nhất đã ghi nhận trước `logged_date`."""
    row = (
        db.query(WorkoutSessionLog.body_weight_kg)
        .filter(
            WorkoutSessionLog.user_id == user_id,
            WorkoutSessionLog.logged_date < logged_date,
            WorkoutSessionLog.body_weight_kg.isnot(None),
        )
        .order_by(WorkoutSessionLog.logged_date.desc())
        .first()
    )
    if row and row[0] is not None:
        return round(float(row[0]), 1)
    return None


def _build_day_response(
    db: Session,
    current_user: User,
    logged_date: date,
    plan: Optional[WorkoutPlan],
    active_session_index: int,
    existing_log: Optional[WorkoutSessionLog],
    is_rest_day: bool = False,
) -> Dict[str, Any]:
    created_date = _get_account_created_date(current_user)
    min_month_start = _get_min_month_start(current_user)
    current_body_weight = (
        round(float(existing_log.body_weight_kg), 1)
        if (existing_log is not None and existing_log.body_weight_kg is not None)
        else None
    )
    prev_logged_body_weight = _get_previous_body_weight(db, current_user.id, logged_date)
    profile_weight = (
        round(float(current_user.weight_kg), 1)
        if getattr(current_user, "weight_kg", None) is not None
        else None
    )
    placeholder_body_weight = (
        prev_logged_body_weight if prev_logged_body_weight is not None else profile_weight
    )

    if not plan or not isinstance(plan.schedule_json, list) or len(plan.schedule_json) == 0:
        return {
            "has_workout_plan": False,
            "logged_date": logged_date.isoformat(),
            "account_created_at": created_date.isoformat(),
            "min_month_start": min_month_start.isoformat(),
            "is_saved": False,
            "is_rest_day": False,
            "rest_day_note": None,
            "session_index": 0,
            "session_number": 1,
            "session_name": None,
            "split_type": None,
            "target_muscles": [],
            "planned_exercise_count": 0,
            "completed_exercise_count": 0,
            "completion_pct": 0.0,
            "body_weight_kg": current_body_weight,
            "previous_body_weight_kg": placeholder_body_weight,
            "available_sessions": [],
            "exercises": [],
            "session_summary": {
                "planned_exercises": 0,
                "completed_exercises": 0,
                "completion_pct": 0.0,
                "total_sets_completed": 0,
                "total_sets_planned": 0,
                "new_prs": [],
                "exercise_notices": [],
                "rep_progressions": [],
                "current_body_weight_kg": current_body_weight,
                "previous_body_weight_kg": prev_logged_body_weight,
                "body_weight_delta_kg": None,
                "updated_metrics": _build_user_metrics_snapshot(current_user),
            },
        }

    schedule = plan.schedule_json
    split_type = plan.split_type or ""
    session = schedule[active_session_index]
    session_name = _clean_session_name(session.get("session_name"), split_type, active_session_index)
    scheduled_exercises = session.get("exercises") or []

    # Lấy thông tin đầy đủ từ bảng Exercise
    ex_ids: List[int] = []
    for item in scheduled_exercises:
        try:
            ex_ids.append(int(item.get("exercise_id")))
        except (TypeError, ValueError):
            continue

    exercise_map: Dict[int, Exercise] = {}
    if ex_ids:
        rows = db.query(Exercise).filter(Exercise.id.in_(set(ex_ids))).all()
        exercise_map = {row.id: row for row in rows}

    # Lấy các set đã lưu của ngày này
    set_rows = (
        db.query(ExerciseSetLog)
        .filter(
            ExerciseSetLog.user_id == current_user.id,
            ExerciseSetLog.logged_date == logged_date,
        )
        .order_by(ExerciseSetLog.exercise_id.asc(), ExerciseSetLog.set_number.asc())
        .all()
    )
    sets_by_ex: Dict[int, List[Dict[str, Any]]] = {}
    for s in set_rows:
        sets_by_ex.setdefault(s.exercise_id, []).append(
            {
                "set_number": s.set_number,
                "weight_kg": round(float(s.weight_kg), 2),
                "reps": int(s.reps),
                "volume_kg": round(float(s.volume_kg), 2),
            }
        )

    # Batch query 1: Lấy số liệu của buổi tập gần nhất trước ngày `logged_date` cho từng bài (Auto-Carryover placeholder)
    prev_date_by_ex: Dict[int, date] = {}
    prev_sets_by_ex: Dict[int, List[Dict[str, Any]]] = {}
    historical_max_weight_by_ex: Dict[int, Optional[float]] = {}
    historical_max_reps_by_ex: Dict[int, Optional[int]] = {}

    unique_ex_ids = list(set(ex_ids))
    if unique_ex_ids:
        latest_prev_rows = (
            db.query(
                ExerciseSetLog.exercise_id,
                func.max(ExerciseSetLog.logged_date).label("last_date"),
                func.max(ExerciseSetLog.weight_kg).label("hist_max_weight"),
                func.max(ExerciseSetLog.reps).label("hist_max_reps"),
            )
            .filter(
                ExerciseSetLog.user_id == current_user.id,
                ExerciseSetLog.exercise_id.in_(unique_ex_ids),
                ExerciseSetLog.logged_date < logged_date,
            )
            .group_by(ExerciseSetLog.exercise_id)
            .all()
        )
        pair_keys = []
        for ex_id_row, last_date, hist_max_weight, hist_max_reps in latest_prev_rows:
            if last_date is not None:
                prev_date_by_ex[ex_id_row] = last_date
                pair_keys.append((ex_id_row, last_date))
            if hist_max_weight is not None:
                historical_max_weight_by_ex[ex_id_row] = round(float(hist_max_weight), 2)
            if hist_max_reps is not None:
                historical_max_reps_by_ex[ex_id_row] = int(hist_max_reps)

        if pair_keys:
            prev_set_rows = (
                db.query(ExerciseSetLog)
                .filter(
                    and_(
                        ExerciseSetLog.user_id == current_user.id,
                        tuple_(ExerciseSetLog.exercise_id, ExerciseSetLog.logged_date).in_(pair_keys),
                    )
                )
                .order_by(ExerciseSetLog.exercise_id.asc(), ExerciseSetLog.set_number.asc())
                .all()
            )
            for ps in prev_set_rows:
                prev_sets_by_ex.setdefault(ps.exercise_id, []).append(
                    {
                        "set_number": ps.set_number,
                        "weight_kg": round(float(ps.weight_kg), 2),
                        "reps": int(ps.reps),
                        "volume_kg": round(float(ps.volume_kg), 2),
                    }
                )

    exercises_payload: List[Dict[str, Any]] = []
    completed_count = 0
    for item in scheduled_exercises:
        try:
            ex_id = int(item.get("exercise_id"))
        except (TypeError, ValueError):
            continue
        ex_obj = exercise_map.get(ex_id)
        logged_sets = sets_by_ex.get(ex_id, [])
        is_completed = len(logged_sets) > 0
        if is_completed:
            completed_count += 1
        ex_volume = round(sum(s["volume_kg"] for s in logged_sets), 2)

        planned_sets = int(item.get("sets") or 3)
        planned_reps = int(item.get("reps") or 10)
        rep_min, rep_max = resolve_rep_bounds(item, planned_reps)
        equipment = ex_obj.equipment if ex_obj else None
        rep_notice = evaluate_exercise_rep_notice(
            logged_sets,
            rep_min=rep_min,
            rep_max=rep_max,
            equipment=equipment,
            required_sets=planned_sets,
        )
        prev_date = prev_date_by_ex.get(ex_id)

        exercises_payload.append(
            {
                "exercise_id": ex_id,
                "name_en": ex_obj.name_en if ex_obj else item.get("name", f"Exercise #{ex_id}"),
                "name_vi": ex_obj.name_vi if ex_obj else item.get("name", ""),
                "target_muscle": (ex_obj.target_muscle if ex_obj else None) or item.get("target_muscle"),
                "intensity_level": (ex_obj.intensity_level if ex_obj else None)
                or item.get("intensity_level", "Moderate"),
                "equipment": equipment,
                "planned_sets": planned_sets,
                "planned_reps": planned_reps,
                "rep_min": rep_min,
                "rep_max": rep_max,
                "image": ex_obj.image if ex_obj else None,
                "logged_sets": logged_sets,
                "previous_logged_date": prev_date.isoformat() if prev_date else None,
                "previous_sets": prev_sets_by_ex.get(ex_id, []),
                "rep_notice": rep_notice,
                "is_completed": is_completed,
                "total_volume_kg": ex_volume,
            }
        )

    planned_count = len(exercises_payload)
    completion_pct = round((completed_count / planned_count) * 100.0, 1) if planned_count > 0 else 0.0
    session_summary = build_session_summary(
        exercises_payload,
        historical_max_weight_by_ex,
        historical_max_reps_by_ex,
    )
    session_summary["current_body_weight_kg"] = current_body_weight
    session_summary["previous_body_weight_kg"] = prev_logged_body_weight
    session_summary["body_weight_delta_kg"] = (
        round(current_body_weight - prev_logged_body_weight, 1)
        if (current_body_weight is not None and prev_logged_body_weight is not None)
        else None
    )
    session_summary["updated_metrics"] = _build_user_metrics_snapshot(current_user)

    return {
        "has_workout_plan": True,
        "logged_date": logged_date.isoformat(),
        "account_created_at": created_date.isoformat(),
        "min_month_start": min_month_start.isoformat(),
        "is_saved": existing_log is not None,
        "is_rest_day": is_rest_day,
        "rest_day_note": REST_DAY_NOTE if is_rest_day else None,
        "session_index": active_session_index,
        "session_number": active_session_index + 1,
        "session_name": session_name,
        "split_type": split_type,
        "target_muscles": session.get("target_muscles") or [],
        "planned_exercise_count": planned_count,
        "completed_exercise_count": completed_count,
        "completion_pct": completion_pct,
        "body_weight_kg": current_body_weight,
        "previous_body_weight_kg": placeholder_body_weight,
        "available_sessions": _build_available_sessions(schedule, split_type),
        "exercises": exercises_payload,
        "session_summary": session_summary,
    }


@router.get("/calendar", summary="Lấy dữ liệu lịch tập và phần trăm hoàn thành theo khoảng ngày")
def get_progress_calendar(
    start_date: date = Query(..., description="Ngày bắt đầu (YYYY-MM-DD)"),
    end_date: date = Query(..., description="Ngày kết thúc (YYYY-MM-DD)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_date phải lớn hơn hoặc bằng start_date.",
        )

    created_date = _get_account_created_date(current_user)
    min_month_start = _get_min_month_start(current_user)
    plan = db.query(WorkoutPlan).filter(WorkoutPlan.user_id == current_user.id).first()
    schedule = plan.schedule_json if (plan and isinstance(plan.schedule_json, list)) else []
    split_type = plan.split_type if plan else None

    session_logs = (
        db.query(WorkoutSessionLog)
        .filter(
            WorkoutSessionLog.user_id == current_user.id,
            WorkoutSessionLog.logged_date >= start_date,
            WorkoutSessionLog.logged_date <= end_date,
        )
        .order_by(WorkoutSessionLog.logged_date.asc())
        .all()
    )

    days_payload: List[Dict[str, Any]] = []
    for log in session_logs:
        total_sets = len(log.exercise_sets)
        total_volume = round(sum(float(s.volume_kg or 0.0) for s in log.exercise_sets), 2)
        days_payload.append(
            {
                "logged_date": log.logged_date.isoformat(),
                "session_index": log.session_index,
                "session_number": log.session_index + 1,
                "session_name": log.session_name,
                "planned_exercise_count": log.planned_exercise_count,
                "completed_exercise_count": log.completed_exercise_count,
                "completion_pct": round(float(log.completion_pct or 0.0), 1),
                "body_weight_kg": (
                    round(float(log.body_weight_kg), 1)
                    if log.body_weight_kg is not None
                    else None
                ),
                "total_sets": total_sets,
                "total_volume_kg": total_volume,
            }
        )

    planned_days: List[Dict[str, Any]] = []
    if schedule:
        cur_date = start_date
        while cur_date <= end_date:
            p_idx, p_rest = _resolve_planned_session_for_date(cur_date, plan)
            if p_idx is not None:
                p_sess = schedule[p_idx]
                planned_days.append(
                    {
                        "date": cur_date.isoformat(),
                        "is_rest_day": False,
                        "session_index": p_idx,
                        "session_number": p_idx + 1,
                        "session_name": _clean_session_name(
                            p_sess.get("session_name"), split_type, p_idx
                        ),
                    }
                )
            elif p_rest:
                planned_days.append(
                    {
                        "date": cur_date.isoformat(),
                        "is_rest_day": True,
                        "session_index": None,
                        "session_number": None,
                        "session_name": "Nghỉ",
                    }
                )
            cur_date += timedelta(days=1)

    plan_start_date = _get_plan_start_date(plan)

    return {
        "account_created_at": created_date.isoformat(),
        "min_month_start": min_month_start.isoformat(),
        "plan_start_date": plan_start_date.isoformat() if plan_start_date else None,
        "has_workout_plan": len(schedule) > 0,
        "split_type": split_type,
        "total_weekly_sessions": len(schedule),
        "sessions": _build_available_sessions(schedule, split_type or "") if schedule else [],
        "days": days_payload,
        "planned_days": planned_days,
    }


@router.get("/day/{logged_date}", summary="Lấy buổi tập và các set đã ghi nhận của 1 ngày")
def get_day_progress(
    logged_date: date,
    session_index: Optional[int] = Query(default=None, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    plan = db.query(WorkoutPlan).filter(WorkoutPlan.user_id == current_user.id).first()
    existing_log = (
        db.query(WorkoutSessionLog)
        .filter(
            WorkoutSessionLog.user_id == current_user.id,
            WorkoutSessionLog.logged_date == logged_date,
        )
        .first()
    )

    schedule = plan.schedule_json if (plan and isinstance(plan.schedule_json, list)) else []
    active_index = 0
    is_rest_day = False
    if schedule:
        if session_index is not None and 0 <= session_index < len(schedule):
            active_index = session_index
        elif existing_log is not None and 0 <= existing_log.session_index < len(schedule):
            active_index = existing_log.session_index
        else:
            planned_idx, planned_is_rest = _resolve_planned_session_for_date(logged_date, plan)
            if planned_is_rest:
                is_rest_day = True
                active_index = 0
            elif planned_idx is not None:
                active_index = planned_idx
            else:
                active_index = _resolve_day_session_index(
                    db=db,
                    user_id=current_user.id,
                    logged_date=logged_date,
                    total_sessions=len(schedule),
                    requested_session_index=session_index,
                    existing_log=existing_log,
                )

    return _build_day_response(
        db=db,
        current_user=current_user,
        logged_date=logged_date,
        plan=plan,
        active_session_index=active_index,
        existing_log=existing_log,
        is_rest_day=is_rest_day,
    )


@router.put("/day/{logged_date}", summary="Lưu nhật ký các set tập và % hoàn thành của 1 ngày")
def save_day_progress(
    logged_date: date,
    payload: SaveDayProgressRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    min_month_start = _get_min_month_start(current_user)
    if logged_date < min_month_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể ghi nhận buổi tập cho thời gian trước tháng tạo tài khoản.",
        )
    if logged_date > date.today():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ có thể ghi nhận buổi tập cho ngày hôm nay hoặc các ngày trước đó.",
        )

    plan = db.query(WorkoutPlan).filter(WorkoutPlan.user_id == current_user.id).first()
    if not plan or not isinstance(plan.schedule_json, list) or len(plan.schedule_json) == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bạn chưa có lịch tập. Vui lòng tạo lịch tập trước khi ghi nhận tiến độ.",
        )

    schedule = plan.schedule_json
    if payload.session_index < 0 or payload.session_index >= len(schedule):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Buổi tập được chọn không hợp lệ với lịch tập hiện tại.",
        )

    session = schedule[payload.session_index]
    session_name = _clean_session_name(session.get("session_name"), plan.split_type, payload.session_index)
    planned_ids: List[int] = []
    for item in session.get("exercises") or []:
        try:
            planned_ids.append(int(item.get("exercise_id")))
        except (TypeError, ValueError):
            continue

    # Chuẩn hóa sets hợp lệ (reps > 0) và kiểm tra bài tập tồn tại trong bảng exercises
    normalized_by_ex: Dict[int, List[Dict[str, Any]]] = {}
    submitted_ex_ids = {ex_item.exercise_id for ex_item in payload.exercises}
    valid_ex_ids: set[int] = set()
    if submitted_ex_ids:
        valid_ex_ids = {
            row[0]
            for row in db.query(Exercise.id).filter(Exercise.id.in_(submitted_ex_ids)).all()
        }

    total_valid_sets = 0
    for ex_item in payload.exercises:
        if ex_item.exercise_id not in valid_ex_ids:
            continue
        cleaned_sets: List[Dict[str, Any]] = []
        for s in ex_item.sets:
            if int(s.reps) <= 0:
                continue
            w = round(float(s.weight_kg), 2)
            r = int(s.reps)
            vol = round(w * r, 2)
            cleaned_sets.append(
                {
                    "set_number": len(cleaned_sets) + 1,
                    "weight_kg": w,
                    "reps": r,
                    "volume_kg": vol,
                }
            )
        if cleaned_sets:
            normalized_by_ex[ex_item.exercise_id] = cleaned_sets
            total_valid_sets += len(cleaned_sets)

    body_weight_val = (
        round(float(payload.body_weight_kg), 1)
        if payload.body_weight_kg is not None
        else None
    )

    existing_log = (
        db.query(WorkoutSessionLog)
        .filter(
            WorkoutSessionLog.user_id == current_user.id,
            WorkoutSessionLog.logged_date == logged_date,
        )
        .first()
    )

    if total_valid_sets == 0 and body_weight_val is None:
        if existing_log is not None:
            had_weight = existing_log.body_weight_kg is not None
            db.delete(existing_log)
            db.flush()
            if had_weight:
                _sync_user_metrics_from_latest_weight(db, current_user)
            db.commit()
        return _build_day_response(
            db=db,
            current_user=current_user,
            logged_date=logged_date,
            plan=plan,
            active_session_index=payload.session_index,
            existing_log=None,
        )

    planned_count = len(planned_ids)
    completed_count = sum(1 for ex_id in planned_ids if ex_id in normalized_by_ex)
    completion_pct = (
        min(100.0, round((completed_count / planned_count) * 100.0, 1))
        if planned_count > 0
        else 0.0
    )

    if existing_log is None:
        existing_log = WorkoutSessionLog(
            user_id=current_user.id,
            logged_date=logged_date,
            session_index=payload.session_index,
            session_name=session_name,
            planned_exercise_count=planned_count,
            completed_exercise_count=completed_count,
            completion_pct=completion_pct,
            body_weight_kg=body_weight_val,
        )
        db.add(existing_log)
        db.flush()
    else:
        existing_log.session_index = payload.session_index
        existing_log.session_name = session_name
        existing_log.planned_exercise_count = planned_count
        existing_log.completed_exercise_count = completed_count
        existing_log.completion_pct = completion_pct
        existing_log.body_weight_kg = body_weight_val
        db.query(ExerciseSetLog).filter(
            ExerciseSetLog.session_log_id == existing_log.id
        ).delete(synchronize_session=False)

    for ex_id, sets_list in normalized_by_ex.items():
        for s in sets_list:
            db.add(
                ExerciseSetLog(
                    session_log_id=existing_log.id,
                    user_id=current_user.id,
                    exercise_id=ex_id,
                    logged_date=logged_date,
                    set_number=s["set_number"],
                    weight_kg=s["weight_kg"],
                    reps=s["reps"],
                    volume_kg=s["volume_kg"],
                )
            )

    db.flush()
    _sync_user_metrics_from_latest_weight(db, current_user)

    db.commit()
    db.refresh(existing_log)

    return _build_day_response(
        db=db,
        current_user=current_user,
        logged_date=logged_date,
        plan=plan,
        active_session_index=payload.session_index,
        existing_log=existing_log,
    )


@router.get("/exercises", summary="Danh sách bài tập và lịch sử lưu trữ theo ngày mà người dùng đã ghi nhận")
def get_logged_exercises(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    rows = (
        db.query(ExerciseSetLog, Exercise, WorkoutSessionLog)
        .join(Exercise, Exercise.id == ExerciseSetLog.exercise_id)
        .outerjoin(WorkoutSessionLog, WorkoutSessionLog.id == ExerciseSetLog.session_log_id)
        .filter(ExerciseSetLog.user_id == current_user.id)
        .order_by(ExerciseSetLog.logged_date.asc(), ExerciseSetLog.exercise_id.asc(), ExerciseSetLog.set_number.asc())
        .all()
    )

    grouped: Dict[int, Dict[str, Any]] = {}
    by_date_map: Dict[date, Dict[str, Any]] = {}
    conditions = current_user.medical_conditions or []

    for set_log, ex_obj, session_log in rows:
        meta = _serialize_exercise_meta(ex_obj, conditions)
        entry = grouped.get(ex_obj.id)
        if entry is None:
            entry = {
                **meta,
                "_dates": {},
                "total_sets": 0,
                "max_weight_kg": 0.0,
                "total_volume_kg": 0.0,
                "last_logged_date": set_log.logged_date.isoformat(),
            }
            grouped[ex_obj.id] = entry

        w = round(float(set_log.weight_kg or 0.0), 2)
        r = int(set_log.reps or 0)
        vol = round(float(set_log.volume_kg or 0.0), 2)
        d_obj = set_log.logged_date
        d_key = d_obj.isoformat()

        entry["total_sets"] += 1
        entry["total_volume_kg"] += vol
        if w > entry["max_weight_kg"]:
            entry["max_weight_kg"] = w
        if d_key > entry["last_logged_date"]:
            entry["last_logged_date"] = d_key
        entry["_dates"][d_key] = entry["_dates"].get(d_key, 0.0) + vol

        # Gom nhóm lưu trữ theo từng ngày tập
        day_bucket = by_date_map.get(d_obj)
        if day_bucket is None:
            day_bucket = {
                "logged_date": d_key,
                "date_display": d_obj.strftime("%d/%m/%Y"),
                "session_index": int(session_log.session_index) if session_log else 0,
                "session_number": (int(session_log.session_index) + 1) if session_log else 1,
                "session_name": (session_log.session_name if session_log and session_log.session_name else "Buổi tập"),
                "planned_exercise_count": int(session_log.planned_exercise_count) if session_log else 0,
                "completed_exercise_count": int(session_log.completed_exercise_count) if session_log else 0,
                "completion_pct": round(float(session_log.completion_pct or 0.0), 1) if session_log else 0.0,
                "body_weight_kg": (
                    round(float(session_log.body_weight_kg), 1)
                    if (session_log and session_log.body_weight_kg is not None)
                    else None
                ),
                "total_sets": 0,
                "total_volume_kg": 0.0,
                "_exercises": {},
            }
            by_date_map[d_obj] = day_bucket

        day_bucket["total_sets"] += 1
        day_bucket["total_volume_kg"] = round(day_bucket["total_volume_kg"] + vol, 2)

        day_ex = day_bucket["_exercises"].get(ex_obj.id)
        if day_ex is None:
            day_ex = {
                **meta,
                "sets_count": 0,
                "max_weight_kg": 0.0,
                "total_volume_kg": 0.0,
                "sets": [],
            }
            day_bucket["_exercises"][ex_obj.id] = day_ex

        day_ex["sets_count"] += 1
        if w > day_ex["max_weight_kg"]:
            day_ex["max_weight_kg"] = w
        day_ex["total_volume_kg"] = round(day_ex["total_volume_kg"] + vol, 2)
        day_ex["sets"].append(
            {
                "set_number": int(set_log.set_number),
                "weight_kg": w,
                "reps": r,
                "volume_kg": vol,
            }
        )

    items: List[Dict[str, Any]] = []
    for entry in grouped.values():
        dates_map = entry.pop("_dates")
        entry["sessions_count"] = len(dates_map)
        entry["max_weight_kg"] = round(entry["max_weight_kg"], 2)
        entry["total_volume_kg"] = round(entry["total_volume_kg"], 2)
        entry["max_session_volume_kg"] = round(max(dates_map.values()), 2) if dates_map else 0.0
        items.append(entry)

    items.sort(key=lambda x: (x["last_logged_date"], -x["id"]), reverse=True)

    sessions_by_date: List[Dict[str, Any]] = []
    for d_obj in sorted(by_date_map.keys(), reverse=True):
        bucket = by_date_map[d_obj]
        ex_list = list(bucket.pop("_exercises").values())
        if bucket["completed_exercise_count"] == 0:
            bucket["completed_exercise_count"] = len(ex_list)
        bucket["exercises"] = ex_list
        sessions_by_date.append(bucket)

    return {
        "total": len(items),
        "total_days": len(sessions_by_date),
        "exercises": items,
        "sessions_by_date": sessions_by_date,
    }


@router.get("/exercises/{exercise_id}", summary="Biểu đồ mức tạ, volume và lịch sử chi tiết của 1 bài tập")
def get_exercise_progress(
    exercise_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    ex_obj = db.query(Exercise).filter(Exercise.id == exercise_id).first()
    if not ex_obj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài tập yêu cầu.",
        )

    rows = (
        db.query(ExerciseSetLog, WorkoutSessionLog.session_name)
        .outerjoin(WorkoutSessionLog, WorkoutSessionLog.id == ExerciseSetLog.session_log_id)
        .filter(
            ExerciseSetLog.user_id == current_user.id,
            ExerciseSetLog.exercise_id == exercise_id,
        )
        .order_by(ExerciseSetLog.logged_date.asc(), ExerciseSetLog.set_number.asc())
        .all()
    )

    if not rows:
        return {
            "exercise_id": exercise_id,
            "has_data": False,
            "max_weight_kg": 0.0,
            "max_weight_date": None,
            "max_volume_kg": 0.0,
            "total_sessions": 0,
            "total_sets": 0,
            "rep_chart": [],
            "rep_trend": None,
            "weight_chart": [],
            "volume_chart": [],
            "history": [],
        }

    by_date: Dict[date, Dict[str, Any]] = {}
    best_weight = -1.0
    best_weight_date: Optional[date] = None

    for set_log, session_name in rows:
        d = set_log.logged_date
        w = round(float(set_log.weight_kg or 0.0), 2)
        r = int(set_log.reps or 0)
        vol = round(float(set_log.volume_kg or 0.0), 2)

        if w > best_weight:
            best_weight = w
            best_weight_date = d

        bucket = by_date.setdefault(
            d,
            {
                "date_obj": d,
                "session_name": session_name or "",
                "max_weight_kg": 0.0,
                "total_volume_kg": 0.0,
                "sets": [],
            },
        )
        if w > bucket["max_weight_kg"]:
            bucket["max_weight_kg"] = w
        bucket["total_volume_kg"] = round(bucket["total_volume_kg"] + vol, 2)
        bucket["sets"].append(
            {
                "set_number": int(set_log.set_number),
                "weight_kg": w,
                "reps": r,
                "volume_kg": vol,
            }
        )

    sorted_dates = sorted(by_date.keys())
    rep_chart: List[Dict[str, Any]] = []
    weight_chart: List[Dict[str, Any]] = []
    volume_chart: List[Dict[str, Any]] = []
    history: List[Dict[str, Any]] = []

    max_session_volume = 0.0
    total_sets = 0

    for d in sorted_dates:
        b = by_date[d]
        label = d.strftime("%d/%m")
        iso = d.isoformat()
        w_val = round(b["max_weight_kg"], 2)
        v_val = round(b["total_volume_kg"], 2)
        sets_count = len(b["sets"])
        avg_reps = (
            round(sum(s["reps"] for s in b["sets"]) / sets_count, 1)
            if sets_count > 0
            else 0.0
        )
        if v_val > max_session_volume:
            max_session_volume = v_val
        total_sets += sets_count

        rep_chart.append(
            {
                "date": iso,
                "label": label,
                "avg_reps": avg_reps,
                "max_weight_kg": w_val,
                "total_sets": sets_count,
            }
        )
        weight_chart.append({"date": iso, "label": label, "max_weight_kg": w_val})
        volume_chart.append({"date": iso, "label": label, "total_volume_kg": v_val})

    is_plank = "plank" in f"{ex_obj.name_en or ''} {ex_obj.name_vi or ''}".lower()
    unit_short = "phút" if is_plank else "rep"
    metric_label = "Thời gian giữ trung bình" if is_plank else "Rep trung bình"
    next_step_hint = (
        "tăng thêm thời gian giữ hoặc tăng nhẹ tạ."
        if is_plank
        else "thử thêm 1–2 rep hoặc tăng nhẹ tạ."
    )

    rep_trend: Optional[Dict[str, Any]] = None
    if len(rep_chart) == 1:
        only = rep_chart[0]
        rep_trend = {
            "tone": "info",
            "message": (
                f"Đã ghi nhận buổi đầu tiên ({only['avg_reps']} {unit_short}/set, "
                f"tạ cao nhất {only['max_weight_kg']} kg). Hãy tiếp tục ghi nhận ở buổi tới để theo dõi xu hướng tăng tiến!"
            ),
        }
    elif len(rep_chart) >= 2:
        prev_pt = rep_chart[-2]
        curr_pt = rep_chart[-1]
        rep_delta = round(curr_pt["avg_reps"] - prev_pt["avg_reps"], 1)
        weight_delta = round(curr_pt["max_weight_kg"] - prev_pt["max_weight_kg"], 2)

        if weight_delta > 0:
            rep_trend = {
                "tone": "success",
                "message": (
                    f"Tiến bộ tốt! Mức tạ cao nhất tăng +{weight_delta} kg "
                    f"(từ {prev_pt['max_weight_kg']} kg lên {curr_pt['max_weight_kg']} kg, "
                    f"trung bình {curr_pt['avg_reps']} {unit_short}/set)."
                ),
            }
        elif weight_delta == 0 and rep_delta > 0:
            rep_trend = {
                "tone": "success",
                "message": (
                    f"Đang tăng tiến! {metric_label} tăng +{rep_delta} {unit_short}/set "
                    f"(từ {prev_pt['avg_reps']} lên {curr_pt['avg_reps']} {unit_short}/set ở mức tạ {curr_pt['max_weight_kg']} kg)."
                ),
            }
        elif weight_delta < 0 or rep_delta < 0:
            rep_trend = {
                "tone": "warning",
                "message": (
                    f"Nhẹ hơn buổi trước ({prev_pt['avg_reps']} → {curr_pt['avg_reps']} {unit_short}/set, "
                    f"tạ max {curr_pt['max_weight_kg']} kg) — hãy chú ý nghỉ hồi phục đủ giấc và dinh dưỡng nhé."
                ),
            }
        else:
            rep_trend = {
                "tone": "info",
                "message": (
                    f"Phong độ ổn định ở mức {curr_pt['avg_reps']} {unit_short}/set "
                    f"({curr_pt['max_weight_kg']} kg) — buổi tới có thể {next_step_hint}"
                ),
            }

    for d in reversed(sorted_dates):
        b = by_date[d]
        history.append(
            {
                "date": d.isoformat(),
                "date_display": d.strftime("%d/%m/%Y"),
                "session_name": b["session_name"],
                "total_sets": len(b["sets"]),
                "max_weight_kg": round(b["max_weight_kg"], 2),
                "total_volume_kg": round(b["total_volume_kg"], 2),
                "sets": b["sets"],
            }
        )

    return {
        "exercise_id": exercise_id,
        "has_data": True,
        "max_weight_kg": round(max(0.0, best_weight), 2),
        "max_weight_date": best_weight_date.strftime("%d/%m/%Y") if best_weight_date else None,
        "max_volume_kg": round(max_session_volume, 2),
        "total_sessions": len(sorted_dates),
        "total_sets": total_sets,
        "rep_chart": rep_chart,
        "rep_trend": rep_trend,
        "weight_chart": weight_chart,
        "volume_chart": volume_chart,
        "history": history,
    }


@router.get("/weekly-summary", summary="Tổng quan tuần và khối lượng set theo từng nhóm cơ")
def get_weekly_summary(
    anchor_date: Optional[date] = Query(default=None, description="Ngày mốc trong tuần (YYYY-MM-DD)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    anchor = anchor_date or date.today()
    week_start = anchor - timedelta(days=anchor.weekday())
    week_end = week_start + timedelta(days=6)

    plan = db.query(WorkoutPlan).filter(WorkoutPlan.user_id == current_user.id).first()
    schedule = plan.schedule_json if (plan and isinstance(plan.schedule_json, list)) else []
    has_workout_plan = len(schedule) > 0

    planned_sessions = len(schedule)
    planned_total_sets = 0
    planned_muscles: List[str] = []
    seen_muscles: set[str] = set()

    for sess in schedule:
        for ex_item in sess.get("exercises") or []:
            planned_total_sets += int(ex_item.get("sets") or 3)
            m = ex_item.get("target_muscle")
            if m and m not in seen_muscles:
                seen_muscles.add(m)
                planned_muscles.append(m)
        for m in sess.get("target_muscles") or []:
            if m and m not in seen_muscles:
                seen_muscles.add(m)
                planned_muscles.append(m)

    session_logs = (
        db.query(WorkoutSessionLog)
        .filter(
            WorkoutSessionLog.user_id == current_user.id,
            WorkoutSessionLog.logged_date >= week_start,
            WorkoutSessionLog.logged_date <= week_end,
        )
        .all()
    )
    completed_sessions = len(session_logs)

    set_rows = (
        db.query(ExerciseSetLog, Exercise.target_muscle)
        .join(Exercise, Exercise.id == ExerciseSetLog.exercise_id)
        .filter(
            ExerciseSetLog.user_id == current_user.id,
            ExerciseSetLog.logged_date >= week_start,
            ExerciseSetLog.logged_date <= week_end,
        )
        .all()
    )
    completed_total_sets = len(set_rows)

    muscle_sets_count: Dict[str, int] = {m: 0 for m in planned_muscles}
    for _set_log, target_muscle in set_rows:
        muscle_key = target_muscle or "Other"
        muscle_sets_count[muscle_key] = muscle_sets_count.get(muscle_key, 0) + 1

    muscle_volumes: List[Dict[str, Any]] = []
    for muscle_key, sets_count in muscle_sets_count.items():
        if sets_count == 0:
            vol_status = "not_started"
            status_label = "Chưa tập"
        elif sets_count < 10:
            vol_status = "low"
            status_label = "Chưa đủ"
        elif sets_count <= 20:
            vol_status = "optimal"
            status_label = "Chuẩn"
        else:
            vol_status = "high"
            status_label = "Cao"

        muscle_volumes.append(
            {
                "target_muscle": muscle_key,
                "sets": sets_count,
                "status": vol_status,
                "status_label": status_label,
            }
        )

    muscle_volumes.sort(key=lambda item: (-item["sets"], item["target_muscle"]))

    adherence_pct = (
        min(100.0, round((completed_sessions / planned_sessions) * 100.0, 1))
        if planned_sessions > 0
        else 0.0
    )

    return {
        "has_workout_plan": has_workout_plan,
        "week_start": week_start.isoformat(),
        "week_end": week_end.isoformat(),
        "planned_sessions": planned_sessions,
        "completed_sessions": completed_sessions,
        "adherence_pct": adherence_pct,
        "planned_total_sets": planned_total_sets,
        "completed_total_sets": completed_total_sets,
        "muscle_volumes": muscle_volumes,
    }


def _evaluate_fat_loss_weight_warning(
    fitness_goal: Optional[str],
    weights: List[float],
) -> tuple[int, Optional[Dict[str, Any]]]:
    """
    Đếm số lần tăng cân liên tiếp tính tới lần ghi nhận gần nhất.
    Nếu mục tiêu là 'fat_loss' và tăng cân >= 3 lần liên tiếp thì trả về cảnh báo;
    nếu lần ghi nhận mới nhất giảm hoặc giữ nguyên thì chuỗi kết thúc và không còn cảnh báo.
    """
    consecutive_increases = 0
    for idx in range(len(weights) - 1, 0, -1):
        if weights[idx] > weights[idx - 1]:
            consecutive_increases += 1
        else:
            break

    if (fitness_goal or "").strip().lower() != "fat_loss" or consecutive_increases < 3:
        return consecutive_increases, None

    start_idx = len(weights) - 1 - consecutive_increases
    from_weight = round(weights[start_idx], 1)
    to_weight = round(weights[-1], 1)
    total_gain = round(to_weight - from_weight, 1)

    return consecutive_increases, {
        "active": True,
        "consecutive_increases": consecutive_increases,
        "from_weight_kg": from_weight,
        "to_weight_kg": to_weight,
        "total_gain_kg": total_gain,
        "title": f"Cảnh báo tăng cân {consecutive_increases} lần liên tiếp",
        "message": (
            f"Mục tiêu của bạn là Giảm mỡ (Fat Loss), nhưng cân nặng đã tăng "
            f"{consecutive_increases} lần liên tiếp (+{total_gain} kg, từ {from_weight} kg lên {to_weight} kg). "
            "Hãy kiểm tra lại lượng calo nạp vào, đồ ăn phụ/nước ngọt và độ đều đặn của các buổi tập."
        ),
    }


@router.get("/weight-stats", summary="Thống kê và biểu đồ cân nặng theo từng buổi tập")
def get_weight_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    logs = (
        db.query(WorkoutSessionLog)
        .filter(
            WorkoutSessionLog.user_id == current_user.id,
            WorkoutSessionLog.body_weight_kg.isnot(None),
        )
        .order_by(WorkoutSessionLog.logged_date.asc())
        .all()
    )

    if not logs:
        return {
            "has_data": False,
            "latest_weight_kg": None,
            "latest_date": None,
            "starting_weight_kg": None,
            "total_change_kg": None,
            "recent_change_kg": None,
            "min_weight_kg": None,
            "max_weight_kg": None,
            "total_entries": 0,
            "consecutive_weight_increases": 0,
            "fat_loss_weight_warning": None,
            "chart": [],
            "current_metrics": _build_user_metrics_snapshot(current_user),
        }

    chart: List[Dict[str, Any]] = []
    weights: List[float] = []
    for log in logs:
        w = round(float(log.body_weight_kg), 1)
        weights.append(w)
        chart.append(
            {
                "date": log.logged_date.isoformat(),
                "label": log.logged_date.strftime("%d/%m"),
                "date_display": log.logged_date.strftime("%d/%m/%Y"),
                "body_weight_kg": w,
                "session_name": log.session_name or "",
            }
        )

    latest = weights[-1]
    starting = weights[0]
    total_change = round(latest - starting, 1) if len(weights) >= 2 else 0.0
    recent_change = round(latest - weights[-2], 1) if len(weights) >= 2 else None
    consecutive_increases, fat_loss_weight_warning = _evaluate_fat_loss_weight_warning(
        current_user.fitness_goal,
        weights,
    )

    return {
        "has_data": True,
        "latest_weight_kg": latest,
        "latest_date": logs[-1].logged_date.strftime("%d/%m/%Y"),
        "starting_weight_kg": starting,
        "total_change_kg": total_change,
        "recent_change_kg": recent_change,
        "min_weight_kg": min(weights),
        "max_weight_kg": max(weights),
        "total_entries": len(weights),
        "consecutive_weight_increases": consecutive_increases,
        "fat_loss_weight_warning": fat_loss_weight_warning,
        "chart": chart,
        "current_metrics": _build_user_metrics_snapshot(current_user),
    }


@router.delete("/sessions", summary="Xóa một hoặc nhiều buổi tập đã ghi nhận theo ngày")
def delete_progress_sessions(
    payload: DeleteSessionsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    target_dates = sorted(set(payload.logged_dates))

    db.query(ExerciseSetLog).filter(
        ExerciseSetLog.user_id == current_user.id,
        ExerciseSetLog.logged_date.in_(target_dates),
    ).delete(synchronize_session=False)

    deleted_sessions = (
        db.query(WorkoutSessionLog)
        .filter(
            WorkoutSessionLog.user_id == current_user.id,
            WorkoutSessionLog.logged_date.in_(target_dates),
        )
        .all()
    )
    deleted_dates = sorted([s.logged_date.isoformat() for s in deleted_sessions])
    for sess in deleted_sessions:
        db.delete(sess)

    db.flush()
    _sync_user_metrics_from_latest_weight(db, current_user)
    db.commit()

    return {
        "deleted_count": len(deleted_sessions),
        "deleted_dates": deleted_dates,
        "updated_metrics": _build_user_metrics_snapshot(current_user),
    }

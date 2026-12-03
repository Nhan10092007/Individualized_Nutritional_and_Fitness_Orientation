from datetime import date
from typing import List, Optional

from pydantic import BaseModel, Field


class SetInput(BaseModel):
    """Một hiệp tập gồm mức tạ (kg) và số lần lặp (reps)."""

    weight_kg: float = Field(0.0, ge=0.0, le=1000.0)
    reps: int = Field(0, ge=0, le=500)


class ExerciseSetsInput(BaseModel):
    """Danh sách các hiệp đã tập của một bài tập trong buổi."""

    exercise_id: int = Field(..., gt=0)
    sets: List[SetInput] = Field(default_factory=list)


class SaveDayProgressRequest(BaseModel):
    """Payload lưu nhật ký tập luyện của một ngày theo buổi tập trong lịch."""

    session_index: int = Field(..., ge=0)
    body_weight_kg: Optional[float] = Field(default=None, gt=0.0, le=500.0)
    exercises: List[ExerciseSetsInput] = Field(default_factory=list)


class DeleteSessionsRequest(BaseModel):
    """Danh sách các ngày tập cần xóa khỏi lịch sử tiến độ."""

    logged_dates: List[date] = Field(..., min_length=1)

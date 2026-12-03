from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base, utcnow


class WorkoutSessionLog(Base):
    """Nhật ký hoàn thành 1 buổi tập theo ngày của người dùng."""

    __tablename__ = "workout_session_logs"
    __table_args__ = (
        UniqueConstraint("user_id", "logged_date", name="uq_workout_session_logs_user_date"),
        CheckConstraint(
            "body_weight_kg IS NULL OR body_weight_kg > 0",
            name="ck_workout_session_logs_body_weight_positive",
        ),
        Index("idx_workout_session_logs_user_date", "user_id", "logged_date"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    logged_date = Column(Date, nullable=False)
    session_index = Column(Integer, nullable=False)
    session_name = Column(String(120), nullable=True)
    planned_exercise_count = Column(Integer, nullable=False, default=0)
    completed_exercise_count = Column(Integer, nullable=False, default=0)
    completion_pct = Column(Float, nullable=False, default=0.0)
    body_weight_kg = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    exercise_sets = relationship(
        "ExerciseSetLog",
        back_populates="session_log",
        cascade="all, delete-orphan",
        order_by="(ExerciseSetLog.exercise_id, ExerciseSetLog.set_number)",
    )


class ExerciseSetLog(Base):
    """Nhật ký chi tiết từng hiệp (Set) gồm mức tạ, số reps và volume cho mỗi bài tập."""

    __tablename__ = "exercise_set_logs"
    __table_args__ = (
        CheckConstraint("set_number >= 1", name="ck_exercise_set_logs_set_number"),
        CheckConstraint("weight_kg >= 0", name="ck_exercise_set_logs_weight_non_negative"),
        CheckConstraint("reps >= 0", name="ck_exercise_set_logs_reps_non_negative"),
        Index("idx_exercise_set_logs_user_ex_date", "user_id", "exercise_id", "logged_date"),
        Index("idx_exercise_set_logs_user_date", "user_id", "logged_date"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    session_log_id = Column(
        Integer,
        ForeignKey("workout_session_logs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    exercise_id = Column(Integer, ForeignKey("exercises.id", ondelete="RESTRICT"), nullable=False)
    logged_date = Column(Date, nullable=False)
    set_number = Column(Integer, nullable=False)
    weight_kg = Column(Float, nullable=False, default=0.0)
    reps = Column(Integer, nullable=False, default=0)
    volume_kg = Column(Float, nullable=False, default=0.0)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    session_log = relationship("WorkoutSessionLog", back_populates="exercise_sets")

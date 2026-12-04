import json
from datetime import datetime, timezone

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import BACKEND_DIR, settings


def _resolve_database_url(url: str) -> str:
    """Đảm bảo URL PostgreSQL luôn dùng driver psycopg (v3)."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+psycopg://", 1)
    return url


DATABASE_URL = _resolve_database_url(settings.DATABASE_URL)

# 1. Create the Database Engine (hỗ trợ cả SQLite local lẫn PostgreSQL/Supabase)
_connect_args = (
    {"check_same_thread": False}
    if DATABASE_URL.startswith("sqlite")
    else {"prepare_threshold": None}
)

engine = create_engine(
    DATABASE_URL,
    connect_args=_connect_args,
    pool_pre_ping=True,
    echo=False,  # Set to True if you want to print all raw SQL queries to the terminal
)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

# 2. Session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


# 3. Declarative Base class (SQLAlchemy 2.0 style)
class Base(DeclarativeBase):
    """Base class that all database models will inherit from."""
    pass


def utcnow() -> datetime:
    """Thời điểm hiện tại theo UTC (thay cho datetime.utcnow đã bị deprecated)."""
    return datetime.now(timezone.utc)


def init_db() -> None:
    """Tạo toàn bộ bảng từ các model (thay cho file schema.sql) và bổ sung cột mới nếu thiếu."""
    import app.models  # noqa: F401  # đăng ký toàn bộ model vào Base.metadata

    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    if inspector.has_table("workout_session_logs"):
        existing_cols = {col["name"] for col in inspector.get_columns("workout_session_logs")}
        if "body_weight_kg" not in existing_cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE workout_session_logs ADD COLUMN body_weight_kg FLOAT"))


def seed_catalog_if_empty() -> None:
    """Tự động nạp danh mục thực phẩm & bài tập nếu DB mới khởi tạo còn trống."""
    from app.models.exercise import Exercise
    from app.models.food import Food

    data_dir = BACKEND_DIR / "data"
    foods_json = data_dir / "vietnam_foods_curated.json"
    exercises_json = data_dir / "exercises_65.json"

    db = SessionLocal()
    try:
        inserted = False

        if db.query(Food).count() == 0 and foods_json.exists():
            foods_data = json.loads(foods_json.read_text(encoding="utf-8"))
            for item in foods_data:
                db.add(Food(**item))
            inserted = True

        if db.query(Exercise).count() == 0 and exercises_json.exists():
            exercises_data = json.loads(exercises_json.read_text(encoding="utf-8"))
            for item in exercises_data:
                fields = dict(item)
                fields.pop("id", None)
                fields.pop("met_value", None)
                db.add(Exercise(**fields))
            inserted = True
        elif exercises_json.exists():
            # Đồng bộ video_url từ catalog chuẩn vào các bản ghi bài tập đã tồn tại
            exercises_data = json.loads(exercises_json.read_text(encoding="utf-8"))
            video_by_en = {
                item["name_en"]: item["video_url"]
                for item in exercises_data
                if item.get("name_en") and item.get("video_url")
            }
            if video_by_en:
                for ex in db.query(Exercise).all():
                    target_url = video_by_en.get(ex.name_en)
                    if target_url and ex.video_url != target_url:
                        ex.video_url = target_url
                        inserted = True

        if inserted:
            db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# 5. Database dependency generator
def get_db():
    """
    Yields a database session per HTTP request.
    Automatically closes the session when the request finishes.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

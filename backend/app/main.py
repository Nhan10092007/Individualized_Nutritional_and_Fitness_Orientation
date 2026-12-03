from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db, seed_catalog_if_empty
from app.routers import auth, users, workout, nutrition, exercises, progress

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tự động tạo bảng nếu thiếu và nạp sẵn kho thực phẩm/bài tập nếu DB còn trống
    init_db()
    seed_catalog_if_empty()
    yield


app = FastAPI(title="Fitness & Nutrition API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(workout.router)
app.include_router(nutrition.router)
app.include_router(exercises.router)
app.include_router(progress.router)


@app.get("/health")
def health_check():
    """Health check endpoint cho Render."""
    return {"status": "ok"}


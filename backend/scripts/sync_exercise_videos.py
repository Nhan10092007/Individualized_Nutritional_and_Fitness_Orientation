# backend/scripts/sync_exercise_videos.py
# Python 3.12 / FastAPI + SQLAlchemy / Fitness & Nutrition Backend
"""
Đồng bộ video hướng dẫn bài tập từ thư mục nguồn `edited_videos/` vào:
1. Thư mục tĩnh của frontend: `frontend/public/videos/exercises/<slug>.mp4`
   (tên file ASCII kebab-case an toàn URL & đa nền tảng, không trùng lặp file).
2. Catalog chuẩn: `backend/data/exercises_65.json` (cập nhật `video_url`).
3. Database đang cấu hình (`DATABASE_URL`, mặc định `backend/fitness_app.db`).

4 bài chưa có video riêng được map sang bài cùng chuyển động đã chốt:
- Good Morning (ID 43)         -> Barbell Full Squat
- Clean Deadlift (ID 44)       -> Barbell Deadlift
- Barbell Glute Bridge (ID 47) -> Barbell Hip Thrust
- Glute Kickback (ID 48)       -> Rear Leg Raises
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
DEFAULT_SOURCE_DIR = REPO_DIR.parent / "edited_videos"
DEFAULT_TARGET_DIR = REPO_DIR / "frontend" / "public" / "videos" / "exercises"
EXERCISES_JSON_PATH = BACKEND_DIR / "data" / "exercises_65.json"
VIDEO_URL_PREFIX = "/videos/exercises"

# Map bài tập (theo name_en) -> name_en của bài có video dùng chung
SHARED_VIDEO_FALLBACK_BY_NAME_EN: dict[str, str] = {
    "Good Morning": "Barbell Full Squat",
    "Clean Deadlift": "Barbell Deadlift",
    "Barbell Glute Bridge": "Barbell Hip Thrust",
    "Glute Kickback": "Rear Leg Raises",
}

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def normalize_nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text or "").strip()


def normalize_match_key(text: str) -> str:
    cleaned = normalize_nfc(text).lower()
    cleaned = re.sub(r"[^0-9a-zA-Z\u00C0-\u1EF9]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def slugify_video_name(name_en: str) -> str:
    ascii_text = (
        unicodedata.normalize("NFKD", name_en)
        .encode("ascii", "ignore")
        .decode("ascii")
        .lower()
    )
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
    if not slug:
        raise ValueError(f"Không thể tạo slug hợp lệ cho bài tập: {name_en!r}")
    return slug


def resolve_source_video(
    exercise: dict[str, Any],
    source_by_exact: dict[str, Path],
    source_by_norm: dict[str, Path],
) -> Path | None:
    name_vi = normalize_nfc(str(exercise.get("name_vi") or ""))
    name_en = normalize_nfc(str(exercise.get("name_en") or ""))

    for candidate in (name_vi, f"{name_vi} ({name_en})", name_en):
        if candidate and candidate in source_by_exact:
            return source_by_exact[candidate]

    for candidate in (name_vi, f"{name_vi} ({name_en})", name_en):
        norm_key = normalize_match_key(candidate)
        if norm_key and norm_key in source_by_norm:
            return source_by_norm[norm_key]

    return None


def sync_videos(
    source_dir: Path = DEFAULT_SOURCE_DIR,
    target_dir: Path = DEFAULT_TARGET_DIR,
    exercises_json_path: Path = EXERCISES_JSON_PATH,
    *,
    update_db: bool = True,
) -> dict[str, Any]:
    if not source_dir.exists() or not source_dir.is_dir():
        raise FileNotFoundError(f"Không tìm thấy thư mục video nguồn: {source_dir}")
    if not exercises_json_path.exists():
        raise FileNotFoundError(f"Không tìm thấy catalog bài tập: {exercises_json_path}")

    exercises: list[dict[str, Any]] = json.loads(
        exercises_json_path.read_text(encoding="utf-8")
    )
    exercises_by_en = {
        normalize_nfc(str(item.get("name_en") or "")): item for item in exercises
    }

    source_files = sorted(
        p for p in source_dir.iterdir() if p.is_file() and p.suffix.lower() == ".mp4"
    )
    source_by_exact = {normalize_nfc(p.stem): p for p in source_files}
    source_by_norm = {normalize_match_key(p.stem): p for p in source_files}

    # Bước 1: xác định video trực tiếp cho các bài có file riêng
    direct_video_by_en: dict[str, tuple[Path, str]] = {}
    used_slugs: dict[str, str] = {}

    for item in exercises:
        name_en = normalize_nfc(str(item.get("name_en") or ""))
        if name_en in SHARED_VIDEO_FALLBACK_BY_NAME_EN:
            continue
        src = resolve_source_video(item, source_by_exact, source_by_norm)
        if src is None:
            raise FileNotFoundError(
                f"Thiếu file video trong {source_dir} cho bài tập ID={item.get('id')} ({name_en!r})"
            )
        slug = slugify_video_name(name_en)
        if slug in used_slugs and used_slugs[slug] != name_en:
            raise ValueError(
                f"Trùng slug {slug!r} giữa {used_slugs[slug]!r} và {name_en!r}"
            )
        used_slugs[slug] = name_en
        direct_video_by_en[name_en] = (src, slug)

    # Bước 2: copy các file video duy nhất vào frontend/public/videos/exercises/
    target_dir.mkdir(parents=True, exist_ok=True)
    expected_filenames: set[str] = set()
    copied_count = 0

    for name_en, (src_path, slug) in direct_video_by_en.items():
        dest_name = f"{slug}.mp4"
        dest_path = target_dir / dest_name
        expected_filenames.add(dest_name)
        shutil.copy2(src_path, dest_path)
        copied_count += 1

    # Dọn file .mp4 cũ không còn nằm trong danh sách active
    removed_stale = 0
    for existing in target_dir.glob("*.mp4"):
        if existing.name not in expected_filenames:
            existing.unlink()
            removed_stale += 1

    # Bước 3: gán video_url cho đủ 65 bài (bao gồm 4 bài dùng chung video)
    url_by_name_en: dict[str, str] = {}
    fallback_mappings: list[tuple[int, str, str, str]] = []

    for item in exercises:
        name_en = normalize_nfc(str(item.get("name_en") or ""))
        if name_en in SHARED_VIDEO_FALLBACK_BY_NAME_EN:
            target_en = SHARED_VIDEO_FALLBACK_BY_NAME_EN[name_en]
            if target_en not in direct_video_by_en:
                raise KeyError(
                    f"Fallback target {target_en!r} cho {name_en!r} chưa có video trực tiếp."
                )
            _, slug = direct_video_by_en[target_en]
            url = f"{VIDEO_URL_PREFIX}/{slug}.mp4"
            fallback_mappings.append((int(item.get("id", 0)), name_en, target_en, url))
        else:
            _, slug = direct_video_by_en[name_en]
            url = f"{VIDEO_URL_PREFIX}/{slug}.mp4"

        dest_file = target_dir / f"{slug}.mp4"
        if not dest_file.exists() or dest_file.stat().st_size == 0:
            raise RuntimeError(f"File video đích không hợp lệ: {dest_file}")

        item["video_url"] = url
        url_by_name_en[name_en] = url

    # Ghi lại backend/data/exercises_65.json
    exercises_json_path.write_text(
        json.dumps(exercises, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # Bước 4: cập nhật DB hiện hành qua SQLAlchemy ORM
    db_updated = 0
    db_total = 0
    if update_db:
        from app.database import SessionLocal, init_db
        from app.models.exercise import Exercise

        init_db()
        db = SessionLocal()
        try:
            rows = db.query(Exercise).all()
            db_total = len(rows)
            for row in rows:
                key = normalize_nfc(row.name_en or "")
                new_url = url_by_name_en.get(key)
                if new_url and row.video_url != new_url:
                    row.video_url = new_url
                    db_updated += 1
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    return {
        "total_exercises": len(exercises),
        "unique_videos_copied": copied_count,
        "stale_videos_removed": removed_stale,
        "fallback_mappings": fallback_mappings,
        "db_total": db_total,
        "db_updated": db_updated,
        "target_dir": str(target_dir),
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Sync exercise videos into frontend/public/videos/exercises, exercises_65.json, and DB."
    )
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE_DIR)
    parser.add_argument("--target", type=Path, default=DEFAULT_TARGET_DIR)
    parser.add_argument("--no-db", action="store_true", help="Skip updating the SQLAlchemy database")
    args = parser.parse_args()

    result = sync_videos(
        source_dir=args.source,
        target_dir=args.target,
        update_db=not args.no_db,
    )
    print(f"[+] Đã copy {result['unique_videos_copied']} video vào: {result['target_dir']}")
    if result["stale_videos_removed"]:
        print(f"[+] Đã dọn {result['stale_videos_removed']} file video cũ.")
    print(f"[+] Đã cập nhật video_url cho {result['total_exercises']}/65 bài trong exercises_65.json.")
    for eid, name_en, target_en, url in result["fallback_mappings"]:
        print(f"    -> Fallback ID {eid}: {name_en} -> {target_en} ({url})")
    if not args.no_db:
        print(f"[+] Database: đã cập nhật {result['db_updated']}/{result['db_total']} bản ghi exercises.")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()

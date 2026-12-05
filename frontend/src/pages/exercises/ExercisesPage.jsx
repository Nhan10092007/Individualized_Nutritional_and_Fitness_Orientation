import { ChevronDown, Flame, PlayCircle, RotateCcw, Search, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ExerciseDetailModal from "../../components/exercises/ExerciseDetailModal";
import LibraryBookshelfView from "../../components/exercises/LibraryBookshelfView";
import {
  INTENSITY_LABELS,
  MUSCLE_LABELS,
} from "../../constants/exerciseLabels";
import { useAuth } from "../../context/useAuth";
import { useTheme } from "../../context/useTheme";
import { getApiErrorMessage } from "../../services/api";
import { exerciseService } from "../../services/exerciseService";

const RAW_GH_PREFIX =
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/";
const JSDELIVR_PREFIX =
  "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/";

function getExerciseImageUrls(src) {
  if (!src) return [];
  if (src.startsWith(RAW_GH_PREFIX)) {
    return [src.replace(RAW_GH_PREFIX, JSDELIVR_PREFIX), src];
  }
  return [src];
}

function ExerciseThumbnailImg({ urls, alt }) {
  const [urlIndex, setUrlIndex] = useState(0);
  const currentSrc = urls[urlIndex];

  if (!currentSrc) return null;

  return (
    <div className="exercises-item-thumb-wrap">
      <img
        src={currentSrc}
        alt={alt}
        className="exercises-item-thumb"
        loading="lazy"
        onError={() => setUrlIndex((idx) => idx + 1)}
      />
    </div>
  );
}

function ExerciseThumbnail({ src, alt }) {
  const urls = getExerciseImageUrls(src);
  if (urls.length === 0) return null;
  return <ExerciseThumbnailImg key={src} urls={urls} alt={alt} />;
}

export default function ExercisesPage() {
  const { user } = useAuth();
  const { isMap3D } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedId = searchParams.get("id");

  const initialExercisesCache = exerciseService.peekExercises({});

  const [exercises, setExercises] = useState(() =>
    Array.isArray(initialExercisesCache?.exercises)
      ? initialExercisesCache.exercises
      : []
  );
  const [muscles, setMuscles] = useState(() =>
    Array.isArray(initialExercisesCache?.muscles)
      ? initialExercisesCache.muscles
      : []
  );

  const [searchText, setSearchText] = useState("");
  const [selectedMuscle, setSelectedMuscle] = useState("ALL");
  const [selectedIntensity, setSelectedIntensity] = useState("ALL");
  const [safeOnly, setSafeOnly] = useState(false);

  const [loading, setLoading] = useState(
    () => initialExercisesCache === undefined
  );
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;
    const params = {
      q: searchText.trim() || undefined,
      target_muscle: selectedMuscle !== "ALL" ? selectedMuscle : undefined,
      intensity_level:
        selectedIntensity !== "ALL" ? selectedIntensity : undefined,
      safe_only: safeOnly,
    };

    async function fetchExercises() {
      if (exerciseService.peekExercises(params) === undefined) {
        setLoading(true);
      }
      setError("");
      try {
        const data = await exerciseService.getExercises(params);
        if (!isMounted) return;

        const list = Array.isArray(data?.exercises) ? data.exercises : [];
        setExercises(list);
        setMuscles(Array.isArray(data?.muscles) ? data.muscles : []);
      } catch (err) {
        if (isMounted) {
          setError(
            getApiErrorMessage(err, "Không thể tải danh sách kho bài tập.")
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchExercises();
    return () => {
      isMounted = false;
    };
  }, [searchText, selectedMuscle, selectedIntensity, safeOnly]);

  const selectedExercise = requestedId
    ? exercises.find((ex) => String(ex.id) === String(requestedId)) || null
    : null;

  function handleSelectExercise(ex) {
    setSearchParams({ id: String(ex.id) });
  }

  function handleCloseDetail() {
    setSearchParams({}, { replace: true });
  }

  function handleResetFilters() {
    setSearchText("");
    setSelectedMuscle("ALL");
    setSelectedIntensity("ALL");
    setSafeOnly(false);
  }

  const userConditions = Array.isArray(user?.constraints?.medical_conditions)
    ? user.constraints.medical_conditions
    : [];

  if (isMap3D) {
    return (
      <>
        <LibraryBookshelfView
          exercises={exercises}
          muscles={muscles}
          searchText={searchText}
          onSearchChange={setSearchText}
          selectedIntensity={selectedIntensity}
          onIntensityChange={setSelectedIntensity}
          safeOnly={safeOnly}
          onToggleSafeOnly={() => setSafeOnly((prev) => !prev)}
          userConditions={userConditions}
          onResetFilters={handleResetFilters}
          selectedMuscle={selectedMuscle}
          onSelectMuscle={setSelectedMuscle}
          selectedExercise={selectedExercise}
          onSelectExercise={handleSelectExercise}
          loading={loading}
          error={error}
          renderThumbnail={(ex) => (
            <ExerciseThumbnail src={ex.image} alt={ex.name_en} />
          )}
        />

        <ExerciseDetailModal
          isOpen={Boolean(selectedExercise)}
          exercise={selectedExercise}
          initialTab="instructions"
          onClose={handleCloseDetail}
        />
      </>
    );
  }

  return (
    <div className="dash-stack">
      {/* Header + Search & Intensity Controls in First Block */}
      <section className="dash-hero exercises-hero">
        <div className="exercises-hero-header">
          <div>
            <div className="dash-hero-badges">
              <span className="badge badge-success">
                {exercises.length} bài tập hiển thị
              </span>
            </div>
            <h1 className="dash-hero-title" style={{ marginBottom: 0 }}>
              Kho lưu trữ bài tập
            </h1>
          </div>
        </div>

        <div className="exercises-hero-controls">
          <div className="exercises-search-wrap">
            <Search size={17} className="exercises-control-icon" />
            <input
              id="ex-search"
              type="text"
              className="exercises-search-input"
              placeholder="Tìm theo tên bài tập, dụng cụ, mô tả..."
              aria-label="Tìm kiếm bài tập"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            {searchText && (
              <button
                type="button"
                className="exercises-clear-search"
                onClick={() => setSearchText("")}
                aria-label="Xóa từ khóa"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="exercises-intensity-wrap">
            <Flame size={17} className="exercises-control-icon" />
            <select
              id="ex-intensity"
              className="exercises-intensity-select"
              aria-label="Chọn mức độ vận động"
              value={selectedIntensity}
              onChange={(e) => setSelectedIntensity(e.target.value)}
            >
              <option value="ALL">Tất cả mức độ</option>
              <option value="Light">Mức độ: Nhẹ (Light)</option>
              <option value="Moderate">Mức độ: Trung bình (Moderate)</option>
              <option value="Vigorous">Mức độ: Cao (Vigorous)</option>
            </select>
            <ChevronDown size={16} className="exercises-select-chevron" />
          </div>

          {userConditions.length > 0 && (
            <button
              type="button"
              className={
                safeOnly
                  ? "exercises-safe-toggle active"
                  : "exercises-safe-toggle"
              }
              aria-pressed={safeOnly}
              onClick={() => setSafeOnly((prev) => !prev)}
            >
              <ShieldCheck size={17} />
              <span>An toàn y khoa</span>
            </button>
          )}

          <button
            type="button"
            className="exercises-reset-icon-btn"
            onClick={handleResetFilters}
            title="Đặt lại bộ lọc"
            aria-label="Đặt lại bộ lọc"
          >
            <RotateCcw size={17} />
          </button>
        </div>
      </section>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Muscle Group Cards */}
      <section className="exercises-muscle-section" aria-label="Lọc theo nhóm cơ">
        <div className="exercises-muscle-grid">
          <button
            type="button"
            className={
              selectedMuscle === "ALL"
                ? "exercises-muscle-card active"
                : "exercises-muscle-card"
            }
            onClick={() => setSelectedMuscle("ALL")}
          >
            <span className="exercises-muscle-label">Tất cả nhóm cơ</span>
          </button>

          {muscles.map((muscle) => (
            <button
              key={muscle}
              type="button"
              className={
                selectedMuscle === muscle
                  ? "exercises-muscle-card active"
                  : "exercises-muscle-card"
              }
              onClick={() => setSelectedMuscle(muscle)}
            >
              <span className="exercises-muscle-label">
                {MUSCLE_LABELS[muscle] || muscle}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Exercises Grid */}
      <section className="exercises-main-col">
        {loading ? (
          <div className="card">
            <p className="page-description">Đang tải kho bài tập...</p>
          </div>
        ) : exercises.length === 0 ? (
          <div className="card workout-empty">
            <h2 className="workout-empty-title">
              Không tìm thấy bài tập phù hợp
            </h2>
            <p className="workout-empty-desc">
              Hãy thử xóa bớt từ khóa tìm kiếm hoặc chọn lại bộ lọc nhóm cơ /
              mức độ.
            </p>
          </div>
        ) : (
          <div className="exercises-grid">
            {exercises.map((ex) => {
              const isSelected = selectedExercise?.id === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => handleSelectExercise(ex)}
                  className={[
                    "exercises-item-card",
                    isSelected ? "active" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <ExerciseThumbnail src={ex.image} alt={ex.name_en} />
                  <div className="exercises-item-top">
                    <span className="exercises-item-name">{ex.name_en}</span>
                  </div>
                  <div className="exercises-item-sub">{ex.name_vi}</div>
                  <div className="exercises-item-meta">
                    <span className="badge">
                      {ex.target_muscle
                        ? MUSCLE_LABELS[ex.target_muscle] || ex.target_muscle
                        : ex.category}
                    </span>
                    <span className="badge">
                      {INTENSITY_LABELS[ex.intensity_level] ||
                        ex.intensity_level}
                    </span>
                    {ex.video_url && (
                      <span className="badge exercise-video-badge">
                        <PlayCircle size={12} aria-hidden="true" />
                        <span>Xem video</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Detail View */}
      <ExerciseDetailModal
        isOpen={Boolean(selectedExercise)}
        exercise={selectedExercise}
        initialTab="instructions"
        onClose={handleCloseDetail}
      />
    </div>
  );
}

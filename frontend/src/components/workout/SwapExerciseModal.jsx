import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Search, X } from "lucide-react";
import {
  INTENSITY_LABELS,
  MUSCLE_LABELS,
} from "../../constants/exerciseLabels";
import { getApiErrorMessage } from "../../services/api";
import { exerciseService } from "../../services/exerciseService";

function stripAccents(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function getIntensityPreviewWarning(fitnessLevel, intensityLevel) {
  const level = String(fitnessLevel || "beginner").toLowerCase();
  const intensity = String(intensityLevel || "Moderate").toLowerCase();

  if (level === "beginner" && intensity === "vigorous") {
    return {
      type: "danger",
      text: "Cảnh báo: Cường độ cao đối với người mới",
    };
  }
  if ((level === "experienced" || level === "advanced") && intensity === "light") {
    return {
      type: "easy",
      text: "Cường độ nhẹ so với trình độ hiện tại",
    };
  }
  return null;
}

export default function SwapExerciseModal({
  isOpen,
  targetExercise,
  sessionExerciseIds = [],
  fitnessLevel = "beginner",
  swapping = false,
  swapError = "",
  onSelectExercise,
  onClose,
}) {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [hoveredId, setHoveredId] = useState(null);
  const [pendingExerciseId, setPendingExerciseId] = useState(null);
  const activePendingId = swapping ? pendingExerciseId : null;

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape" && !swapping) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, swapping, onClose]);

  useEffect(() => {
    if (!isOpen || !targetExercise?.target_muscle) return undefined;
    let isMounted = true;

    async function loadCandidates() {
      setLoading(true);
      setError("");
      setSearchTerm("");
      try {
        const data = await exerciseService.getExercises({
          target_muscle: targetExercise.target_muscle,
          safe_only: true,
        });
        if (!isMounted) return;
        setCandidates(Array.isArray(data?.exercises) ? data.exercises : []);
      } catch (err) {
        if (isMounted) {
          setError(
            getApiErrorMessage(err, "Không thể tải danh sách bài tập thay thế.")
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadCandidates();
    return () => {
      isMounted = false;
    };
  }, [isOpen, targetExercise]);

  const excludedIdSet = useMemo(
    () => new Set(sessionExerciseIds.map((id) => String(id))),
    [sessionExerciseIds]
  );

  const filteredCandidates = useMemo(() => {
    const q = stripAccents(searchTerm.trim());
    return candidates.filter((ex) => {
      if (excludedIdSet.has(String(ex.id))) return false;
      if (!q) return true;
      return (
        stripAccents(ex.name_vi || "").includes(q) ||
        stripAccents(ex.name_en || "").includes(q) ||
        stripAccents(ex.equipment || "").includes(q)
      );
    });
  }, [candidates, excludedIdSet, searchTerm]);

  if (!isOpen || !targetExercise) return null;

  const muscleLabel =
    MUSCLE_LABELS[targetExercise.target_muscle] || targetExercise.target_muscle;

  return (
    <div
      className="exercises-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="swap-exercise-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !swapping) onClose();
      }}
    >
      <div className="card exercises-modal-card swap-modal-card">
        <div className="workout-session-header">
          <div>
            <h2 id="swap-exercise-title" className="workout-session-title">
              Đổi bài tập nhóm cơ {muscleLabel}
            </h2>
            <p className="page-description" style={{ margin: "4px 0 0" }}>
              Đang thay thế: <strong>{targetExercise.name}</strong> (chỉ hiển thị
              bài cùng nhóm cơ chính &amp; an toàn với bệnh nền)
            </p>
          </div>
          <button
            type="button"
            className="ex-modal-close-btn"
            onClick={onClose}
            disabled={swapping}
            aria-label="Đóng cửa sổ đổi bài tập"
            title="Đóng"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="swap-modal-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="text"
            className="input"
            placeholder="Tìm theo tên bài tập hoặc dụng cụ..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            disabled={loading || swapping}
          />
        </div>

        {swapError && (
          <div className="alert alert-error" style={{ margin: 0 }}>
            {swapError}
          </div>
        )}

        {loading ? (
          <p className="page-description" style={{ margin: 0 }}>
            Đang tải danh sách bài tập thay thế...
          </p>
        ) : error ? (
          <div className="alert alert-error" style={{ margin: 0 }}>
            {error}
          </div>
        ) : filteredCandidates.length === 0 ? (
          <div className="swap-modal-empty">
            Không còn bài tập thay thế nào khác cho nhóm cơ{" "}
            <strong>{muscleLabel}</strong> (các bài an toàn khác đều đã có trong
            buổi tập hôm nay).
          </div>
        ) : (
          <div className="swap-modal-list">
            {filteredCandidates.map((ex, idx) => {
              const warning = getIntensityPreviewWarning(
                fitnessLevel,
                ex.intensity_level
              );
              const intensityBadgeClass =
                ex.intensity_level === "Vigorous"
                  ? "badge badge-danger"
                  : ex.intensity_level === "Light"
                  ? "badge badge-success"
                  : "badge";
              const isHovered = hoveredId === ex.id;
              const secondaryMuscles = Array.isArray(ex.secondary_muscle)
                ? ex.secondary_muscle
                    .map((m) => MUSCLE_LABELS[m] || m)
                    .filter(Boolean)
                : [];

              return (
                <div
                  key={ex.id}
                  className={`swap-modal-item swap-modal-item-expandable ${
                    isHovered ? "is-hovered" : ""
                  }`}
                  style={{ animationDelay: `${Math.min(idx * 35, 210)}ms` }}
                  onMouseEnter={() => setHoveredId(ex.id)}
                  onMouseLeave={() =>
                    setHoveredId((prev) => (prev === ex.id ? null : prev))
                  }
                  onFocus={() => setHoveredId(ex.id)}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      setHoveredId((prev) => (prev === ex.id ? null : prev));
                    }
                  }}
                >
                  <div className="swap-modal-item-top">
                    <div className="swap-modal-item-info">
                      <div className="swap-modal-item-head">
                        <strong className="swap-modal-item-name">
                          {ex.name_vi || ex.name_en}
                        </strong>
                        <span className={intensityBadgeClass}>
                          {INTENSITY_LABELS[ex.intensity_level] ||
                            ex.intensity_level}
                        </span>
                      </div>
                      <div className="swap-modal-item-sub">
                        <span>{ex.name_en}</span>
                        {ex.equipment && <span>· Dụng cụ: {ex.equipment}</span>}
                      </div>
                      {warning && (
                        <div
                          className={`swap-modal-warning ${
                            warning.type === "danger"
                              ? "workout-intensity-alert-danger"
                              : "workout-intensity-alert-easy"
                          }`}
                        >
                          {warning.type === "danger" ? (
                            <AlertTriangle size={14} aria-hidden="true" />
                          ) : (
                            <CheckCircle2 size={14} aria-hidden="true" />
                          )}
                          <span>{warning.text}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary swap-modal-choose-btn"
                      disabled={swapping}
                      onClick={() => {
                        setPendingExerciseId(ex.id);
                        onSelectExercise(ex.id);
                      }}
                    >
                      {activePendingId === ex.id && (
                        <Loader2
                          size={14}
                          className="workout-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {activePendingId === ex.id ? "Đang đổi..." : "Chọn bài này"}
                      </span>
                    </button>
                  </div>

                  {/* Khung thông số trượt mượt khi hover đồng bộ với SwapFoodModal */}
                  <div className="swap-hover-drawer" aria-hidden={!isHovered}>
                    <div className="swap-hover-stat-grid swap-hover-ex-grid">
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name swap-stat-pro">
                          Nhóm cơ chính
                        </span>
                        <span className="swap-stat-val">
                          {MUSCLE_LABELS[ex.target_muscle] ||
                            ex.target_muscle ||
                            muscleLabel}
                        </span>
                      </div>
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name swap-stat-carb">
                          Cường độ
                        </span>
                        <span className="swap-stat-val">
                          {INTENSITY_LABELS[ex.intensity_level] ||
                            ex.intensity_level ||
                            "Trung bình"}
                        </span>
                      </div>
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name swap-stat-fat">
                          Dụng cụ
                        </span>
                        <span className="swap-stat-val">
                          {ex.equipment || "Trọng lượng cơ thể"}
                        </span>
                      </div>
                      {secondaryMuscles.length > 0 && (
                        <div className="swap-hover-stat">
                          <span className="swap-stat-name">Cơ hỗ trợ</span>
                          <span className="swap-stat-val">
                            {secondaryMuscles.slice(0, 2).join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

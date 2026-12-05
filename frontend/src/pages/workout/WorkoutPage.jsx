import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Dumbbell,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import ToastNotice from "../../components/common/ToastNotice";
import ExerciseDetailModal from "../../components/exercises/ExerciseDetailModal";
import SwapExerciseModal from "../../components/workout/SwapExerciseModal";
import { INTENSITY_LABELS, MUSCLE_LABELS } from "../../constants/exerciseLabels";
import { useAuth } from "../../context/useAuth";
import { getApiErrorMessage } from "../../services/api";
import { exerciseService } from "../../services/exerciseService";
import { workoutService } from "../../services/workoutService";

const GOAL_LABELS = {
  fat_loss: "Giảm mỡ",
  muscle_gain: "Tăng cơ",
  maintain: "Duy trì vóc dáng",
  general_fitness: "Thể lực tổng quát",
};

const LEVEL_LABELS = {
  beginner: "Mới bắt đầu",
  experienced: "Có kinh nghiệm",
  advanced: "Nâng cao",
};

const BUBBLE_ANIMATION_MS = 1650;
const TAB_TRANSITION_MS = 300;

function formatSessionName(sessionName, fallbackSplit) {
  const cleaned = String(sessionName || "")
    .replace(/\s*[-–]?\s*Session\s*\d*/gi, "")
    .trim();
  return cleaned || fallbackSplit || "Buổi tập";
}

function formatExerciseName(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  const match = raw.match(/\(([^)]+)\)\s*$/);
  if (match && /[a-zA-Z]/.test(match[1])) {
    return match[1].trim();
  }
  if (/^plank\b/i.test(raw)) return "Plank";
  return raw;
}

function extractVietnameseSubname(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  const match = raw.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (match && /[a-zA-Z]/.test(match[2])) {
    return match[1].trim();
  }
  return "";
}

function isPlankExercise(ex) {
  if (!ex) return false;
  const explicitMins = Number(ex.duration_minutes);
  if (Number.isFinite(explicitMins) && explicitMins > 0) return true;
  return /\bplank\b/i.test(String(ex.name || ""));
}

function getExerciseVolumeDisplay(ex) {
  if (isPlankExercise(ex)) {
    const explicitMins = Number(ex?.duration_minutes);
    const mins =
      Number.isFinite(explicitMins) && explicitMins > 0 ? explicitMins : 1;
    return {
      cardLabel: `${ex?.sets}×${mins} phút`,
      amount: mins,
      unit: "phút",
      mobileLabel: "Hiệp × Thời gian",
    };
  }
  return {
    cardLabel: `${ex?.sets}×${ex?.reps}`,
    amount: ex?.reps,
    unit: "lần",
    mobileLabel: "Hiệp × Lần",
  };
}

function getExerciseWarning(ex, fitnessLevel) {
  if (!ex) return null;
  if (ex.medical_warning) {
    return {
      type: "danger",
      label: ex.medical_warning.label || "Không phù hợp bệnh nền",
      message:
        ex.medical_warning.message ||
        "Bài tập này không an toàn với bệnh lý nền trong hồ sơ hiện tại. Hãy đổi bài hoặc sinh lại lịch tập.",
    };
  }
  if (!ex.is_swapped) return null;

  const level = String(fitnessLevel || "beginner").toLowerCase();
  const intensity = String(ex.intensity_level || "Moderate").toLowerCase();
  if (level === "beginner" && intensity === "vigorous") {
    return {
      type: "danger",
      label: "Cảnh báo: Cường độ cao cho người mới",
      message:
        "Ưu tiên mức tạ nhẹ và giữ chuẩn kỹ thuật để tránh quá tải.",
    };
  }
  if (
    (level === "experienced" || level === "advanced") &&
    intensity === "light"
  ) {
    return {
      type: "easy",
      label: "Cường độ nhẹ so với trình độ",
      message: "Phù hợp để phục hồi hoặc tăng số lần lặp.",
    };
  }
  return null;
}

function getOptimalGridCols(count) {
  if (count <= 1) return 1;
  if (count === 2) return 2;
  if (count === 4) return 4;
  return 3; // 3 buổi -> 3x1; 5-6 buổi -> 3x2 rộng rãi, dễ đọc
}

function WorkoutLoadingSkeleton() {
  return (
    <div className="dash-stack" aria-busy="true" aria-label="Đang tải lịch tập">
      <div className="dash-kpi-grid">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="dash-kpi-card workout-skeleton-card">
            <div className="workout-skeleton-line sm" />
            <div className="workout-skeleton-line lg" />
            <div className="workout-skeleton-line md" />
          </div>
        ))}
      </div>
      <div className="card">
        <div className="workout-skeleton-line md" style={{ marginBottom: 14 }} />
        <div className="workout-week-grid" style={{ "--session-cols": 3 }}>
          {[1, 2, 3].map((n) => (
            <div key={n} className="workout-day-card workout-skeleton-card">
              <div className="workout-skeleton-line sm" />
              <div className="workout-skeleton-line md" />
              <div className="workout-skeleton-line lg" />
              <div className="workout-skeleton-line md" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function WorkoutPage() {
  const { user } = useAuth();
  const initialCache = workoutService.peekWorkoutPlan();
  const initialPlan = initialCache?.workout_plan || null;

  const [plan, setPlan] = useState(() => initialPlan);
  const [hasPlan, setHasPlan] = useState(() =>
    Boolean(initialCache?.has_plan && initialPlan)
  );
  const [createdAt, setCreatedAt] = useState(
    () => initialCache?.created_at || null
  );
  const [selectedSessionIdx, setSelectedSessionIdx] = useState(0);
  const [exitingSessionIdx, setExitingSessionIdx] = useState(null);

  const [loading, setLoading] = useState(() => initialCache === undefined);
  const [generating, setGenerating] = useState(false);
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false);
  const [isBubbleAnimating, setIsBubbleAnimating] = useState(false);
  const [generationKey, setGenerationKey] = useState(0);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [modalExercise, setModalExercise] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState(null);
  const [swapping, setSwapping] = useState(false);
  const [recentlySwappedKey, setRecentlySwappedKey] = useState(null);
  const exerciseCacheRef = useRef({});
  const activeExerciseReqRef = useRef(0);
  const bubbleTimerRef = useRef(null);
  const tabTimerRef = useRef(null);
  const swapHighlightTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
      if (tabTimerRef.current) clearTimeout(tabTimerRef.current);
      if (swapHighlightTimerRef.current) clearTimeout(swapHighlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!confirmGenerateOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape") setConfirmGenerateOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmGenerateOpen]);

  function handleSelectSessionCard(nextIdx) {
    if (nextIdx === selectedSessionIdx) return;
    if (tabTimerRef.current) clearTimeout(tabTimerRef.current);
    setExitingSessionIdx(selectedSessionIdx);
    setSelectedSessionIdx(nextIdx);
    tabTimerRef.current = setTimeout(() => {
      setExitingSessionIdx(null);
      tabTimerRef.current = null;
    }, TAB_TRANSITION_MS);
  }

  async function handleOpenExercise(exerciseId) {
    if (!exerciseId) return;
    setModalOpen(true);
    setModalError("");

    const cached =
      exerciseCacheRef.current[exerciseId] ||
      exerciseService.peekExerciseById(exerciseId);
    if (cached) {
      exerciseCacheRef.current[exerciseId] = cached;
      setModalExercise(cached);
      setModalLoading(false);
      return;
    }

    const reqId = ++activeExerciseReqRef.current;
    setModalExercise(null);
    setModalLoading(true);
    try {
      const detail = await exerciseService.getExerciseById(exerciseId);
      exerciseCacheRef.current[exerciseId] = detail;
      if (activeExerciseReqRef.current === reqId) {
        setModalExercise(detail);
      }
    } catch (err) {
      if (activeExerciseReqRef.current === reqId) {
        setModalError(
          getApiErrorMessage(err, "Không thể tải chi tiết bài tập.")
        );
      }
    } finally {
      if (activeExerciseReqRef.current === reqId) {
        setModalLoading(false);
      }
    }
  }

  function handleCloseModal() {
    activeExerciseReqRef.current += 1;
    setModalOpen(false);
    setModalLoading(false);
    setModalError("");
  }

  function handleOpenSwap(dayKey, exerciseIndex, exercise) {
    setError("");
    setSwapTarget({
      day: dayKey,
      exerciseIndex,
      exercise,
    });
    setSwapModalOpen(true);
  }

  function handleCloseSwap() {
    if (swapping) return;
    setError("");
    setSwapModalOpen(false);
    setSwapTarget(null);
  }

  async function handleConfirmSwap(newExerciseId) {
    if (!swapTarget || swapping) return;
    setSwapping(true);
    setError("");
    setSuccessMsg("");
    try {
      const data = await workoutService.swapExercise({
        day: swapTarget.day,
        exercise_index: swapTarget.exerciseIndex,
        new_exercise_id: newExerciseId,
      });
      if (data?.workout_plan) {
        setPlan(data.workout_plan);
      }
      const flashKey = `${swapTarget.day}-${swapTarget.exerciseIndex}`;
      setRecentlySwappedKey(flashKey);
      if (swapHighlightTimerRef.current) clearTimeout(swapHighlightTimerRef.current);
      swapHighlightTimerRef.current = setTimeout(() => {
        setRecentlySwappedKey(null);
        swapHighlightTimerRef.current = null;
      }, 1200);
      setCreatedAt(new Date().toISOString());
      setSwapModalOpen(false);
      setSwapTarget(null);
      setSuccessMsg("Đã thay đổi bài tập thành công!");
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể đổi bài tập. Vui lòng thử lại.")
      );
    } finally {
      setSwapping(false);
    }
  }

  useEffect(() => {
    let isMounted = true;

    async function fetchPlan() {
      if (workoutService.peekWorkoutPlan() === undefined) {
        setLoading(true);
      }
      setError("");
      try {
        const data = await workoutService.getWorkoutPlan();
        if (!isMounted) return;
        const loadedPlan = data?.workout_plan || null;
        setHasPlan(Boolean(data?.has_plan && loadedPlan));
        setPlan(loadedPlan);
        setCreatedAt(data?.created_at || null);
        if (loadedPlan?.weekly_schedule?.length) {
          setSelectedSessionIdx((prev) =>
            prev >= 0 && prev < loadedPlan.weekly_schedule.length ? prev : 0
          );
        }
      } catch (err) {
        if (isMounted) {
          setError(
            getApiErrorMessage(err, "Không thể tải lịch tập luyện hiện tại.")
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchPlan();
    return () => {
      isMounted = false;
    };
  }, []);

  function handleRequestGenerate() {
    if (generating || isBubbleAnimating) return;
    if (hasPlan) {
      setConfirmGenerateOpen(true);
    } else {
      handleGenerate();
    }
  }

  async function handleGenerate() {
    if (generating || isBubbleAnimating) return;
    setConfirmGenerateOpen(false);
    setError("");
    setSuccessMsg("");
    setGenerating(true);
    try {
      const data = await workoutService.generateWorkoutPlan();
      const generatedPlan = data?.workout_plan || null;
      setPlan(generatedPlan);
      setHasPlan(Boolean(generatedPlan));
      setCreatedAt(new Date().toISOString());
      setExitingSessionIdx(null);
      if (generatedPlan?.weekly_schedule?.length) {
        setSelectedSessionIdx(0);
      }
      setGenerationKey((prev) => prev + 1);
      setIsBubbleAnimating(true);
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = setTimeout(() => {
        setIsBubbleAnimating(false);
        bubbleTimerRef.current = null;
      }, BUBBLE_ANIMATION_MS);
      setSuccessMsg("Đã cập nhật thành công");
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể sinh lịch tập. Vui lòng thử lại.")
      );
    } finally {
      setGenerating(false);
    }
  }

  const targets = user?.plan_targets || {};
  const constraints = user?.constraints || {};
  const medicalConditions = Array.isArray(constraints.medical_conditions)
    ? constraints.medical_conditions
    : [];
  const weeklySchedule = Array.isArray(plan?.weekly_schedule)
    ? plan.weekly_schedule
    : [];

  const sessionByDay = Object.fromEntries(
    weeklySchedule.map((session) => [session.day, session])
  );
  const safeSelectedIdx =
    selectedSessionIdx >= 0 && selectedSessionIdx < weeklySchedule.length
      ? selectedSessionIdx
      : 0;
  const selectedSession = weeklySchedule[safeSelectedIdx] || null;
  const exitingSession =
    exitingSessionIdx !== null
      ? weeklySchedule[exitingSessionIdx] || null
      : null;
  const isGenerateDisabled = generating || isBubbleAnimating || loading;

  const avgDuration =
    weeklySchedule.length > 0
      ? (
          weeklySchedule.reduce(
            (sum, s) => sum + Number(s.actual_duration_mins || 0),
            0
          ) / weeklySchedule.length
        ).toFixed(1)
      : "0";

  const totalExercisesWeek = weeklySchedule.reduce(
    (sum, s) => sum + Number(s.exercise_count || s.exercises?.length || 0),
    0
  );

  const medicalWarningCount = weeklySchedule.reduce(
    (sum, s) =>
      sum + (s.exercises || []).filter((ex) => Boolean(ex?.medical_warning)).length,
    0
  );

  function renderSessionDetailSection(
    sessionIdx,
    session,
    shouldBubbleAnimate = false
  ) {
    const bubbleClass = shouldBubbleAnimate ? " bubble-drop-item" : "";
    const bubbleStyle = shouldBubbleAnimate
      ? { animationDelay: "0.2s" }
      : undefined;

    if (!session) return null;

    const headingId = `workout-session-heading-${sessionIdx}`;
    const exercisesList = session.exercises || [];

    return (
      <section className={`card workout-detail-card${bubbleClass}`} style={bubbleStyle}>
        <div className="workout-session-header">
          <div>
            <h2 id={headingId} className="workout-session-title">
              Buổi {sessionIdx + 1} —{" "}
              {formatSessionName(session.session_name, plan.split_type)}
            </h2>
            <div className="tag-list" style={{ marginTop: "8px" }}>
              {(session.target_muscles || []).map((muscle) => (
                <span key={muscle} className="badge">
                  {MUSCLE_LABELS[muscle] || muscle}
                </span>
              ))}
            </div>
          </div>

          <div className="workout-session-meta">
            <span className="badge badge-success workout-num">
              <Clock size={13} aria-hidden="true" />
              <span>
                {session.actual_duration_mins} / {session.max_allowed_mins} phút
              </span>
            </span>
            <span className="badge workout-num">
              <Dumbbell size={13} aria-hidden="true" />
              <span>{session.exercise_count ?? exercisesList.length} bài tập</span>
            </span>
          </div>
        </div>

        <div
          className="workout-table-wrap"
          tabIndex={0}
          role="region"
          aria-labelledby={headingId}
        >
          <table className="workout-table">
            <thead>
              <tr>
                <th scope="col" style={{ width: "52px" }}>
                  #
                </th>
                <th scope="col">Bài tập</th>
                <th scope="col">Nhóm cơ &amp; Cường độ</th>
                <th scope="col">Hiệp × Lần</th>
                <th scope="col">Nghỉ &amp; Thời lượng</th>
                <th scope="col" style={{ width: "120px" }}>
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {exercisesList.map((ex, eIdx) => {
                const warning = getExerciseWarning(ex, targets.fitness_level);
                const rowWarningClass =
                  warning?.type === "danger"
                    ? "workout-row-warning-danger"
                    : warning?.type === "easy"
                    ? "workout-row-warning-easy"
                    : "";
                const displayName = formatExerciseName(ex.name);
                const viSubname = extractVietnameseSubname(ex.name);
                const volume = getExerciseVolumeDisplay(ex);
                const isLast = eIdx === exercisesList.length - 1;
                const estMins =
                  ex.estimated_time_seconds != null
                    ? `${(ex.estimated_time_seconds / 60).toFixed(1)} phút`
                    : null;

                const isJustSwapped =
                  recentlySwappedKey === `${session.day}-${eIdx}`;
                const combinedRowClass = [
                  rowWarningClass,
                  isJustSwapped ? "swap-row-updated" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <tr
                    key={`${ex.exercise_id}-${eIdx}`}
                    className={combinedRowClass}
                  >
                    <td data-label="STT" className="workout-col-idx">
                      <span className="workout-idx-pill workout-num">
                        {eIdx + 1}
                      </span>
                    </td>

                    <th scope="row" className="workout-ex-name">
                      <div className="workout-ex-cell-wrap">
                        <button
                          type="button"
                          className="workout-ex-link"
                          onClick={() => handleOpenExercise(ex.exercise_id)}
                        >
                          {displayName}
                        </button>
                        {viSubname && (
                          <span className="workout-ex-subname">{viSubname}</span>
                        )}
                        {warning && (
                          <div
                            className={
                              warning.type === "danger"
                                ? "workout-intensity-alert-danger"
                                : "workout-intensity-alert-easy"
                            }
                            role="status"
                          >
                            {warning.type === "danger" ? (
                              <AlertTriangle size={14} aria-hidden="true" />
                            ) : (
                              <CheckCircle2 size={14} aria-hidden="true" />
                            )}
                            <div className="workout-alert-copy">
                              <strong>{warning.label}</strong>
                              <span>{warning.message}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </th>

                    <td data-label="Nhóm cơ & Cường độ">
                      <div className="tag-list">
                        <span className="badge">
                          {MUSCLE_LABELS[ex.target_muscle] || ex.target_muscle}
                        </span>
                        {ex.intensity_level && (
                          <span
                            className={
                              ex.intensity_level === "Vigorous"
                                ? "badge badge-danger"
                                : ex.intensity_level === "Light"
                                ? "badge badge-success"
                                : "badge badge-accent"
                            }
                          >
                            {INTENSITY_LABELS[ex.intensity_level] ||
                              ex.intensity_level}
                          </span>
                        )}
                      </div>
                    </td>

                    <td data-label={volume.mobileLabel} className="workout-num">
                      <span className="workout-sets-reps">
                        <strong>{ex.sets}</strong> hiệp ×{" "}
                        <strong>{volume.amount}</strong> {volume.unit}
                      </span>
                    </td>

                    <td data-label="Nghỉ & Thời lượng" className="workout-num">
                      <div className="workout-timing-cell">
                        <span>
                          Nghỉ hiệp <strong>{ex.rest_seconds ?? 120}s</strong>
                          {!isLast
                            ? ` · Chuyển bài ${ex.rest_between_exercises_seconds ?? 120}s`
                            : " · Bài cuối buổi"}
                        </span>
                        {estMins && (
                          <span className="workout-timing-est">
                            <Clock size={12} aria-hidden="true" />
                            <span>Dự kiến ~{estMins}</span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td data-label="Thao tác" className="workout-col-action">
                      <button
                        type="button"
                        className="workout-swap-btn"
                        aria-label={`Đổi bài tập ${displayName}`}
                        onClick={() => handleOpenSwap(session.day, eIdx, ex)}
                      >
                        <ArrowLeftRight size={14} aria-hidden="true" />
                        <span>Đổi bài</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const gridCols = getOptimalGridCols(weeklySchedule.length);

  return (
    <div className="dash-stack workout-page-root">
      {/* Header / Hero */}
      <section className="dash-hero workout-hero">
        <div className="workout-hero-main">
          <div className="dash-hero-badges">
            <span className="badge badge-success">
              Mục tiêu: {GOAL_LABELS[targets.fitness_goal] || "Chưa thiết lập"}
            </span>
            <span className="badge">
              Trình độ: {LEVEL_LABELS[targets.fitness_level] || "Mới bắt đầu"}
            </span>
          </div>
          <h1 className="dash-hero-title">Lịch tập luyện cá nhân hóa</h1>
        </div>

        <div className="dash-hero-actions workout-hero-actions">
          {hasPlan && weeklySchedule.length > 0 && (
            <Link
              to="/progress"
              className="btn workout-action-btn workout-progress-cta"
            >
              <ClipboardCheck size={15} aria-hidden="true" />
              <span>Ghi nhận tập hôm nay</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
          <Link to="/profile" className="btn btn-secondary workout-action-btn">
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Điều chỉnh thông số</span>
          </Link>
          <button
            type="button"
            className="btn btn-primary workout-action-btn"
            onClick={handleRequestGenerate}
            disabled={isGenerateDisabled}
          >
            {generating ? (
              <Loader2 size={15} className="workout-spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={15} aria-hidden="true" />
            )}
            <span>
              {generating
                ? "Đang sinh lịch tập..."
                : isBubbleAnimating
                ? "Đang hiển thị lịch tập..."
                : hasPlan
                ? "Sinh lại lịch tập mới"
                : "Tạo lịch tập ngay"}
            </span>
          </button>
        </div>
      </section>

      {error && <div className="alert alert-error">{error}</div>}
      <ToastNotice message={successMsg} onClose={() => setSuccessMsg("")} />

      {loading ? (
        <WorkoutLoadingSkeleton />
      ) : !hasPlan || weeklySchedule.length === 0 ? (
        <div className="card workout-empty">
          <div className="workout-empty-icon" aria-hidden="true">
            <Dumbbell size={28} />
          </div>
          <h2 className="workout-empty-title">Bạn chưa có lịch tập nào</h2>
          <p className="workout-empty-desc">
            Nhấn nút <strong>Tạo lịch tập ngay</strong> để hệ thống phân tích số
            ngày rảnh, trình độ và bệnh lý nền trong hồ sơ nhằm tạo lịch tập
            tuần phù hợp nhất cho bạn.
          </p>
          <button
            type="button"
            className="btn btn-primary workout-action-btn"
            onClick={handleRequestGenerate}
            disabled={isGenerateDisabled}
          >
            {generating ? (
              <Loader2 size={15} className="workout-spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={15} aria-hidden="true" />
            )}
            <span>
              {generating
                ? "Đang sinh lịch tập..."
                : isBubbleAnimating
                ? "Đang hiển thị lịch tập..."
                : "Tạo lịch tập ngay"}
            </span>
          </button>
        </div>
      ) : (
        <div key={`workout-gen-${generationKey}`} className="dash-stack">
          {medicalWarningCount > 0 && (
            <div className="alert alert-error" role="alert">
              Có <strong>{medicalWarningCount}</strong> bài tập trong lịch hiện
              tại không phù hợp với bệnh nền trong hồ sơ mới của bạn. Hãy bấm{" "}
              <strong>Đổi bài</strong> ở các dòng được đánh dấu đỏ hoặc bấm{" "}
              <strong>Sinh lại lịch tập mới</strong>.
            </div>
          )}

          {/* Summary KPI Grid */}
          <section
            className={
              generationKey > 0
                ? "dash-kpi-grid workout-kpi-grid bubble-drop-item"
                : "dash-kpi-grid workout-kpi-grid"
            }
          >
            <div className="dash-kpi-card workout-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">Mô hình chia lịch</span>
                <span className="workout-kpi-icon primary" aria-hidden="true">
                  <Layers size={16} />
                </span>
              </div>
              <div className="dash-kpi-value">{plan.split_type}</div>
            </div>

            <div className="dash-kpi-card workout-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">Tổng số buổi / tuần</span>
                <span className="workout-kpi-icon accent" aria-hidden="true">
                  <Dumbbell size={16} />
                </span>
              </div>
              <div className="dash-kpi-value workout-num">
                {plan.total_sessions || weeklySchedule.length} buổi
              </div>
              <div className="dash-kpi-sub workout-num">
                <span>Tổng {totalExercisesWeek} lượt bài tập trong tuần</span>
              </div>
            </div>

            <div className="dash-kpi-card workout-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">Thời lượng trung bình</span>
                <span className="workout-kpi-icon amber" aria-hidden="true">
                  <Clock size={16} />
                </span>
              </div>
              <div className="dash-kpi-value workout-num">
                {avgDuration} phút
              </div>
              <div className="dash-kpi-sub workout-num">
                <span>
                  Giới hạn tối đa:{" "}
                  {weeklySchedule[0]?.max_allowed_mins ||
                    targets.session_duration_mins ||
                    45}{" "}
                  phút/buổi
                </span>
              </div>
            </div>

            <div className="dash-kpi-card workout-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">Kiểm soát an toàn</span>
                <span className="workout-kpi-icon primary" aria-hidden="true">
                  <ShieldCheck size={16} />
                </span>
              </div>
              <div className="dash-kpi-value workout-num">
                {medicalConditions.length > 0
                  ? `${medicalConditions.length} bệnh nền`
                  : "An toàn đầy đủ"}
              </div>
              <div className="dash-kpi-sub">
                <span>
                  {createdAt
                    ? `Cập nhật: ${new Date(createdAt).toLocaleDateString("vi-VN")}`
                    : "Đã lưu vào hệ thống"}
                </span>
              </div>
            </div>
          </section>

          {/* Session Overview Frame */}
          <section
            className={generationKey > 0 ? "card bubble-drop-item" : "card"}
            style={generationKey > 0 ? { animationDelay: "0.1s" } : undefined}
          >
            <div className="workout-week-header">
              <div>
                <h2 className="workout-week-title">
                  Lộ trình {weeklySchedule.length} buổi tập
                </h2>
              </div>
            </div>

            <div
              className="workout-week-grid"
              style={{ "--session-cols": gridCols }}
            >
              {weeklySchedule.map((session, sIdx) => {
                const isActive = safeSelectedIdx === sIdx;
                const muscleSummary = (session.target_muscles || [])
                  .map((m) => MUSCLE_LABELS[m] || m)
                  .join(" · ");
                const exercisesInSession = session.exercises || [];
                const exerciseCount =
                  session.exercise_count ?? exercisesInSession.length ?? 0;
                const splitLabel = formatSessionName(
                  session.session_name,
                  plan.split_type
                );
                const actualMins = Number(session.actual_duration_mins || 0);
                const maxMins = Number(
                  session.max_allowed_mins ||
                    targets.session_duration_mins ||
                    45
                );
                const durationPct =
                  maxMins > 0
                    ? Math.min(100, Math.round((actualMins / maxMins) * 100))
                    : 0;
                const durationTone =
                  maxMins > 0 && actualMins > maxMins
                    ? "is-over"
                    : durationPct >= 85
                    ? "is-high"
                    : "is-normal";

                return (
                  <div
                    key={`${session.day || "session"}-${sIdx}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isActive}
                    onClick={() => handleSelectSessionCard(sIdx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectSessionCard(sIdx);
                      }
                    }}
                    className={[
                      "workout-day-card",
                      "has-session",
                      isActive ? "active" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <div className="workout-day-head">
                      <span className="workout-day-name">Buổi {sIdx + 1}</span>
                      <span className="workout-day-pill">{splitLabel}</span>
                    </div>

                    <div className="workout-day-summary">
                      <span className="workout-day-muscles">
                        {muscleSummary}
                      </span>
                    </div>

                    <ul className="workout-day-exercises">
                      {exercisesInSession.map((ex, eIdx) => {
                        const displayName = formatExerciseName(ex.name);
                        const volume = getExerciseVolumeDisplay(ex);
                        const warning = getExerciseWarning(
                          ex,
                          targets.fitness_level
                        );
                        const itemWarnClass =
                          warning?.type === "danger"
                            ? " is-warning-danger"
                            : warning?.type === "easy"
                            ? " is-warning-easy"
                            : "";
                        return (
                          <li
                            key={`${ex.exercise_id}-${eIdx}`}
                            className={`workout-day-ex-item${itemWarnClass}`}
                          >
                            {warning && (
                              <span
                                className={`workout-day-ex-indicator ${warning.type}`}
                                aria-label={warning.label}
                              >
                                {warning.type === "danger" ? (
                                  <AlertTriangle size={12} aria-hidden="true" />
                                ) : (
                                  <CheckCircle2 size={12} aria-hidden="true" />
                                )}
                              </span>
                            )}
                            <button
                              type="button"
                              className="workout-day-ex-name workout-day-ex-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenExercise(ex.exercise_id);
                              }}
                            >
                              {displayName}
                            </button>
                            <span className="workout-day-ex-sets workout-num">
                              {volume.cardLabel}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="workout-day-footer">
                      <div className="workout-day-meta workout-num">
                        <span>{exerciseCount} bài tập</span>
                        <span className="workout-day-duration">
                          <Clock size={12} aria-hidden="true" />
                          <span>
                            {actualMins} / {maxMins} phút
                          </span>
                        </span>
                      </div>
                      <div
                        className="workout-duration-track"
                        role="progressbar"
                        aria-valuenow={actualMins}
                        aria-valuemin={0}
                        aria-valuemax={maxMins}
                        aria-label={`Thời lượng buổi ${sIdx + 1}: ${actualMins} trên ${maxMins} phút`}
                      >
                        <div
                          className={`workout-duration-fill ${durationTone}`}
                          style={{ width: `${durationPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Selected Session Detail with 0.3s tab transition */}
          <div className="tab-transition-stage">
            {exitingSessionIdx !== null && exitingSession && (
              <div
                key={`workout-exit-${exitingSessionIdx}`}
                className="tab-page-pane tab-page-exit"
                aria-hidden="true"
              >
                {renderSessionDetailSection(
                  exitingSessionIdx,
                  exitingSession,
                  false
                )}
              </div>
            )}
            <div
              key={`workout-active-${safeSelectedIdx}`}
              className={
                exitingSessionIdx !== null
                  ? "tab-page-pane tab-page-enter"
                  : "tab-page-pane"
              }
            >
              {renderSessionDetailSection(
                safeSelectedIdx,
                selectedSession,
                generationKey > 0 && exitingSessionIdx === null
              )}
            </div>
          </div>
        </div>
      )}

      <ExerciseDetailModal
        isOpen={modalOpen}
        exercise={modalExercise}
        loading={modalLoading}
        error={modalError}
        onClose={handleCloseModal}
      />

      <SwapExerciseModal
        isOpen={swapModalOpen}
        targetExercise={swapTarget?.exercise || null}
        sessionExerciseIds={
          swapTarget
            ? (sessionByDay[swapTarget.day]?.exercises || []).map(
                (item) => item.exercise_id
              )
            : []
        }
        fitnessLevel={targets.fitness_level || "beginner"}
        swapping={swapping}
        swapError={error}
        onSelectExercise={handleConfirmSwap}
        onClose={handleCloseSwap}
      />

      {confirmGenerateOpen && (
        <div
          className="progress-summary-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-regen-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmGenerateOpen(false);
          }}
        >
          <div className="card progress-summary-card" style={{ maxWidth: 460 }}>
            <h2 id="confirm-regen-title" className="progress-summary-title">
              Xác nhận sinh lại lịch tập mới?
            </h2>
            <p className="page-description" style={{ margin: "4px 0 0" }}>
              Lịch tập tuần hiện tại (bao gồm các bài bạn đã đổi) sẽ được thay
              thế bằng lịch mới. Lịch sử các buổi tập bạn đã ghi nhận trong mục{" "}
              <strong>Tiến độ</strong> vẫn được giữ nguyên.
            </p>
            <div
              className="progress-summary-footer"
              style={{ gap: 10, marginTop: 12 }}
            >
              <button
                type="button"
                className="btn btn-secondary workout-action-btn"
                onClick={() => setConfirmGenerateOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary workout-action-btn"
                onClick={handleGenerate}
              >
                Xác nhận sinh lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

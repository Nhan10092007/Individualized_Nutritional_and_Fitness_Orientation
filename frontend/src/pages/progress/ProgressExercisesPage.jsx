import { ArrowLeft, Calendar, ChevronRight, Scale, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ToastNotice from "../../components/common/ToastNotice";
import ExerciseDetailModal from "../../components/exercises/ExerciseDetailModal";
import { MUSCLE_LABELS } from "../../constants/exerciseLabels";
import { useAuth } from "../../context/useAuth";
import { getApiErrorMessage } from "../../services/api";
import { progressService } from "../../services/progressService";

const WEEKDAY_NAMES = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
];

function formatViDateWithWeekday(ymd, fallbackDisplay) {
  if (!ymd) return fallbackDisplay || "";
  const [y, m, d] = String(ymd).split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (Number.isNaN(dt.getTime())) return fallbackDisplay || ymd;
  const wd = WEEKDAY_NAMES[dt.getDay()];
  return `${wd}, ${fallbackDisplay || `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`}`;
}

function formatNumber(val) {
  const num = Number(val || 0);
  if (Number.isInteger(num)) return num.toLocaleString("vi-VN");
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

export default function ProgressExercisesPage() {
  const { refreshProfile } = useAuth();
  const initialLoggedCache = progressService.peekLoggedExercises();
  const [sessionsByDate, setSessionsByDate] = useState(() =>
    Array.isArray(initialLoggedCache?.sessions_by_date)
      ? initialLoggedCache.sessions_by_date
      : []
  );
  const [totalExercisesCount, setTotalExercisesCount] = useState(() =>
    Number(initialLoggedCache?.total || 0)
  );
  const [loading, setLoading] = useState(() => initialLoggedCache === undefined);
  const [error, setError] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedDates, setSelectedDates] = useState([]);
  const [deleting, setDeleting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState(null);

  const loadLoggedExercises = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await progressService.getLoggedExercises();
      setSessionsByDate(
        Array.isArray(data?.sessions_by_date) ? data.sessions_by_date : []
      );
      setTotalExercisesCount(Number(data?.total || 0));
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể tải lịch sử lưu trữ buổi tập.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function initLoad() {
      try {
        const data = await progressService.getLoggedExercises();
        if (!isMounted) return;
        setSessionsByDate(
          Array.isArray(data?.sessions_by_date) ? data.sessions_by_date : []
        );
        setTotalExercisesCount(Number(data?.total || 0));
      } catch (err) {
        if (!isMounted) return;
        setError(
          getApiErrorMessage(err, "Không thể tải lịch sử lưu trữ buổi tập.")
        );
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }
    initLoad();
    return () => {
      isMounted = false;
    };
  }, []);

  function handleToggleSelectionMode() {
    setSelectionMode((prev) => !prev);
    setSelectedDates([]);
  }

  function handleToggleDate(loggedDate) {
    setSelectedDates((prev) =>
      prev.includes(loggedDate)
        ? prev.filter((d) => d !== loggedDate)
        : [...prev, loggedDate]
    );
  }

  async function handleDeleteSelected() {
    if (selectedDates.length === 0 || deleting) return;
    setDeleting(true);
    setError("");
    try {
      const res = await progressService.deleteSessions(selectedDates);
      const count = Number(res?.deleted_count ?? selectedDates.length);
      setToastMsg(`Đã xóa ${count} buổi tập đã chọn.`);
      setSelectionMode(false);
      setSelectedDates([]);
      await Promise.all([loadLoggedExercises(), refreshProfile()]);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể xóa các buổi tập đã chọn.")
      );
    } finally {
      setDeleting(false);
    }
  }

  function handleOpenExercise(item) {
    setSelectedExercise(item);
    setModalOpen(true);
  }

  return (
    <div className="dash-stack">
      {toastMsg && (
        <ToastNotice message={toastMsg} onClose={() => setToastMsg("")} />
      )}
      {error && <div className="alert alert-error">{error}</div>}

      <section className="card progress-unified-card">
        <div className="progress-unified-section progress-exercises-header-card">
          <div className="progress-exercises-header-top">
            <Link to="/progress" className="progress-back-link">
              <ArrowLeft size={16} />
              <span>Quay lại Tiến độ</span>
            </Link>

            <div className="progress-archive-actions">
              <span className="badge badge-success">
                {sessionsByDate.length} buổi tập đã ghi nhận ·{" "}
                {totalExercisesCount} bài tập
              </span>

              {sessionsByDate.length > 0 && !selectionMode && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleToggleSelectionMode}
                >
                  <Trash2 size={14} />
                  <span>Chọn để xóa</span>
                </button>
              )}

              {selectionMode && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleToggleSelectionMode}
                    disabled={deleting}
                  >
                    <X size={14} />
                    <span>Hủy</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={handleDeleteSelected}
                    disabled={selectedDates.length === 0 || deleting}
                  >
                    <Trash2 size={14} />
                    <span>
                      {deleting
                        ? "Đang xóa..."
                        : `Xóa đã chọn (${selectedDates.length})`}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="progress-exercises-title-row">
            <div>
              <h1 className="progress-cal-month">Các buổi tập đã ghi nhận</h1>
              <p className="progress-cal-sub">
                Các buổi tập đã lưu được sắp xếp theo từng ngày. Bấm vào từng
                bài tập để xem biểu đồ mức tạ, volume và lịch sử chi tiết.
              </p>
            </div>
          </div>
        </div>

        <div className="progress-unified-divider">
          {loading ? (
            <div className="progress-unified-section">
              <p className="page-description" style={{ margin: 0 }}>
                Đang tải lịch sử các ngày tập...
              </p>
            </div>
          ) : sessionsByDate.length === 0 ? (
            <div className="progress-unified-section workout-empty">
              <h2 className="workout-empty-title">
                Chưa có buổi tập nào được lưu trữ
              </h2>
              <p className="workout-empty-desc">
                Hãy quay lại trang Tiến độ, chọn một ngày trên lịch và lưu các
                set tập để xem lại lịch sử theo ngày tại đây.
              </p>
              <Link to="/progress" className="btn btn-primary">
                Quay lại ghi nhận buổi tập
              </Link>
            </div>
          ) : (
            <div className="progress-archive-days">
              {sessionsByDate.map((dayGroup) => {
                const isSelected = selectedDates.includes(dayGroup.logged_date);
                return (
                  <div
                    key={dayGroup.logged_date}
                    className={
                      isSelected
                        ? "progress-archive-day-card selected"
                        : "progress-archive-day-card"
                    }
                  >
                    <div
                      className={
                        selectionMode
                          ? "progress-archive-day-head selectable"
                          : "progress-archive-day-head"
                      }
                      onClick={
                        selectionMode
                          ? () => handleToggleDate(dayGroup.logged_date)
                          : undefined
                      }
                    >
                      <div className="progress-archive-day-title">
                        {selectionMode && (
                          <input
                            type="checkbox"
                            className="progress-archive-checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleDate(dayGroup.logged_date)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Chọn buổi tập ngày ${dayGroup.date_display}`}
                          />
                        )}
                        <span className="progress-archive-day-date">
                          <Calendar size={15} aria-hidden="true" />
                          <span>
                            {formatViDateWithWeekday(
                              dayGroup.logged_date,
                              dayGroup.date_display
                            )}
                          </span>
                        </span>
                        <span className="progress-archive-day-session">
                          Buổi {dayGroup.session_number} — {dayGroup.session_name}
                        </span>
                      </div>

                      <div className="progress-archive-day-badges">
                        {dayGroup.body_weight_kg != null && (
                          <span className="badge progress-weight-badge">
                            <Scale size={13} aria-hidden="true" />
                            <span>{formatNumber(dayGroup.body_weight_kg)} kg</span>
                          </span>
                        )}
                        <span className="badge badge-success">
                          {Math.round(dayGroup.completion_pct || 0)}% hoàn thành
                        </span>
                        <span className="badge">
                          {dayGroup.exercises.length} bài · {dayGroup.total_sets}{" "}
                          sets
                        </span>
                      </div>
                    </div>

                    <div className="progress-ex-vertical-list">
                      {dayGroup.exercises.map((item) => {
                        const isPlank =
                          Number(item.id || item.exercise_id) === 58 ||
                          /\bplank\b/i.test(
                            String(item.name_en || item.name_vi || "")
                          );
                        const repsSummary = (item.sets || [])
                          .map((s) => s.reps)
                          .join(", ");
                        return (
                          <button
                            key={`${dayGroup.logged_date}-${item.id}`}
                            type="button"
                            className="progress-ex-list-row"
                            onClick={() => handleOpenExercise(item)}
                          >
                            <div className="progress-ex-list-left">
                              <div className="progress-ex-list-name">
                                {item.name_en}
                              </div>
                              <div className="progress-ex-list-sub">
                                <span>{item.name_vi}</span>
                                <span>·</span>
                                <span>
                                  {MUSCLE_LABELS[item.target_muscle] ||
                                    item.target_muscle}
                                </span>
                              </div>
                            </div>

                            <div className="progress-ex-list-right">
                              <span className="progress-ex-list-metric">
                                Tạ cao nhất:{" "}
                                <strong>
                                  {formatNumber(item.max_weight_kg)} kg
                                </strong>
                              </span>
                              <span className="progress-ex-list-metric muted">
                                {item.sets_count} sets
                                {repsSummary
                                  ? ` (${repsSummary} ${isPlank ? "phút" : "reps"})`
                                  : ""}
                              </span>
                              <ChevronRight
                                size={18}
                                className="progress-ex-list-arrow"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <ExerciseDetailModal
        isOpen={modalOpen}
        exercise={selectedExercise}
        hideMedicalTab
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}

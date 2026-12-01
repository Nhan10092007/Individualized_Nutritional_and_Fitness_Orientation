import { ArrowLeft, Calendar, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ExerciseDetailModal from "../../components/exercises/ExerciseDetailModal";
import { MUSCLE_LABELS } from "../../constants/exerciseLabels";
import { getApiErrorMessage } from "../../services/api";
import { progressService } from "../../services/progressService";

function formatNumber(val) {
  const num = Number(val || 0);
  if (Number.isInteger(num)) return num.toLocaleString("vi-VN");
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

export default function ProgressExercisesPage() {
  const [sessionsByDate, setSessionsByDate] = useState([]);
  const [totalExercisesCount, setTotalExercisesCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function loadLoggedExercises() {
      setLoading(true);
      setError("");
      try {
        const data = await progressService.getLoggedExercises();
        if (isMounted) {
          setSessionsByDate(
            Array.isArray(data?.sessions_by_date) ? data.sessions_by_date : []
          );
          setTotalExercisesCount(Number(data?.total || 0));
        }
      } catch (err) {
        if (isMounted) {
          setError(
            getApiErrorMessage(
              err,
              "Không thể tải lịch sử lưu trữ buổi tập."
            )
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadLoggedExercises();
    return () => {
      isMounted = false;
    };
  }, []);

  function handleOpenExercise(item) {
    setSelectedExercise(item);
    setModalOpen(true);
  }

  return (
    <div className="dash-stack">
      {error && <div className="alert alert-error">{error}</div>}

      <section className="card progress-unified-card">
        <div className="progress-unified-section progress-exercises-header-card">
          <div className="progress-exercises-header-top">
            <Link to="/progress" className="progress-back-link">
              <ArrowLeft size={16} />
              <span>Quay lại Tiến độ</span>
            </Link>

            <span className="badge badge-success">
              {sessionsByDate.length} buổi tập đã ghi nhận ·{" "}
              {totalExercisesCount} bài tập
            </span>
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
              {sessionsByDate.map((dayGroup) => (
                <div
                  key={dayGroup.logged_date}
                  className="progress-archive-day-card"
                >
                  <div className="progress-archive-day-head">
                    <div className="progress-archive-day-title">
                      <span className="progress-archive-day-date">
                        <Calendar size={15} aria-hidden="true" />
                        <span>{dayGroup.date_display}</span>
                      </span>
                      <span className="progress-archive-day-session">
                        Buổi {dayGroup.session_number} — {dayGroup.session_name}
                      </span>
                    </div>

                    <div className="progress-archive-day-badges">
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
                            <span className="progress-ex-list-metric">
                              Volume:{" "}
                              <strong>
                                {formatNumber(item.total_volume_kg)} kg
                              </strong>
                            </span>
                            <span className="progress-ex-list-metric muted">
                              {item.sets_count} sets
                              {repsSummary ? ` (${repsSummary} reps)` : ""}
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
              ))}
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

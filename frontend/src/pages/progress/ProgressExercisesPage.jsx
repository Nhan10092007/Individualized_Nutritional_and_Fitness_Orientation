import { ArrowLeft, ChevronRight, Dumbbell } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ExerciseDetailModal from "../../components/exercises/ExerciseDetailModal";
import { MUSCLE_LABELS } from "../../constants/exerciseLabels";
import { getApiErrorMessage } from "../../services/api";
import { progressService } from "../../services/progressService";

function formatViDateShort(ymd) {
  if (!ymd) return "-";
  const [y, m, d] = String(ymd).split("-");
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y}`;
}

function formatNumber(val) {
  const num = Number(val || 0);
  if (Number.isInteger(num)) return num.toLocaleString("vi-VN");
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

export default function ProgressExercisesPage() {
  const [exercises, setExercises] = useState([]);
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
          setExercises(Array.isArray(data?.exercises) ? data.exercises : []);
        }
      } catch (err) {
        if (isMounted) {
          setError(
            getApiErrorMessage(
              err,
              "Không thể tải danh sách bài tập đã ghi nhận."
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
              {exercises.length} bài tập đã ghi nhận
            </span>
          </div>

          <div className="progress-exercises-title-row">
            <span className="progress-cal-icon-wrap">
              <Dumbbell size={18} />
            </span>
            <div>
              <h1 className="progress-cal-month">Exercises</h1>
              <p className="progress-cal-sub">
                Danh sách các bài tập bạn đã tập. Bấm vào từng bài để xem biểu đồ
                mức tạ, volume và lịch sử chi tiết.
              </p>
            </div>
          </div>
        </div>

        <div className="progress-unified-divider">
          {loading ? (
            <div className="progress-unified-section">
              <p className="page-description" style={{ margin: 0 }}>
                Đang tải danh sách bài tập...
              </p>
            </div>
          ) : exercises.length === 0 ? (
            <div className="progress-unified-section workout-empty">
              <h2 className="workout-empty-title">
                Chưa có bài tập nào được ghi nhận
              </h2>
              <p className="workout-empty-desc">
                Hãy quay lại trang Tiến độ, chọn một ngày trên lịch và lưu các
                set tập để theo dõi tại đây.
              </p>
              <Link to="/progress" className="btn btn-primary">
                Quay lại ghi nhận buổi tập
              </Link>
            </div>
          ) : (
            <div className="progress-ex-vertical-list">
              {exercises.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="progress-ex-list-row"
                  onClick={() => handleOpenExercise(item)}
                >
                  <div className="progress-ex-list-left">
                    <div className="progress-ex-list-name">{item.name_en}</div>
                    <div className="progress-ex-list-sub">
                      <span>{item.name_vi}</span>
                      <span>·</span>
                      <span>
                        {MUSCLE_LABELS[item.target_muscle] || item.target_muscle}
                      </span>
                    </div>
                  </div>

                  <div className="progress-ex-list-right">
                    <span className="progress-ex-list-metric">
                      Tạ cao nhất:{" "}
                      <strong>{formatNumber(item.max_weight_kg)} kg</strong>
                    </span>
                    <span className="progress-ex-list-metric">
                      Volume cao nhất:{" "}
                      <strong>
                        {formatNumber(item.max_session_volume_kg)} kg
                      </strong>
                    </span>
                    <span className="progress-ex-list-metric muted">
                      {item.sessions_count} buổi · {item.total_sets} sets
                    </span>
                    <span className="progress-ex-list-metric muted">
                      Gần nhất: {formatViDateShort(item.last_logged_date)}
                    </span>
                    <ChevronRight size={18} className="progress-ex-list-arrow" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <ExerciseDetailModal
        isOpen={modalOpen}
        exercise={selectedExercise}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}

import {
  Calendar,
  History,
  PlayCircle,
  ShieldAlert,
  TrendingUp,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CONDITION_LABELS,
  INTENSITY_LABELS,
  MUSCLE_LABELS,
} from "../../constants/exerciseLabels";
import { progressService } from "../../services/progressService";

const MODAL_TABS = [
  { key: "overview", label: "Tổng quan", icon: TrendingUp },
  { key: "history", label: "Lịch sử", icon: History },
  { key: "instructions", label: "Video & Hướng dẫn", icon: PlayCircle },
  { key: "medical", label: "Chống chỉ định y khoa", icon: ShieldAlert },
];

function resolveInitialTab(initialTab, hideMedicalTab) {
  const allowed = hideMedicalTab
    ? MODAL_TABS.filter((tab) => tab.key !== "medical")
    : MODAL_TABS;
  if (allowed.some((tab) => tab.key === initialTab)) {
    return initialTab;
  }
  return "overview";
}

function formatNumber(value) {
  const num = Number(value || 0);
  if (Number.isInteger(num)) return num.toLocaleString("vi-VN");
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

function ExerciseDetailModalInner({
  exercise,
  loading,
  error,
  refreshKey,
  hideMedicalTab,
  initialTab = "overview",
  onClose,
}) {
  const [activeTab, setActiveTab] = useState(() =>
    resolveInitialTab(initialTab, hideMedicalTab)
  );
  const [progressData, setProgressData] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);

  const visibleTabs = hideMedicalTab
    ? MODAL_TABS.filter((tab) => tab.key !== "medical")
    : MODAL_TABS;

  const exerciseId = exercise?.id;

  useEffect(() => {
    if (!exerciseId) return undefined;
    let isMounted = true;

    async function loadExerciseProgress() {
      setProgressLoading(true);
      try {
        const data = await progressService.getExerciseProgress(exerciseId);
        if (isMounted) {
          setProgressData(data);
        }
      } catch {
        if (isMounted) {
          setProgressData(null);
        }
      } finally {
        if (isMounted) {
          setProgressLoading(false);
        }
      }
    }

    loadExerciseProgress();
    return () => {
      isMounted = false;
    };
  }, [exerciseId, refreshKey]);

  const primaryMuscle = exercise?.target_muscle
    ? MUSCLE_LABELS[exercise.target_muscle] || exercise.target_muscle
    : "Toàn thân / Cardio";

  const secondaryMuscles =
    Array.isArray(exercise?.secondary_muscle) && exercise.secondary_muscle.length > 0
      ? exercise.secondary_muscle.map((m) => MUSCLE_LABELS[m] || m).join(", ")
      : "Không có";

  const intensityText = exercise?.intensity_level
    ? INTENSITY_LABELS[exercise.intensity_level] || exercise.intensity_level
    : "-";

  const isPlank = /\bplank\b/i.test(
    String(exercise?.name_en || exercise?.name_vi || "")
  );

  const maxAvgReps =
    progressData?.rep_chart?.length > 0
      ? Math.max(...progressData.rep_chart.map((pt) => Number(pt.avg_reps || 0)))
      : 0;

  const repTrendMessage = progressData?.rep_trend?.message
    ? isPlank
      ? progressData.rep_trend.message
          .replace(/Rep trung bình/g, "Thời gian giữ trung bình")
          .replace(/rep\/set/gi, "phút/set")
          .replace(/\bthử thêm 1–2 rep\b/gi, "tăng thêm thời gian giữ")
          .replace(/\brep\b/gi, "phút")
      : progressData.rep_trend.message
    : "";

  return (
    <div className="card exercises-modal-card">
      {/* Top 4-Tab Bar + Close Button */}
      <div className="ex-modal-topbar">
        <div className="ex-modal-tabs" role="tablist" aria-label="Thông tin bài tập">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={isActive ? "ex-modal-tab active" : "ex-modal-tab"}
                onClick={() => setActiveTab(tab.key)}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="ex-modal-close-btn"
          onClick={onClose}
          aria-label="Đóng cửa sổ"
          title="Đóng"
        >
          <X size={18} />
        </button>
      </div>

      {loading ? (
        <p className="page-description" style={{ margin: 0 }}>
          Đang tải thông tin bài tập...
        </p>
      ) : error ? (
        <div className="alert alert-error" style={{ margin: 0 }}>
          {error}
        </div>
      ) : exercise ? (
        <div className="ex-modal-body">
          {/* TAB 1: TỔNG QUAN */}
          {activeTab === "overview" && (
            <div className="ex-modal-section-stack">
              {/* Tên bài tập & thông tin nhóm cơ chính, nhóm cơ phụ, cường độ ngay bên dưới */}
              <div className="ex-modal-title-block">
                <h2 id="exercise-detail-title" className="ex-modal-title">
                  {exercise.name_en}
                </h2>
                {exercise.name_vi && (
                  <p className="ex-modal-subtitle">{exercise.name_vi}</p>
                )}

                <div className="ex-modal-inline-info">
                  <div className="ex-modal-inline-row">
                    <span className="ex-modal-inline-label">Nhóm cơ chính:</span>
                    <span className="ex-modal-inline-val">{primaryMuscle}</span>
                  </div>
                  <div className="ex-modal-inline-row">
                    <span className="ex-modal-inline-label">Nhóm cơ phụ:</span>
                    <span className="ex-modal-inline-val">{secondaryMuscles}</span>
                  </div>
                  <div className="ex-modal-inline-row">
                    <span className="ex-modal-inline-label">Cường độ:</span>
                    <span className="ex-modal-inline-val">{intensityText}</span>
                  </div>
                </div>
              </div>

              {/* Biểu đồ Tăng tiến Rep (hoặc Phút với Plank), Mức tạ & Volume */}
              {progressLoading ? (
                <div className="ex-modal-empty-chart">
                  {isPlank
                    ? "Đang tải dữ liệu thống kê thời gian giữ và mức tạ..."
                    : "Đang tải dữ liệu thống kê tiến độ, mức tạ và volume..."}
                </div>
              ) : progressData?.has_data ? (
                <>
                  {repTrendMessage && (
                    <div
                      className={`ex-modal-trend-banner tone-${progressData.rep_trend?.tone || "info"}`}
                    >
                      {repTrendMessage}
                    </div>
                  )}

                  {/* Đồ thị 1: Phút TB / Set (Plank) hoặc Rep TB / Set (bài thường) */}
                  <div className="ex-modal-chart-card">
                    <div className="ex-modal-chart-head">
                      <h3 className="ex-modal-chart-title">
                        {isPlank
                          ? "Biểu đồ Tăng tiến (Phút TB / Set)"
                          : "Biểu đồ Tăng tiến (Rep TB / Set)"}
                      </h3>
                      <span className="ex-modal-chart-peak rep">
                        TB cao nhất: {formatNumber(maxAvgReps)}{" "}
                        {isPlank ? "phút/set" : "rep/set"}
                      </span>
                    </div>
                    <div className="ex-modal-chart-box">
                      <ResponsiveContainer width="100%" height={220}>
                        <AreaChart
                          data={progressData.rep_chart || []}
                          margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                        >
                          <defs>
                            <linearGradient id="repFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.25} />
                              <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 12, fill: "#64748b" }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            tickMargin={10}
                            padding={{ left: 16, right: 16 }}
                          />
                          <YAxis
                            allowDecimals={isPlank}
                            unit={isPlank ? " phút" : " rep"}
                            tick={{ fontSize: 12, fill: "#64748b" }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            width={isPlank ? 68 : 62}
                          />
                          <Tooltip
                            formatter={(val, _name, item) => [
                              `${formatNumber(val)} ${
                                isPlank ? "phút/set" : "rep/set"
                              } (Tạ max: ${formatNumber(
                                item?.payload?.max_weight_kg
                              )} kg)`,
                              "Trung bình",
                            ]}
                            labelFormatter={(lbl, payload) =>
                              payload?.[0]?.payload?.date || lbl
                            }
                          />
                          <Area
                            type="monotone"
                            dataKey="avg_reps"
                            stroke="#7c3aed"
                            strokeWidth={2.5}
                            fill="url(#repFill)"
                            dot={{ r: 4, fill: "#7c3aed", strokeWidth: 2, stroke: "#fff" }}
                            activeDot={{ r: 6 }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Đồ thị 2: Mức tạ theo ngày */}
                  <div className="ex-modal-chart-card">
                    <div className="ex-modal-chart-head">
                      <h3 className="ex-modal-chart-title">
                        Biểu đồ Mức tạ (kg)
                      </h3>
                      <span className="ex-modal-chart-peak weight">
                        Mức tạ cao nhất: {formatNumber(progressData.max_weight_kg)} kg
                        {progressData.max_weight_date
                          ? ` (${progressData.max_weight_date})`
                          : ""}
                      </span>
                    </div>
                    <div className="ex-modal-chart-box">
                      <ResponsiveContainer width="100%" height={220}>
                        <AreaChart
                          data={progressData.weight_chart || []}
                          margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                        >
                          <defs>
                            <linearGradient id="weightFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
                              <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 12, fill: "#64748b" }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            tickMargin={10}
                            padding={{ left: 16, right: 16 }}
                          />
                          <YAxis
                            unit=" kg"
                            tick={{ fontSize: 12, fill: "#64748b" }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            width={62}
                          />
                          <Tooltip
                            formatter={(val) => [`${formatNumber(val)} kg`, "Mức tạ cao nhất"]}
                            labelFormatter={(lbl, payload) =>
                              payload?.[0]?.payload?.date || lbl
                            }
                          />
                          <Area
                            type="monotone"
                            dataKey="max_weight_kg"
                            stroke="#059669"
                            strokeWidth={2.5}
                            fill="url(#weightFill)"
                            dot={{ r: 4, fill: "#059669", strokeWidth: 2, stroke: "#fff" }}
                            activeDot={{ r: 6 }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Đồ thị 3: Volume theo ngày (ẩn với Plank) */}
                  {!isPlank && (
                    <div className="ex-modal-chart-card">
                      <div className="ex-modal-chart-head">
                        <h3 className="ex-modal-chart-title">
                          Biểu đồ Volume (kg)
                        </h3>
                        <span className="ex-modal-chart-peak volume">
                          Volume cao nhất: {formatNumber(progressData.max_volume_kg)} kg
                        </span>
                      </div>
                      <div className="ex-modal-chart-box">
                        <ResponsiveContainer width="100%" height={220}>
                          <AreaChart
                            data={progressData.volume_chart || []}
                            margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                          >
                            <defs>
                              <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                                <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 12, fill: "#64748b" }}
                              axisLine={{ stroke: "#cbd5e1" }}
                              tickMargin={10}
                              padding={{ left: 16, right: 16 }}
                            />
                            <YAxis
                              tick={{ fontSize: 12, fill: "#64748b" }}
                              axisLine={{ stroke: "#cbd5e1" }}
                              width={62}
                            />
                            <Tooltip
                              formatter={(val) => [`${formatNumber(val)} kg`, "Tổng Volume"]}
                              labelFormatter={(lbl, payload) =>
                                payload?.[0]?.payload?.date || lbl
                              }
                            />
                            <Area
                              type="monotone"
                              dataKey="total_volume_kg"
                              stroke="#2563eb"
                              strokeWidth={2.5}
                              fill="url(#volumeFill)"
                              dot={{ r: 4, fill: "#2563eb", strokeWidth: 2, stroke: "#fff" }}
                              activeDot={{ r: 6 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="ex-modal-empty-chart">
                  Chưa có dữ liệu tập luyện cho bài tập này. Hãy ghi nhận buổi
                  tập trong trang <strong>Tiến độ</strong> để theo dõi{" "}
                  {isPlank
                    ? "biểu đồ thời gian giữ (phút) và mức tạ."
                    : "biểu đồ tăng tiến, mức tạ và volume."}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LỊCH SỬ */}
          {activeTab === "history" && (
            <div className="ex-modal-section-stack">
              <div className="ex-modal-tab-intro">
                <h2 id="exercise-detail-title" className="ex-modal-title-sm">
                  {exercise.name_en} — Lịch sử tập luyện
                </h2>
                {exercise.name_vi && (
                  <p className="ex-modal-subtitle">{exercise.name_vi}</p>
                )}
              </div>

              {progressLoading ? (
                <p className="page-description" style={{ margin: 0 }}>
                  Đang tải lịch sử tập luyện...
                </p>
              ) : progressData?.history?.length > 0 ? (
                <div className="ex-modal-history-list">
                  {progressData.history.map((entry) => (
                    <div key={entry.date} className="ex-modal-history-card">
                      <div className="ex-modal-history-head">
                        <div className="ex-modal-history-date">
                          <Calendar size={15} />
                          <span>{entry.date_display}</span>
                          {entry.session_name && (
                            <span className="ex-modal-history-session">
                              · {entry.session_name}
                            </span>
                          )}
                        </div>
                        <div className="ex-modal-history-badges">
                          <span className="badge badge-success">
                            {entry.total_sets} sets
                          </span>
                          <span className="badge">
                            Tạ max: {formatNumber(entry.max_weight_kg)} kg
                          </span>
                          {!isPlank && (
                            <span className="badge">
                              Volume: {formatNumber(entry.total_volume_kg)} kg
                            </span>
                          )}
                        </div>
                      </div>

                      <table className="ex-modal-history-table">
                        <thead>
                          <tr>
                            <th>Set</th>
                            <th>Mức tạ</th>
                            <th>{isPlank ? "Thời gian" : "Số reps"}</th>
                            {!isPlank && <th>Volume</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {entry.sets.map((s) => (
                            <tr key={s.set_number}>
                              <td>Hiệp {s.set_number}</td>
                              <td>{formatNumber(s.weight_kg)} kg</td>
                              <td>
                                {isPlank
                                  ? `${formatNumber(s.reps)} phút`
                                  : `${s.reps} lần`}
                              </td>
                              {!isPlank && (
                                <td>{formatNumber(s.volume_kg)} kg</td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ex-modal-empty-chart">
                  Chưa có lịch sử ghi nhận nào cho bài tập này.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: HƯỚNG DẪN KỸ THUẬT */}
          {activeTab === "instructions" && (
            <div className="ex-modal-section-stack">
              <div className="ex-modal-tab-intro">
                <h2 id="exercise-detail-title" className="ex-modal-title-sm">
                  {exercise.name_en} — Hướng dẫn kỹ thuật
                </h2>
                {exercise.name_vi && (
                  <p className="ex-modal-subtitle">{exercise.name_vi}</p>
                )}
              </div>

              {/* Video hướng dẫn kỹ thuật */}
              <div
                className={`ex-modal-video-slot${
                  exercise.video_url && /\.(mp4|webm|ogg)(\?.*)?$/i.test(exercise.video_url)
                    ? " has-video"
                    : ""
                }`}
              >
                {exercise.video_url ? (
                  /\.(mp4|webm|ogg)(\?.*)?$/i.test(exercise.video_url) ? (
                    <video
                      src={exercise.video_url}
                      controls
                      loop
                      playsInline
                      preload="metadata"
                      className="exercises-media-video"
                    />
                  ) : (
                    <div className="ex-modal-video-placeholder">
                      <PlayCircle size={36} strokeWidth={1.6} />
                      <a
                        href={exercise.video_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary"
                      >
                        Mở video hướng dẫn
                      </a>
                    </div>
                  )
                ) : (
                  <div className="ex-modal-video-placeholder">
                    <PlayCircle size={34} strokeWidth={1.5} />
                    <span className="ex-modal-video-label">
                      Khu vực video hướng dẫn bài tập
                    </span>
                  </div>
                )}
              </div>

              <div className="exercises-detail-section">
                <h3 className="exercises-detail-heading">
                  Mô tả &amp; Lưu ý kỹ thuật
                </h3>
                <p className="exercises-detail-text">
                  {exercise.description || "Chưa có mô tả chi tiết."}
                </p>
              </div>

              <div className="exercises-detail-section">
                <h3 className="exercises-detail-heading">
                  Hướng dẫn thực hiện từng bước
                </h3>
                {exercise.instructions?.length > 0 ? (
                  <ol className="exercises-steps-list">
                    {exercise.instructions.map((step, index) => (
                      <li key={index} className="exercises-step-item">
                        {step}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="page-description" style={{ margin: 0 }}>
                    Chưa có hướng dẫn từng bước cho bài tập này.
                  </p>
                )}
              </div>

              {exercise.common_mistakes?.length > 0 && (
                <div className="exercises-detail-section">
                  <h3 className="exercises-detail-heading">Lỗi thường gặp</h3>
                  <ul className="exercises-steps-list">
                    {exercise.common_mistakes.map((mistake, index) => (
                      <li key={index} className="exercises-step-item">
                        {mistake}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CHỐNG CHỈ ĐỊNH Y KHOA */}
          {activeTab === "medical" && (
            <div className="ex-modal-section-stack">
              <div className="ex-modal-tab-intro">
                <h2 id="exercise-detail-title" className="ex-modal-title-sm">
                  {exercise.name_en} — Chống chỉ định y khoa
                </h2>
                {exercise.name_vi && (
                  <p className="ex-modal-subtitle">{exercise.name_vi}</p>
                )}
              </div>

              <div className="exercises-detail-section">
                <h3 className="exercises-detail-heading">
                  Cảnh báo &amp; Đối tượng hạn chế
                </h3>
                {exercise.banned_for?.length > 0 ? (
                  <div className="alert alert-warning" style={{ margin: 0 }}>
                    <strong>Hạn chế với:</strong>{" "}
                    {exercise.banned_for
                      .map((c) => CONDITION_LABELS[c] || c)
                      .join(", ")}
                    {exercise.clinical_reasons && (
                      <div style={{ marginTop: 8 }}>
                        <strong>Lý do y khoa:</strong>{" "}
                        {exercise.clinical_reasons}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="alert alert-success" style={{ margin: 0 }}>
                    Không ghi nhận chống chỉ định đặc biệt với các nhóm bệnh lý
                    nền hiện tại.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="page-description" style={{ margin: 0 }}>
          Không tìm thấy thông tin bài tập.
        </p>
      )}
    </div>
  );
}

export default function ExerciseDetailModal({
  isOpen,
  exercise,
  loading = false,
  error = "",
  refreshKey = 0,
  hideMedicalTab = false,
  initialTab = "overview",
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="exercises-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ExerciseDetailModalInner
        key={`${exercise?.id || "empty"}-${refreshKey}-${initialTab}`}
        exercise={exercise}
        loading={loading}
        error={error}
        refreshKey={refreshKey}
        hideMedicalTab={hideMedicalTab}
        initialTab={initialTab}
        onClose={onClose}
      />
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}

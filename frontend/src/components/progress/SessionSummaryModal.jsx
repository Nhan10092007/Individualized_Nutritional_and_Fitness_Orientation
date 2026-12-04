import {
  AlertCircle,
  CheckCircle2,
  Scale,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { useEffect } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function formatNumber(val) {
  const num = Number(val || 0);
  if (Number.isInteger(num)) return num.toLocaleString("vi-VN");
  return num.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

export default function SessionSummaryModal({
  isOpen,
  summary,
  sessionTitle,
  dateDisplay,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !summary) return null;

  const pct = Math.round(Number(summary.completion_pct || 0));
  const prs = Array.isArray(summary.new_prs) ? summary.new_prs : [];
  const hasBodyWeight =
    summary.current_body_weight_kg !== null &&
    summary.current_body_weight_kg !== undefined;
  const weightDelta =
    summary.body_weight_delta_kg !== null &&
    summary.body_weight_delta_kg !== undefined
      ? Number(summary.body_weight_delta_kg)
      : null;
  const weightDeltaText =
    weightDelta === null
      ? "Mốc cân nặng đầu tiên"
      : weightDelta === 0
        ? "Giữ nguyên so với buổi trước"
        : `${weightDelta > 0 ? "+" : ""}${formatNumber(weightDelta)} kg so với buổi trước`;
  const updatedMetrics =
    hasBodyWeight && summary.updated_metrics ? summary.updated_metrics : null;
  const notices = Array.isArray(summary.exercise_notices)
    ? summary.exercise_notices
    : [];
  const repProgressions = Array.isArray(summary.rep_progressions)
    ? summary.rep_progressions
    : [];
  const hasPrevComparison = repProgressions.some(
    (item) => item.prev_avg_reps !== null && item.prev_avg_reps !== undefined
  );
  const chartData = repProgressions.map((item) => ({
    name:
      String(item.name_en || "").length > 14
        ? `${String(item.name_en).slice(0, 14)}…`
        : item.name_en,
    fullName: item.name_en,
    prev_avg_reps: item.prev_avg_reps ?? 0,
    today_avg_reps: item.today_avg_reps,
    today_max_weight_kg: item.today_max_weight_kg,
  }));

  return (
    <div
      className="progress-summary-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-summary-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card progress-summary-card">
        <div className="progress-summary-header">
          <div>
            {dateDisplay && (
              <div className="progress-session-date-badge">{dateDisplay}</div>
            )}
            <h2 id="session-summary-title" className="progress-summary-title">
              Thống kê sau buổi tập
            </h2>
            {sessionTitle && (
              <p className="progress-summary-sub">{sessionTitle}</p>
            )}
          </div>

          <button
            type="button"
            className="ex-modal-close-btn"
            onClick={onClose}
            aria-label="Đóng bảng thống kê"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Thẻ KPI: Bài tập hoàn thành, Tổng hiệp đã tập & Cân nặng (nếu có) */}
        <div
          className={
            hasBodyWeight
              ? "progress-summary-kpi-grid three-cols"
              : "progress-summary-kpi-grid"
          }
        >
          <div className="progress-summary-kpi">
            <div className="progress-summary-kpi-head">
              <span className="progress-summary-kpi-label">
                Bài tập hoàn thành
              </span>
              <span className="badge badge-success">{pct}%</span>
            </div>
            <div className="progress-summary-kpi-value">
              {summary.completed_exercises}
              <span className="progress-summary-kpi-total">
                /{summary.planned_exercises} bài
              </span>
            </div>
            <div className="progress-bar-track" style={{ marginTop: 8 }}>
              <div
                className="progress-bar-fill"
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
          </div>

          <div className="progress-summary-kpi">
            <div className="progress-summary-kpi-head">
              <span className="progress-summary-kpi-label">
                Tổng hiệp đã tập
              </span>
              <CheckCircle2 size={16} className="progress-summary-kpi-icon" />
            </div>
            <div className="progress-summary-kpi-value">
              {summary.total_sets_completed}
              <span className="progress-summary-kpi-total">
                /{summary.total_sets_planned} sets
              </span>
            </div>
            <p className="progress-summary-kpi-note">
              {summary.total_sets_completed >= summary.total_sets_planned &&
              summary.total_sets_planned > 0
                ? "Đạt đủ khối lượng hiệp mục tiêu!"
                : "Hoàn thành tốt các hiệp đã ghi nhận"}
            </p>
          </div>

          {hasBodyWeight && (
            <div className="progress-summary-kpi">
              <div className="progress-summary-kpi-head">
                <span className="progress-summary-kpi-label">
                  Cân nặng hiện tại
                </span>
                <Scale size={16} className="progress-summary-kpi-icon" />
              </div>
              <div className="progress-summary-kpi-value">
                {formatNumber(summary.current_body_weight_kg)}
                <span className="progress-summary-kpi-total">kg</span>
              </div>
              <p className="progress-summary-kpi-note">{weightDeltaText}</p>
            </div>
          )}
        </div>

        {updatedMetrics && (
          <div className="progress-synced-metrics-box">
            <div className="progress-synced-metrics-head">
              <Scale size={15} className="progress-summary-kpi-icon" />
              <span>
                Chỉ số tự cập nhật theo cân nặng{" "}
                <strong>{formatNumber(updatedMetrics.weight_kg)} kg</strong>
              </span>
            </div>
            <div className="progress-synced-metrics-grid">
              <div>
                <span>BMI</span>
                <strong>{formatNumber(updatedMetrics.bmi)}</strong>
              </div>
              <div>
                <span>BMR</span>
                <strong>{formatNumber(updatedMetrics.bmr_kcal)} kcal</strong>
              </div>
              <div>
                <span>TDEE</span>
                <strong>{formatNumber(updatedMetrics.tdee_kcal)} kcal</strong>
              </div>
              <div>
                <span>Calo mục tiêu</span>
                <strong>
                  {formatNumber(updatedMetrics.target_calorie_kcal)} kcal
                </strong>
              </div>
              <div>
                <span>Macro (P · C · F)</span>
                <strong>
                  {updatedMetrics.protein_g}g · {updatedMetrics.carb_g}g ·{" "}
                  {updatedMetrics.fat_g}g
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Khối Kỷ lục mới (PR) */}
        <div className="progress-summary-pr-box">
          <div className="progress-summary-section-head">
            <Trophy size={17} className="progress-summary-pr-icon" />
            <h3 className="progress-summary-section-title">
              Kỷ lục cá nhân mới (PR)
            </h3>
            {prs.length > 0 && (
              <span className="progress-summary-pr-count">
                {prs.length} kỷ lục
              </span>
            )}
          </div>

          {prs.length > 0 ? (
            <ul className="progress-summary-pr-list">
              {prs.map((pr) => (
                <li key={pr.exercise_id} className="progress-summary-pr-item">
                  <div className="progress-summary-pr-name">
                    <strong>{pr.name_en}</strong>
                    {pr.name_vi && <span>{pr.name_vi}</span>}
                  </div>
                  <div className="progress-summary-pr-weight">
                    {pr.pr_type === "reps" ? (
                      pr.is_first_record ? (
                        <span className="progress-pr-pill">
                          Mốc đầu: {formatNumber(pr.new_max_reps)} reps
                        </span>
                      ) : (
                        <span className="progress-pr-pill">
                          {formatNumber(pr.previous_max_reps)} →{" "}
                          <strong>{formatNumber(pr.new_max_reps)} reps</strong>
                        </span>
                      )
                    ) : pr.is_first_record ? (
                      <span className="progress-pr-pill">
                        Mốc đầu: {formatNumber(pr.new_max_weight_kg)} kg
                      </span>
                    ) : (
                      <span className="progress-pr-pill">
                        {formatNumber(pr.previous_max_weight_kg)} kg →{" "}
                        <strong>{formatNumber(pr.new_max_weight_kg)} kg</strong>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="progress-summary-pr-empty">
              Chưa có kỷ lục mới trong buổi này — tiếp tục duy trì để
              chinh phục mốc mới nhé!
            </p>
          )}
        </div>

        {/* Biểu đồ tăng tiến Rep TB đơn giản sau buổi tập */}
        {chartData.length > 0 && (
          <div className="progress-summary-chart-box">
            <div className="progress-summary-section-head">
              <TrendingUp size={17} className="progress-summary-kpi-icon" />
              <h3 className="progress-summary-section-title">
                {hasPrevComparison
                  ? "Biểu đồ Rep TB / Set (Buổi trước vs Hôm nay)"
                  : "Biểu đồ Rep TB / Set hôm nay"}
              </h3>
            </div>
            <div style={{ width: "100%", height: 185 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={{ stroke: "#cbd5e1" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={{ stroke: "#cbd5e1" }}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      `${formatNumber(val)} rep/set`,
                      name === "prev_avg_reps" ? "Buổi trước" : "Hôm nay",
                    ]}
                    labelFormatter={(_lbl, payload) =>
                      payload?.[0]?.payload?.fullName || ""
                    }
                  />
                  {hasPrevComparison && (
                    <Bar
                      dataKey="prev_avg_reps"
                      name="prev_avg_reps"
                      fill="#cbd5e1"
                      radius={[4, 4, 0, 0]}
                    />
                  )}
                  <Bar
                    dataKey="today_avg_reps"
                    name="today_avg_reps"
                    fill="#059669"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Tóm tắt ghi chú Rep Max / Min cho các bài đã tập */}
        {notices.length > 0 && (
          <div className="progress-summary-notices">
            <h3 className="progress-summary-section-title">
              Nhận xét từng bài tập
            </h3>
            <div className="progress-summary-notice-list">
              {notices.map((item) => {
                const tone = item.rep_notice?.tone || "info";
                const isPlank =
                  Number(item.exercise_id) === 58 ||
                  /\bplank\b/i.test(String(item.name_en || item.name_vi || ""));
                return (
                  <div
                    key={item.exercise_id}
                    className={`progress-rep-notice ${tone}`}
                  >
                    <div className="progress-rep-notice-icon" aria-hidden="true">
                      {tone === "success" ? (
                        <TrendingUp size={16} />
                      ) : tone === "warning" ? (
                        <AlertCircle size={16} />
                      ) : (
                        <Sparkles size={16} />
                      )}
                    </div>
                    <div className="progress-rep-notice-body">
                      <div className="progress-summary-notice-top">
                        <strong>{item.name_en}</strong>
                        <span className="progress-summary-notice-reps">
                          {item.sets_count} sets ({item.reps_list.join(", ")}{" "}
                          {isPlank ? "phút" : "reps"})
                        </span>
                      </div>
                      <p className="progress-rep-notice-msg">
                        {item.rep_notice?.message}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="progress-summary-footer">
          <button
            type="button"
            className="btn btn-primary progress-summary-done-btn"
            onClick={onClose}
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
}

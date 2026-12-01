import {
  AlertCircle,
  CheckCircle2,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { useEffect } from "react";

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
  const notices = Array.isArray(summary.exercise_notices)
    ? summary.exercise_notices
    : [];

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

        {/* 2 Thẻ KPI: Bài tập hoàn thành & Tổng hiệp đã tập */}
        <div className="progress-summary-kpi-grid">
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
        </div>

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
                    {pr.is_first_record ? (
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
              Chưa có kỷ lục mức tạ mới trong buổi này — tiếp tục duy trì để
              chinh phục mốc mới nhé!
            </p>
          )}
        </div>

        {/* Tóm tắt ghi chú Rep Max / Min cho các bài đã tập */}
        {notices.length > 0 && (
          <div className="progress-summary-notices">
            <h3 className="progress-summary-section-title">
              Nhận xét từng bài tập
            </h3>
            <div className="progress-summary-notice-list">
              {notices.map((item) => {
                const tone = item.rep_notice?.tone || "info";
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
                          reps)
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

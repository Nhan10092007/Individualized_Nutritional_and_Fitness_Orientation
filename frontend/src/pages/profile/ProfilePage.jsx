import { Info } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import ToastNotice from "../../components/common/ToastNotice";
import AvatarStudioProfile from "../../components/profile/AvatarStudioProfile";
import MetricExplainModal from "../../components/profile/MetricExplainModal";
import {
  BiometricsFields,
  BudgetFields,
  GoalFields,
  ScheduleHealthFields,
} from "../../components/profile/SurveyFormSections";
import { useAuth } from "../../context/useAuth";
import { useTheme } from "../../context/useTheme";
import { getApiErrorMessage } from "../../services/api";
import { userService } from "../../services/userService";
import {
  buildInitialFormData,
  buildSurveyPayload,
  CONDITION_LABELS,
  validateSurveyStep,
} from "../../utils/surveyConfig";

const GOAL_LABELS = {
  fat_loss: "Giảm mỡ",
  muscle_gain: "Tăng cơ",
  maintain: "Duy trì vóc dáng",
};

const LEVEL_LABELS = {
  beginner: "Mới bắt đầu",
  experienced: "Có kinh nghiệm",
  advanced: "Nâng cao",
};

const GENDER_LABELS = {
  male: "Nam",
  female: "Nữ",
};

function getBmiCategory(bmi) {
  if (bmi == null) return "Chưa có";
  if (bmi < 18.5) return "Thiếu cân";
  if (bmi < 25) return "Bình thường";
  if (bmi < 30) return "Thừa cân";
  return "Béo phì";
}

function getInitials(fullName) {
  if (!fullName) return "FL";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderMetricStat(value, unit, emptyText = "-") {
  if (value == null) {
    return <span className="profile-stat-text">{emptyText}</span>;
  }
  return (
    <span className="profile-stat-value">
      <span className="profile-stat-num">{value}</span>
      {unit && <span className="profile-stat-unit">{unit}</span>}
    </span>
  );
}

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { isMap3D } = useTheme();

  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(() => buildInitialFormData(user));
  const [error, setError] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeMetric, setActiveMetric] = useState(null);
  const [reaction, setReaction] = useState(null);
  const reactionTimerRef = useRef(null);

  const handleCloseToast = useCallback(() => setToastMessage(""), []);

  const triggerReaction = useCallback((nextReaction, durationMs) => {
    if (reactionTimerRef.current) {
      clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
    setReaction(nextReaction);
    if (durationMs > 0) {
      reactionTimerRef.current = setTimeout(() => {
        setReaction(null);
        reactionTimerRef.current = null;
      }, durationMs);
    }
  }, []);

  useEffect(
    () => () => {
      if (reactionTimerRef.current) {
        clearTimeout(reactionTimerRef.current);
      }
    },
    []
  );

  const bio = user?.biometrics || {};
  const targets = user?.plan_targets || {};
  const macros = targets?.macro_split || {};
  const constraints = user?.constraints || {};
  const availableDaysCount = Array.isArray(targets.available_days)
    ? targets.available_days.length
    : 0;

  function updateField(name, value) {
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError("");

    if (!isMap3D) return;

    if (name === "fitness_goal") {
      triggerReaction({ type: "thinking", goal: value }, 5000);
    } else if (name === "fitness_level") {
      triggerReaction(
        {
          type: "outfit_swap",
          label: `Đổi trang phục: ${LEVEL_LABELS[value] || value}`,
        },
        1400
      );
    } else if (name === "daily_budget_vnd") {
      const budget = Number(value);
      if (!Number.isNaN(budget) && budget >= 50000) {
        if (budget <= 85000) {
          triggerReaction(
            { type: "budget_sad", label: "Ngân sách hơi eo hẹp..." },
            3000
          );
        } else if (budget <= 105000) {
          triggerReaction(
            { type: "budget_ok", label: "Ngân sách vừa ổn!" },
            3000
          );
        } else if (budget <= 135000) {
          triggerReaction(
            { type: "budget_happy", label: "Ngân sách rất thoải mái!" },
            3000
          );
        } else {
          triggerReaction(
            {
              type: "budget_very_happy",
              label: "Tuyệt vời! Thực đơn siêu phong phú!",
            },
            3000
          );
        }
      }
    }
  }

  function toggleMedicalCondition(condValue) {
    const willBeChecked = !formData.medical_conditions.includes(condValue);
    setFormData((prev) => {
      const exists = prev.medical_conditions.includes(condValue);
      return {
        ...prev,
        medical_conditions: exists
          ? prev.medical_conditions.filter((c) => c !== condValue)
          : [...prev.medical_conditions, condValue],
      };
    });

    if (isMap3D && willBeChecked) {
      if (condValue === "knee_osteoarthritis") {
        triggerReaction(
          { type: "pain_knee", label: "Khớp gối đang hơi nhức!" },
          3500
        );
      } else if (condValue === "hypertension") {
        triggerReaction(
          { type: "pain_hypertension", label: "Huyết áp cao · Hơi chóng mặt..." },
          3500
        );
      }
    }
  }

  function startEditing() {
    setFormData(buildInitialFormData(user));
    setError("");
    setToastMessage("");
    triggerReaction(null, 0);
    setIsEditing(true);
  }

  function cancelEditing() {
    setFormData(buildInitialFormData(user));
    setError("");
    triggerReaction(null, 0);
    setIsEditing(false);
  }

  async function handleSaveChanges(e) {
    e.preventDefault();
    const validationErr =
      validateSurveyStep(formData, 1) ||
      validateSurveyStep(formData, 3) ||
      validateSurveyStep(formData, 4);

    if (validationErr) {
      setError(validationErr);
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const data = await userService.submitOnboarding(buildSurveyPayload(formData));
      await refreshProfile();
      const floorNote =
        data.validation_warnings?.length > 0
          ? " (đã tự động điều chỉnh ngưỡng an toàn y khoa)"
          : "";
      setToastMessage(
        `Cập nhật thông tin thành công! Mục tiêu mới: ${data.target_calorie_kcal} kcal/ngày${floorNote}.`
      );
      setIsEditing(false);
      if (isMap3D) {
        triggerReaction(
          { type: "wave", label: "Hoàn thành! Chào bạn nhé!" },
          3500
        );
      }
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể lưu thông tin. Vui lòng kiểm tra lại dữ liệu.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  const clinicalWarnings = Array.isArray(user?.clinical_warnings)
    ? user.clinical_warnings
    : [];

  if (isMap3D) {
    return (
      <div className="profile-page-wrap">
        {clinicalWarnings.length > 0 && (
          <div
            className="alert alert-warning"
            role="status"
            style={{ marginBottom: "8px", padding: "8px 12px", fontSize: "0.84rem" }}
          >
            {clinicalWarnings.map((w, idx) => (
              <div key={idx}>{w}</div>
            ))}
          </div>
        )}

        <AvatarStudioProfile
          user={user}
          isEditing={isEditing}
          formData={formData}
          error={error}
          submitting={submitting}
          reaction={reaction}
          onStartEditing={startEditing}
          onCancelEditing={cancelEditing}
          onSaveChanges={handleSaveChanges}
          onUpdateField={updateField}
          onToggleCondition={toggleMedicalCondition}
          onSelectMetric={setActiveMetric}
        />

        <MetricExplainModal
          metricKey={activeMetric}
          user={user}
          onClose={() => setActiveMetric(null)}
        />

        <ToastNotice
          message={toastMessage}
          onClose={handleCloseToast}
          durationMs={3500}
        />
      </div>
    );
  }

  return (
    <div className="profile-page-wrap">
      {error && <div className="alert alert-error">{error}</div>}

      {isEditing ? (
        <form onSubmit={handleSaveChanges}>
          <div className="card profile-unified-card">
            <section className="profile-unified-section">
              <h2 className="card-title">1. Chỉ số sinh trắc cơ bản</h2>
              <BiometricsFields formData={formData} onUpdateField={updateField} />
            </section>

            <section className="profile-unified-section profile-unified-divider">
              <h2 className="card-title">2. Mục tiêu &amp; Trình độ tập luyện</h2>
              <GoalFields formData={formData} onUpdateField={updateField} />
            </section>

            <section className="profile-unified-section profile-unified-divider">
              <h2 className="card-title">3. Lịch tập khả dụng &amp; Tình trạng sức khỏe</h2>
              <ScheduleHealthFields
                formData={formData}
                onUpdateField={updateField}
                onToggleCondition={toggleMedicalCondition}
              />
            </section>

            <section className="profile-unified-section profile-unified-divider">
              <h2 className="card-title">4. Ngân sách dinh dưỡng hằng ngày</h2>
              <BudgetFields formData={formData} onUpdateField={updateField} />
            </section>

            <div className="profile-unified-section profile-unified-divider profile-edit-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={cancelEditing}
                disabled={submitting}
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  submitting ||
                  ![3, 4, 6].includes(formData.available_days.length)
                }
              >
                {submitting ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="profile-bento-stack">
          {/* Top Account Banner Bento Box */}
          <section className="bento-card profile-bento-banner">
            <div className="profile-account-banner">
              <div className="profile-account-identity">
                <div className="profile-account-avatar" aria-hidden="true">
                  {getInitials(user?.full_name)}
                </div>
                <div className="profile-account-meta">
                  <div className="profile-account-name">
                    {user?.full_name || "Chưa có"}
                  </div>
                  <div className="profile-account-email">
                    {user?.email || "Chưa có"}
                  </div>
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={startEditing}>
                Chỉnh sửa thông tin
              </button>
            </div>
          </section>

          {/* Bento Grid for the 4 Profile Boxes */}
          {clinicalWarnings.length > 0 && (
            <div className="alert alert-warning" role="status">
              <strong>Lưu ý y sinh tham khảo:</strong>
              <ul style={{ margin: "6px 0 0", paddingLeft: "18px" }}>
                {clinicalWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="profile-bento-grid">
            {/* Box 1: Chỉ số sinh trắc cơ thể */}
            <section className="bento-card profile-bento-card profile-bento-bio">
              <div className="bento-card-head">
                <div>
                  <h2 className="bento-card-title">Chỉ số sinh trắc cơ thể</h2>
                </div>
              </div>
              <div className="profile-bento-kv-grid cols-2">
                <div className="profile-kv-tile">
                  <div className="info-item-label">Giới tính</div>
                  <div className="profile-stat-text">
                    {GENDER_LABELS[bio.gender] || "Chưa có"}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Tuổi</div>
                  <div>{renderMetricStat(bio.age, null, "Chưa có")}</div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Cân nặng (kg)</div>
                  <div>{renderMetricStat(bio.weight_kg, null, "Chưa có")}</div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Chiều cao (cm)</div>
                  <div>{renderMetricStat(bio.height_cm, null, "Chưa có")}</div>
                </div>
              </div>
            </section>

            {/* Box 2: Thông tin */}
            <section className="bento-card profile-bento-card profile-bento-info">
              <div className="bento-card-head">
                <div>
                  <h2 className="bento-card-title">Thông tin</h2>
                </div>
              </div>
              <div className="profile-bento-kv-grid cols-3">
                <div className="profile-kv-tile">
                  <div className="info-item-label">Mục tiêu tập luyện</div>
                  <div className="profile-stat-text">
                    {GOAL_LABELS[targets.fitness_goal] || "Chưa có"}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Trình độ tập luyện</div>
                  <div className="profile-stat-text">
                    {LEVEL_LABELS[targets.fitness_level] || "Chưa có"}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Thời lượng / buổi (phút)</div>
                  <div>
                    {renderMetricStat(targets.session_duration_mins, null, "Chưa có")}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Số ngày / tuần</div>
                  <div>
                    {renderMetricStat(
                      availableDaysCount > 0 ? availableDaysCount : null,
                      null,
                      "Chưa chọn"
                    )}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Ngân sách / ngày (VNĐ)</div>
                  <div>
                    {renderMetricStat(
                      constraints.daily_budget_vnd != null
                        ? Number(constraints.daily_budget_vnd).toLocaleString("vi-VN")
                        : null,
                      null,
                      "Chưa có"
                    )}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Bệnh lý nền</div>
                  <div className="profile-stat-text profile-condition-value">
                    {constraints.medical_conditions?.length > 0
                      ? constraints.medical_conditions
                          .map((cond) => CONDITION_LABELS[cond] || cond)
                          .join(", ")
                      : "Không có bệnh lý nền"}
                  </div>
                </div>
              </div>
            </section>

            {/* Box 3: Chỉ số hình thể (clickable stats) */}
            <section className="bento-card profile-bento-card profile-bento-body">
              <div className="bento-card-head">
                <div>
                  <h2 className="bento-card-title">Chỉ số hình thể</h2>
                </div>
              </div>
              <div className="profile-bento-metrics-stack">
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("ibw")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>Cân nặng lý tưởng - IBW (kg)</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>{renderMetricStat(bio.ibw_kg)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("bmi")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>BMI</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>
                    {renderMetricStat(
                      bio.bmi,
                      bio.bmi != null ? getBmiCategory(bio.bmi) : null
                    )}
                  </div>
                </button>
              </div>
            </section>

            {/* Box 4: Mục tiêu năng lượng & Macro (all clickable stats) */}
            <section className="bento-card profile-bento-card profile-bento-energy">
              <div className="bento-card-head">
                <div>
                  <h2 className="bento-card-title">Mục tiêu năng lượng &amp; Macro</h2>
                </div>
              </div>

              <div className="profile-bento-sublabel">Mục tiêu năng lượng</div>
              <div className="profile-metrics-grid-3">
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("bmr")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>BMR (kcal)</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>{renderMetricStat(targets.bmr_kcal)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("tdee")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>TDEE (kcal)</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>{renderMetricStat(targets.tdee_kcal)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("target_calories")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>Calo mục tiêu / ngày</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>{renderMetricStat(targets.target_calorie_kcal, "kcal")}</div>
                </button>
              </div>

              <div className="profile-bento-sublabel">Phân bổ Macro</div>
              <div className="profile-metrics-grid-3">
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("macro")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>Protein mục tiêu (g)</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>{renderMetricStat(macros.protein_g)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("macro")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>Carbohydrate mục tiêu (g)</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>{renderMetricStat(macros.carb_g)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => setActiveMetric("macro")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>Fat mục tiêu (g)</span>
                    <Info size={14} className="profile-metric-info-icon" aria-hidden="true" />
                  </div>
                  <div>{renderMetricStat(macros.fat_g)}</div>
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      <MetricExplainModal
        metricKey={activeMetric}
        user={user}
        onClose={() => setActiveMetric(null)}
      />

      <ToastNotice
        message={toastMessage}
        onClose={handleCloseToast}
        durationMs={3500}
      />
    </div>
  );
}

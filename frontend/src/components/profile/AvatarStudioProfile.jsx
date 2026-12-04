import { Info, Pencil, Save, X } from "lucide-react";
import { CONDITION_LABELS } from "../../utils/surveyConfig";
import ProfileAvatar3D from "./ProfileAvatar3D";
import {
  BiometricsFields,
  BudgetFields,
  GoalFields,
  ScheduleHealthFields,
} from "./SurveyFormSections";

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

function renderStat(value, unit, emptyText = "-") {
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

function computeLiveBmi(heightCm, weightKg) {
  const h = Number(heightCm);
  const w = Number(weightKg);
  if (!h || !w || h <= 0) return null;
  return Number((w / ((h / 100) * (h / 100))).toFixed(1));
}

export default function AvatarStudioProfile({
  user,
  isEditing,
  formData,
  error,
  submitting,
  reaction,
  onStartEditing,
  onCancelEditing,
  onSaveChanges,
  onUpdateField,
  onToggleCondition,
  onSelectMetric,
}) {
  const bio = user?.biometrics || {};
  const targets = user?.plan_targets || {};
  const macros = targets?.macro_split || {};
  const constraints = user?.constraints || {};
  const availableDaysCount = Array.isArray(targets.available_days)
    ? targets.available_days.length
    : 0;

  const liveStats = isEditing
    ? formData
    : {
        gender: bio.gender || "male",
        age: bio.age ?? 20,
        height_cm: bio.height_cm ?? 170,
        weight_kg: bio.weight_kg ?? 65,
        fitness_goal: targets.fitness_goal || "maintain",
        fitness_level: targets.fitness_level || "beginner",
      };

  const displayBmi = isEditing
    ? computeLiveBmi(formData.height_cm, formData.weight_kg)
    : bio.bmi;

  const content = (
    <div className="avatar-studio-grid">
      {/* LEFT COLUMN */}
      <div className="avatar-studio-col avatar-studio-left">
        {isEditing ? (
          <>
            <section className="bento-card avatar-panel-card">
              <h2 className="bento-card-title">1. Chỉ số sinh trắc</h2>
              <BiometricsFields formData={formData} onUpdateField={onUpdateField} />
            </section>
            <section className="bento-card avatar-panel-card">
              <h2 className="bento-card-title">2. Mục tiêu &amp; Trình độ</h2>
              <GoalFields formData={formData} onUpdateField={onUpdateField} />
            </section>
          </>
        ) : (
          <>
            <section className="bento-card avatar-panel-card">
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
              <div className="profile-bento-kv-grid cols-2">
                <div className="profile-kv-tile">
                  <div className="info-item-label">Giới tính</div>
                  <div className="profile-stat-text">
                    {GENDER_LABELS[bio.gender] || "Chưa có"}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Tuổi</div>
                  <div>{renderStat(bio.age, null, "Chưa có")}</div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Cân nặng</div>
                  <div>{renderStat(bio.weight_kg, "kg", "Chưa có")}</div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Chiều cao</div>
                  <div>{renderStat(bio.height_cm, "cm", "Chưa có")}</div>
                </div>
              </div>
            </section>

            <section className="bento-card avatar-panel-card">
              <h2 className="bento-card-title">Thông tin tập luyện</h2>
              <div className="profile-bento-kv-grid cols-2">
                <div className="profile-kv-tile">
                  <div className="info-item-label">Mục tiêu</div>
                  <div className="profile-stat-text">
                    {GOAL_LABELS[targets.fitness_goal] || "Chưa có"}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Trình độ</div>
                  <div className="profile-stat-text">
                    {LEVEL_LABELS[targets.fitness_level] || "Chưa có"}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Thời lượng / buổi</div>
                  <div>{renderStat(targets.session_duration_mins, "phút", "Chưa có")}</div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Số ngày / tuần</div>
                  <div>
                    {renderStat(
                      availableDaysCount > 0 ? availableDaysCount : null,
                      "ngày/tuần",
                      "Chưa chọn"
                    )}
                  </div>
                </div>
                <div className="profile-kv-tile">
                  <div className="info-item-label">Ngân sách / ngày</div>
                  <div>
                    {renderStat(
                      constraints.daily_budget_vnd != null
                        ? Number(constraints.daily_budget_vnd).toLocaleString("vi-VN")
                        : null,
                      "đ",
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
                      : "Không có"}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </div>

      {/* CENTER COLUMN: 3D Mii Avatar Customisation Stage */}
      <div className="avatar-studio-col avatar-studio-center">
        <section className="bento-card avatar-stage-card">
          <ProfileAvatar3D
            stats={liveStats}
            outfitLevel={liveStats.fitness_level}
            reaction={reaction}
          />

          <div className="avatar-live-stats">
            <div className="avatar-live-stat-item">
              <span className="avatar-live-stat-label">Chiều cao</span>
              <span className="avatar-live-stat-val">
                {liveStats.height_cm || "-"} cm
              </span>
            </div>
            <div className="avatar-live-stat-item">
              <span className="avatar-live-stat-label">Cân nặng</span>
              <span className="avatar-live-stat-val">
                {liveStats.weight_kg || "-"} kg
              </span>
            </div>
            <div className="avatar-live-stat-item">
              <span className="avatar-live-stat-label">BMI</span>
              <span className="avatar-live-stat-val">
                {displayBmi != null ? displayBmi : "-"}
              </span>
            </div>
          </div>

          <div className="avatar-studio-actions">
            {isEditing ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onCancelEditing}
                  disabled={submitting}
                >
                  <X size={16} aria-hidden="true" />
                  <span>Hủy bỏ</span>
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={
                    submitting ||
                    ![3, 4, 6].includes(formData.available_days.length)
                  }
                >
                  <Save size={16} aria-hidden="true" />
                  <span>{submitting ? "Đang lưu..." : "Lưu thay đổi"}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={onStartEditing}
              >
                <Pencil size={16} aria-hidden="true" />
                <span>Chỉnh sửa nhân vật &amp; hồ sơ</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN */}
      <div className="avatar-studio-col avatar-studio-right">
        {isEditing ? (
          <>
            <section className="bento-card avatar-panel-card">
              <h2 className="bento-card-title">3. Lịch tập &amp; Sức khỏe</h2>
              <ScheduleHealthFields
                formData={formData}
                onUpdateField={onUpdateField}
                onToggleCondition={onToggleCondition}
              />
            </section>
            <section className="bento-card avatar-panel-card">
              <h2 className="bento-card-title">4. Ngân sách hằng ngày</h2>
              <BudgetFields formData={formData} onUpdateField={onUpdateField} />
            </section>
          </>
        ) : (
          <>
            <section className="bento-card avatar-panel-card">
              <h2 className="bento-card-title">Chỉ số hình thể</h2>
              <div className="profile-bento-metrics-stack">
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("ibw")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>Cân nặng lý tưởng - IBW (kg)</span>
                    <Info size={14} aria-hidden="true" />
                  </div>
                  <div>{renderStat(bio.ibw_kg)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("bmi")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>BMI</span>
                    <Info size={14} aria-hidden="true" />
                  </div>
                  <div>
                    {renderStat(
                      bio.bmi,
                      bio.bmi != null ? getBmiCategory(bio.bmi) : null
                    )}
                  </div>
                </button>
              </div>
            </section>

            <section className="bento-card avatar-panel-card">
              <h2 className="bento-card-title">Năng lượng &amp; Macro</h2>
              <div className="profile-bento-metrics-stack">
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("bmr")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>BMR (kcal)</span>
                    <Info size={14} aria-hidden="true" />
                  </div>
                  <div>{renderStat(targets.bmr_kcal)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("tdee")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>TDEE (kcal)</span>
                    <Info size={14} aria-hidden="true" />
                  </div>
                  <div>{renderStat(targets.tdee_kcal)}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("target_calories")}
                >
                  <div className="info-item-label profile-metric-label-row">
                    <span>Calo mục tiêu / ngày</span>
                    <Info size={14} aria-hidden="true" />
                  </div>
                  <div>{renderStat(targets.target_calorie_kcal, "kcal")}</div>
                </button>
              </div>

              <div className="profile-metrics-grid-3">
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("macro")}
                >
                  <div className="info-item-label">Protein</div>
                  <div>{renderStat(macros.protein_g, "g")}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("macro")}
                >
                  <div className="info-item-label">Carb</div>
                  <div>{renderStat(macros.carb_g, "g")}</div>
                </button>
                <button
                  type="button"
                  className="profile-metric-btn"
                  onClick={() => onSelectMetric("macro")}
                >
                  <div className="info-item-label">Fat</div>
                  <div>{renderStat(macros.fat_g, "g")}</div>
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className={`avatar-studio-wrap ${isEditing ? "is-edit" : "is-view"}`}>
      {error && <div className="alert alert-error">{error}</div>}
      {isEditing ? <form onSubmit={onSaveChanges}>{content}</form> : content}
    </div>
  );
}

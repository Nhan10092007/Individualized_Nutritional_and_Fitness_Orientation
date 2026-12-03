import { Flame, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import filanLogo from "../../assets/filan-logo.png";
import {
  estimatePlanPreview,
  loadPreviewDraft,
  savePreviewDraft,
} from "../../utils/planPreviewEstimator";

const QUICK_GOALS = [
  { value: "fat_loss", label: "Giảm mỡ" },
  { value: "maintain", label: "Duy trì" },
  { value: "muscle_gain", label: "Tăng cơ" },
];

export default function AuthValuePreview() {
  const [draft, setDraft] = useState(() => {
    const saved = loadPreviewDraft();
    return {
      gender: saved.gender || "male",
      age: saved.age ?? 22,
      height_cm: saved.height_cm ?? 170,
      weight_kg: saved.weight_kg ?? 65,
      fitness_goal: saved.fitness_goal || "maintain",
    };
  });

  function updateDraft(field, value) {
    setDraft((prev) => {
      const next = { ...prev, [field]: value };
      savePreviewDraft({ [field]: value });
      return next;
    });
  }

  const preview = useMemo(() => estimatePlanPreview(draft), [draft]);

  return (
    <section className="auth-preview-card" aria-label="Tính thử nhanh lộ trình FiLan">
      <div className="auth-preview-head">
        <span className="auth-preview-logo-wrap">
          <img src={filanLogo} alt="FiLan" className="auth-preview-logo" />
        </span>
        <div>
          <span className="auth-preview-eyebrow">
            <Sparkles size={13} aria-hidden="true" />
            <span>Trải nghiệm trước khi đăng ký</span>
          </span>
          <h2 className="auth-preview-title">Thử tính nhanh lộ trình của bạn</h2>
        </div>
      </div>

      {/* Quick interactive controls */}
      <div className="auth-preview-controls">
        <div className="auth-preview-control-row">
          <div className="auth-preview-seg-group" role="group" aria-label="Giới tính">
            <button
              type="button"
              className={`auth-preview-seg${draft.gender === "male" ? " active" : ""}`}
              onClick={() => updateDraft("gender", "male")}
            >
              Nam
            </button>
            <button
              type="button"
              className={`auth-preview-seg${draft.gender === "female" ? " active" : ""}`}
              onClick={() => updateDraft("gender", "female")}
            >
              Nữ
            </button>
          </div>

          <div className="auth-preview-seg-group" role="group" aria-label="Mục tiêu">
            {QUICK_GOALS.map((g) => (
              <button
                key={g.value}
                type="button"
                className={`auth-preview-seg${
                  draft.fitness_goal === g.value ? " active" : ""
                }`}
                onClick={() => updateDraft("fitness_goal", g.value)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="auth-preview-inputs">
          <label className="auth-preview-input-box">
            <span>Chiều cao (cm)</span>
            <input
              type="number"
              min={125}
              max={200}
              value={draft.height_cm}
              onChange={(e) => updateDraft("height_cm", e.target.value)}
              className="form-input"
            />
          </label>
          <label className="auth-preview-input-box">
            <span>Cân nặng (kg)</span>
            <input
              type="number"
              min={35}
              max={150}
              step="0.5"
              value={draft.weight_kg}
              onChange={(e) => updateDraft("weight_kg", e.target.value)}
              className="form-input"
            />
          </label>
          <label className="auth-preview-input-box">
            <span>Tuổi</span>
            <input
              type="number"
              min={10}
              max={70}
              value={draft.age}
              onChange={(e) => updateDraft("age", e.target.value)}
              className="form-input"
            />
          </label>
        </div>
      </div>

      {/* Live Preview Results */}
      <div className="auth-preview-results">
        <div className="auth-preview-stat highlight">
          <div className="auth-preview-stat-top">
            <Flame size={15} aria-hidden="true" />
            <span>Calo mục tiêu / ngày</span>
          </div>
          <div className="auth-preview-stat-num">
            {preview.targetCalories.toLocaleString("vi-VN")} <span>kcal</span>
          </div>
          <div className="auth-preview-stat-sub">
            TDEE ước tính {preview.tdee.toLocaleString("vi-VN")} kcal
          </div>
        </div>

        <div className="auth-preview-stat">
          <div className="auth-preview-stat-top">
            <span>BMI hiện tại</span>
          </div>
          <div className="auth-preview-stat-num">
            {preview.bmi} <span className="auth-preview-bmi-tag">{preview.bmiCategory}</span>
          </div>
          <div className="auth-preview-stat-sub">
            {preview.macros.protein_g}g Đạm · {preview.macros.carb_g}g Bột · {preview.macros.fat_g}g Béo
          </div>
        </div>
      </div>
    </section>
  );
}

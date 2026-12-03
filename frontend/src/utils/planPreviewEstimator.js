const DRAFT_STORAGE_KEY = "filan_preview_draft";

const ACTIVITY_FACTOR_BY_DAYS = {
  3: 1.375,
  4: 1.465,
  6: 1.55,
};

const MACRO_RATIO_BY_GOAL = {
  fat_loss: { p: 0.32, c: 0.38, f: 0.3 },
  muscle_gain: { p: 0.28, c: 0.47, f: 0.25 },
  maintain: { p: 0.28, c: 0.44, f: 0.28 },
};

const SPLIT_NAME_BY_DAYS = {
  3: "Full Body (3 buổi)",
  4: "Upper / Lower (4 buổi)",
  6: "Push / Pull / Legs (6 buổi)",
};

export function getBmiCategory(bmi) {
  if (bmi == null || Number.isNaN(Number(bmi))) return "Chưa có";
  if (bmi < 18.5) return "Thiếu cân";
  if (bmi < 25) return "Bình thường";
  if (bmi < 30) return "Thừa cân";
  return "Béo phì";
}

export function estimatePlanPreview({
  gender = "male",
  age = 22,
  height_cm = 170,
  weight_kg = 65,
  fitness_goal = "maintain",
  available_days = ["Mon", "Wed", "Fri"],
  daily_budget_vnd = 80000,
} = {}) {
  const safeAge = Math.min(70, Math.max(10, Number(age) || 22));
  const safeHeight = Math.min(200, Math.max(125, Number(height_cm) || 170));
  const safeWeight = Math.min(150, Math.max(35, Number(weight_kg) || 65));
  const daysCount = Array.isArray(available_days) ? available_days.length : 3;

  const heightM = safeHeight / 100;
  const bmi = Math.round((safeWeight / (heightM * heightM)) * 10) / 10;
  const bmiCategory = getBmiCategory(bmi);

  const genderOffset = gender === "female" ? -161 : 5;
  const bmr = Math.round(10 * safeWeight + 6.25 * safeHeight - 5 * safeAge + genderOffset);

  const activityFactor = ACTIVITY_FACTOR_BY_DAYS[daysCount] || 1.375;
  const tdee = Math.round(bmr * activityFactor);

  let targetCalories = tdee;
  if (fitness_goal === "fat_loss") {
    targetCalories = Math.max(bmr, tdee - 500);
  } else if (fitness_goal === "muscle_gain") {
    targetCalories = tdee + 300;
  }

  const ratio = MACRO_RATIO_BY_GOAL[fitness_goal] || MACRO_RATIO_BY_GOAL.maintain;
  const protein_g = Math.round((targetCalories * ratio.p) / 4);
  const carb_g = Math.round((targetCalories * ratio.c) / 4);
  const fat_g = Math.round((targetCalories * ratio.f) / 9);

  const splitName = SPLIT_NAME_BY_DAYS[daysCount] || `Lịch ${daysCount || 3} buổi / tuần`;
  const budgetVnd = Math.max(80000, Number(daily_budget_vnd) || 80000);

  return {
    bmi,
    bmiCategory,
    bmr,
    tdee,
    targetCalories,
    macros: { protein_g, carb_g, fat_g },
    splitName,
    budgetVnd,
  };
}

export function loadPreviewDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function savePreviewDraft(partial) {
  try {
    const current = loadPreviewDraft();
    const merged = { ...current, ...partial };
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return partial || {};
  }
}

export function clearPreviewDraft() {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

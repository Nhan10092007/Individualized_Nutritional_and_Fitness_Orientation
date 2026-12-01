/**
 * Đánh giá thông báo ngưỡng Rep Max / Rep Min cho riêng 1 bài tập (đồng bộ 100% với Backend).
 * CHỈ hiển thị thông báo khi đã tập & nhập ĐỦ toàn bộ các set của bài đó
 * (`validSets.length >= Math.max(1, planned_sets, total_rows)`):
 * - Tất cả set >= rep_max -> gợi ý tăng mức tạ (hoặc độ khó nếu bodyweight)
 * - Tất cả set <= rep_min -> gợi ý giảm nhẹ mức tạ (hoặc chú ý kỹ thuật nếu bodyweight)
 * - Các trường hợp còn lại -> thông báo khích lệ cố gắng hơn
 */
export function evaluateExerciseRepNotice(
  sets,
  { rep_min, rep_max, equipment, planned_sets = 1, total_rows = 0 } = {}
) {
  const validSets = (sets || []).filter((s) => Number(s?.reps) > 0);
  const minRep = Number(rep_min);
  const maxRep = Number(rep_max);
  const requiredSets = Math.max(
    1,
    Number(planned_sets) || 1,
    Number(total_rows) || 0
  );

  if (
    validSets.length < requiredSets ||
    !Number.isFinite(minRep) ||
    !Number.isFinite(maxRep) ||
    minRep <= 0 ||
    maxRep < minRep
  ) {
    return null;
  }

  const repsList = validSets.map((s) => Math.round(Number(s.reps)));
  const hasWeight = validSets.some((s) => Number(s?.weight_kg || 0) > 0);
  const equipClean = String(equipment || "").trim().toLowerCase();
  const isBodyweight =
    (equipClean === "" ||
      equipClean === "body only" ||
      equipClean === "bodyweight" ||
      equipClean === "none") &&
    !hasWeight;

  if (repsList.every((r) => r >= maxRep)) {
    return {
      status: "increase_weight",
      tone: "success",
      title: isBodyweight ? "Gợi ý nâng độ khó" : "Gợi ý tăng mức tạ",
      message: isBodyweight
        ? "Tuyệt vời! Tất cả các hiệp đều đạt ngưỡng tối đa — buổi tới bạn có thể thử nâng độ khó hoặc tăng thêm hiệp."
        : "Tuyệt vời! Tất cả các hiệp đều đạt ngưỡng tối đa — buổi tới bạn có thể thử tăng nhẹ mức tạ.",
      rep_min: minRep,
      rep_max: maxRep,
    };
  }

  if (repsList.every((r) => r <= minRep)) {
    return {
      status: "decrease_weight",
      tone: "warning",
      title: isBodyweight ? "Chú ý kỹ thuật" : "Gợi ý giảm mức tạ",
      message: isBodyweight
        ? "Các hiệp đang ở mức tối thiểu hoặc thấp hơn — hãy nghỉ giữa hiệp đủ lâu và tập trung giữ chuẩn kỹ thuật."
        : "Các hiệp đang ở mức tối thiểu hoặc thấp hơn — buổi tới nên giảm nhẹ mức tạ để tập chuẩn kỹ thuật.",
      rep_min: minRep,
      rep_max: maxRep,
    };
  }

  return {
    status: "encourage",
    tone: "info",
    title: "Cố gắng hơn nhé!",
    message:
      "Bạn đang duy trì nhịp tập ổn định — hãy tiếp tục cố gắng hơn nữa ở buổi tới nhé!",
    rep_min: minRep,
    rep_max: maxRep,
  };
}

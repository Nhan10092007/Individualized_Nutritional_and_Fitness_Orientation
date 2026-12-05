import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Link } from "react-router-dom";
import ToastNotice from "../../components/common/ToastNotice";
import SwapFoodModal from "../../components/nutrition/SwapFoodModal";
import { useAuth } from "../../context/useAuth";
import { getApiErrorMessage } from "../../services/api";
import { nutritionService } from "../../services/nutritionService";

const DAY_NAMES = {
  1: "Thứ 2",
  2: "Thứ 3",
  3: "Thứ 4",
  4: "Thứ 5",
  5: "Thứ 6",
  6: "Thứ 7",
  7: "Chủ nhật",
};

const BUBBLE_ANIMATION_MS = 1650;
const TAB_TRANSITION_MS = 300;

function formatVnd(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")} đ`;
}

function getDailyMacros(dayPlan) {
  return (dayPlan?.meals || []).reduce(
    (acc, meal) => {
      for (const item of meal?.items || []) {
        acc.protein += Number(item?.protein_g || 0);
        acc.carbs += Number(item?.carbs_g || 0);
        acc.fat += Number(item?.fat_g || 0);
      }
      return acc;
    },
    { protein: 0, carbs: 0, fat: 0 }
  );
}

export default function NutritionPage() {
  const { user } = useAuth();
  const initialMealCache = nutritionService.peekMealPlan();

  const [plan, setPlan] = useState(() => initialMealCache || null);
  const [hasPlan, setHasPlan] = useState(() =>
    Boolean(initialMealCache?.weekly_plan?.length)
  );
  const [selectedDay, setSelectedDay] = useState("ALL");
  const [exitingDay, setExitingDay] = useState(null);

  const [loading, setLoading] = useState(() => initialMealCache === undefined);
  const [generating, setGenerating] = useState(false);
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState(null);
  const [swapping, setSwapping] = useState(false);
  const [recentlySwappedKey, setRecentlySwappedKey] = useState(null);
  const [isBubbleAnimating, setIsBubbleAnimating] = useState(false);
  const [generationKey, setGenerationKey] = useState(0);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const bubbleTimerRef = useRef(null);
  const tabTimerRef = useRef(null);
  const swapHighlightTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
      if (tabTimerRef.current) clearTimeout(tabTimerRef.current);
      if (swapHighlightTimerRef.current) clearTimeout(swapHighlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function fetchPlan() {
      if (nutritionService.peekMealPlan() === undefined) {
        setLoading(true);
      }
      setError("");
      try {
        const data = await nutritionService.getMealPlan();
        if (!isMounted) return;
        setPlan(data || null);
        setHasPlan(Boolean(data?.weekly_plan?.length));
      } catch (err) {
        if (!isMounted) return;
        if (err?.response?.status === 404) {
          setHasPlan(false);
          setPlan(null);
        } else {
          setError(
            getApiErrorMessage(err, "Không thể tải thực đơn dinh dưỡng hiện tại.")
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchPlan();
    return () => {
      isMounted = false;
    };
  }, []);

  function handleSelectDayTab(nextDay) {
    if (String(nextDay) === String(selectedDay)) return;
    if (tabTimerRef.current) clearTimeout(tabTimerRef.current);
    setExitingDay(selectedDay);
    setSelectedDay(nextDay);
    tabTimerRef.current = setTimeout(() => {
      setExitingDay(null);
      tabTimerRef.current = null;
    }, TAB_TRANSITION_MS);
  }

  async function handleConfirmSwap(candidate) {
    if (!swapTarget || swapping) return;
    setSwapping(true);
    setError("");
    setSuccessMsg("");
    try {
      const updatedPlan = await nutritionService.swapMealFood({
        day_of_week: swapTarget.dayOfWeek,
        meal_type: swapTarget.mealType,
        old_food_id: swapTarget.item.food_id,
        new_food_id: candidate.food_id,
      });
      setPlan(updatedPlan || null);
      const flashKey = `${swapTarget.dayOfWeek}-${swapTarget.mealType}-${candidate.food_id}`;
      setRecentlySwappedKey(flashKey);
      if (swapHighlightTimerRef.current) clearTimeout(swapHighlightTimerRef.current);
      swapHighlightTimerRef.current = setTimeout(() => {
        setRecentlySwappedKey(null);
        swapHighlightTimerRef.current = null;
      }, 1200);
      setSwapTarget(null);
      setSuccessMsg(`Đã đổi sang ${candidate.name}`);
    } catch (err) {
      setError(getApiErrorMessage(err, "Không thể đổi thực phẩm. Vui lòng thử lại."));
    } finally {
      setSwapping(false);
    }
  }

  function handleRequestGenerate() {
    if (generating || isBubbleAnimating) return;
    if (hasPlan) {
      setConfirmGenerateOpen(true);
      return;
    }
    handleGenerate();
  }

  async function handleGenerate() {
    if (generating || isBubbleAnimating) return;
    setConfirmGenerateOpen(false);
    setError("");
    setSuccessMsg("");
    setGenerating(true);
    try {
      const data = await nutritionService.generateMealPlan(7);
      setPlan(data || null);
      setHasPlan(Boolean(data?.weekly_plan?.length));
      setExitingDay(null);
      setSelectedDay("ALL");
      setGenerationKey((prev) => prev + 1);
      setIsBubbleAnimating(true);
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = setTimeout(() => {
        setIsBubbleAnimating(false);
        bubbleTimerRef.current = null;
      }, BUBBLE_ANIMATION_MS);
      setSuccessMsg("Đã cập nhật thành công");
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể sinh thực đơn. Vui lòng thử lại.")
      );
    } finally {
      setGenerating(false);
    }
  }

  const targets = user?.plan_targets || {};
  const macros = targets?.macro_split || {};
  const constraints = user?.constraints || {};

  const targetCalories = Number(targets.target_calorie_kcal || 2000);
  const targetProtein = Number(macros.protein_g || 100);
  const targetCarbs = Number(macros.carb_g || 200);
  const targetFat = Number(macros.fat_g || 50);
  const dailyBudget = Number(constraints.daily_budget_vnd || 100000);

  const weeklyPlan = Array.isArray(plan?.weekly_plan) ? plan.weekly_plan : [];

  function getDaysForFilter(dayFilter) {
    return dayFilter === "ALL"
      ? weeklyPlan
      : weeklyPlan.filter((d) => String(d.day_of_week) === String(dayFilter));
  }

  const visibleDays = getDaysForFilter(selectedDay);
  const exitingDays = exitingDay !== null ? getDaysForFilter(exitingDay) : [];

  const budgetRemaining = Number(plan?.budget_remaining_vnd || 0);
  const extraBudgetNeeded = Number(plan?.extra_budget_needed_vnd || 0);
  const daysOverBudget = Number(plan?.days_over_budget || 0);
  const isFloorBudgetShortfall = String(plan?.budget_warning || "").includes(
    "đủ lượng calories"
  );
  const specialDietaryNotes = (
    Array.isArray(plan?.dietary_notes) ? plan.dietary_notes : []
  ).filter((note) => {
    const text = String(note || "");
    return text.includes("Huyết áp cao") || text.includes("3.500 kcal");
  });
  const isGenerateDisabled = generating || isBubbleAnimating || loading;

  function renderDayMealCards(daysList, shouldBubbleAnimate = false) {
    return daysList.map((dayPlan, dIdx) => {
      const dailyMacros = getDailyMacros(dayPlan);
      return (
        <section
          key={dayPlan.day_of_week}
          className={
            shouldBubbleAnimate ? "card bubble-drop-item" : "card"
          }
          style={
            shouldBubbleAnimate
              ? { animationDelay: `${Math.min(0.18 + dIdx * 0.06, 0.45)}s` }
              : undefined
          }
        >
          <div className="workout-session-header">
            <div>
              <h2 className="workout-session-title">
                {DAY_NAMES[dayPlan.day_of_week] ||
                  `Ngày ${dayPlan.day_of_week}`}
              </h2>
            </div>

            <div className="workout-session-meta">
              <span className="badge badge-success">
                {Number(dayPlan.daily_total_calories || 0).toLocaleString(
                  "vi-VN"
                )}{" "}
                kcal
              </span>
              <span className="badge">
                P {Math.round(dailyMacros.protein)}g · C{" "}
                {Math.round(dailyMacros.carbs)}g · F{" "}
                {Math.round(dailyMacros.fat)}g
              </span>
              <span className="badge">
                Tổng chi phí: {formatVnd(dayPlan.daily_total_cost)}
              </span>
            </div>
          </div>

          {dayPlan.budget_warning && (
            <div className="alert alert-warning" style={{ marginBottom: "14px" }}>
              {dayPlan.budget_warning}
            </div>
          )}

        <div className="nutrition-meal-list">
          {(dayPlan.meals || []).map((meal, mIdx) => (
            <div
              key={`${dayPlan.day_of_week}-${meal.meal_name}-${mIdx}`}
              className="nutrition-meal-block"
            >
              <div className="nutrition-meal-header">
                <h3 className="nutrition-meal-title">{meal.meal_name}</h3>
                <div className="nutrition-meal-meta">
                  <span className="badge badge-success">
                    {Number(meal.total_calories || 0).toLocaleString(
                      "vi-VN"
                    )}{" "}
                    kcal
                  </span>
                  <span className="badge">
                    {formatVnd(meal.total_cost_vnd)}
                  </span>
                </div>
              </div>

              <div className="workout-table-wrap">
                <table className="workout-table">
                  <thead>
                    <tr>
                      <th style={{ width: "52px" }}>STT</th>
                      <th>Tên thực phẩm</th>
                      <th>Khối lượng</th>
                      <th>Calo</th>
                      <th>Đạm (P)</th>
                      <th>Tinh bột (C)</th>
                      <th>Chất béo (F)</th>
                      <th>Chi phí</th>
                      <th className="workout-col-action">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(meal.items || []).map((item, iIdx) => {
                      const rowKey = `${dayPlan.day_of_week}-${meal.meal_name}-${item.food_id}`;
                      return (
                      <tr
                        key={`${item.food_id}-${iIdx}`}
                        className={
                          recentlySwappedKey === rowKey ? "swap-row-updated" : ""
                        }
                      >
                        <td>{iIdx + 1}</td>
                        <td className="workout-ex-name">{item.name}</td>
                        <td>
                          <strong>{Math.ceil(item.grams || 0)}</strong> g
                          {item.unit_hint && (
                            <div
                              style={{
                                fontSize: "0.78rem",
                                opacity: 0.72,
                                marginTop: "2px",
                              }}
                            >
                              {item.unit_hint}
                            </div>
                          )}
                        </td>
                        <td>{item.calories} kcal</td>
                        <td>{item.protein_g} g</td>
                        <td>{item.carbs_g} g</td>
                        <td>{item.fat_g} g</td>
                        <td>{formatVnd(item.cost_vnd)}</td>
                        <td className="workout-col-action">
                          <button
                            type="button"
                            className="workout-swap-btn"
                            aria-label={`Đổi thực phẩm ${item.name}`}
                            onClick={() => {
                              setError("");
                              setSwapTarget({
                                dayOfWeek: dayPlan.day_of_week,
                                dayLabel:
                                  DAY_NAMES[dayPlan.day_of_week] ||
                                  `Ngày ${dayPlan.day_of_week}`,
                                mealType: meal.meal_name,
                                currentDayCost: Number(dayPlan.daily_total_cost || 0),
                                item,
                              });
                            }}
                          >
                            <ArrowLeftRight size={14} aria-hidden="true" />
                            <span>Đổi món</span>
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </section>
      );
    });
  }

  return (
    <div className="dash-stack">
      {/* Header / Hero */}
      <section className="dash-hero">
        <div>
          <h1 className="dash-hero-title">Thực đơn dinh dưỡng cá nhân hóa</h1>
        </div>

        <div className="dash-hero-actions">
          <Link to="/profile" className="btn btn-secondary">
            Điều chỉnh thông số
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleRequestGenerate}
            disabled={isGenerateDisabled}
          >
            {generating
              ? "Đang sinh thực đơn..."
              : isBubbleAnimating
              ? "Đang hiển thị thực đơn..."
              : hasPlan
              ? "Sinh lại thực đơn mới"
              : "Tạo thực đơn 7 ngày"}
          </button>
        </div>
      </section>

      {error && <div className="alert alert-error">{error}</div>}
      {plan?.budget_warning && (
        <div className="alert alert-warning">{plan.budget_warning}</div>
      )}
      <ToastNotice message={successMsg} onClose={() => setSuccessMsg("")} />

      {loading ? (
        <div className="card">
          <p className="page-description">Đang tải thực đơn của bạn...</p>
        </div>
      ) : !hasPlan || weeklyPlan.length === 0 ? (
        <div className="card workout-empty">
          <h2 className="workout-empty-title">Bạn chưa có thực đơn nào</h2>
          <p className="workout-empty-desc">
            Nhấn nút <strong>Tạo thực đơn 7 ngày</strong> để hệ thống tính toán
            khẩu phần phù hợp với Calo, Macro và ngân sách trong hồ sơ của bạn.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleRequestGenerate}
            disabled={isGenerateDisabled}
          >
            {generating
              ? "Đang sinh thực đơn..."
              : isBubbleAnimating
              ? "Đang hiển thị thực đơn..."
              : "Tạo thực đơn 7 ngày"}
          </button>
        </div>
      ) : (
        <div key={`nutrition-gen-${generationKey}`} className="dash-stack">
          {/* Summary KPI Grid */}
          <section
            className={
              generationKey > 0
                ? "dash-kpi-grid bubble-drop-item"
                : "dash-kpi-grid"
            }
          >
            <div className="dash-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">Calo TB / ngày</span>
              </div>
              <div className="dash-kpi-value">
                {Number(plan.total_calories || 0).toLocaleString("vi-VN")} kcal
              </div>
              <div className="dash-kpi-sub">
                <span>
                  Mục tiêu: {targetCalories.toLocaleString("vi-VN")} kcal/ngày
                </span>
              </div>
            </div>

            <div className="dash-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">Macro TB / ngày (P · C · F)</span>
              </div>
              <div className="dash-kpi-value">
                {Math.round(plan.total_protein_g || 0)}g ·{" "}
                {Math.round(plan.total_carbs_g || 0)}g ·{" "}
                {Math.round(plan.total_fat_g || 0)}g
              </div>
              <div className="dash-kpi-sub">
                <span>
                  Mục tiêu: {targetProtein}g Đạm · {targetCarbs}g Tinh bột ·{" "}
                  {targetFat}g Béo
                </span>
              </div>
            </div>

            <div className="dash-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">Chi phí TB / ngày</span>
              </div>
              <div className="dash-kpi-value">
                {formatVnd(plan.total_cost_vnd)}
              </div>
              <div className="dash-kpi-sub">
                <span>Giới hạn ngân sách: {formatVnd(dailyBudget)}/ngày</span>
              </div>
            </div>

            <div className="dash-kpi-card">
              <div className="dash-kpi-top">
                <span className="dash-kpi-label">
                  {extraBudgetNeeded > 0
                    ? "Ngân sách cần bổ sung"
                    : "Ngân sách còn dư (TB)"}
                </span>
              </div>
              <div className="dash-kpi-value">
                {extraBudgetNeeded > 0
                  ? `+${formatVnd(extraBudgetNeeded)}/ngày`
                  : budgetRemaining >= 0
                  ? formatVnd(budgetRemaining)
                  : `Vượt ${formatVnd(Math.abs(budgetRemaining))}`}
              </div>
              {extraBudgetNeeded > 0 && (
                <div className="dash-kpi-sub">
                  <span>
                    {isFloorBudgetShortfall
                      ? `${daysOverBudget}/${weeklyPlan.length} ngày vượt mức ${formatVnd(dailyBudget)} để đủ sàn calo`
                      : `${daysOverBudget}/${weeklyPlan.length} ngày vượt ngân sách ${formatVnd(dailyBudget)} (do món bạn chọn)`}
                  </span>
                </div>
              )}
            </div>
          </section>

          {specialDietaryNotes.length > 0 && (
            <div className="alert alert-warning" role="status">
              {specialDietaryNotes.map((note, idx) => (
                <div key={idx}>{note}</div>
              ))}
            </div>
          )}

          {/* Day Filter Tabs */}
          <div
            className={
              generationKey > 0
                ? "workout-tabs bubble-drop-item"
                : "workout-tabs"
            }
            style={generationKey > 0 ? { animationDelay: "0.1s" } : undefined}
          >
            <button
              type="button"
              className={
                selectedDay === "ALL" ? "workout-tab active" : "workout-tab"
              }
              onClick={() => handleSelectDayTab("ALL")}
            >
              Cả tuần ({weeklyPlan.length} ngày)
            </button>
            {weeklyPlan.map((dayPlan) => {
              const dayKey = String(dayPlan.day_of_week);
              return (
                <button
                  key={dayKey}
                  type="button"
                  className={
                    String(selectedDay) === dayKey
                      ? "workout-tab active"
                      : "workout-tab"
                  }
                  onClick={() => handleSelectDayTab(dayKey)}
                >
                  {DAY_NAMES[dayPlan.day_of_week] || `Ngày ${dayPlan.day_of_week}`}{" "}
                  · {Math.round(dayPlan.daily_total_calories || 0)} kcal
                </button>
              );
            })}
          </div>

          {/* Daily Meal Cards with 0.3s tab transition & bubble generation transition */}
          <div className="tab-transition-stage">
            {exitingDay !== null && (
              <div
                key={`nutri-exit-${exitingDay}`}
                className="tab-page-pane tab-page-exit dash-stack"
                aria-hidden="true"
              >
                {renderDayMealCards(exitingDays, false)}
              </div>
            )}
            <div
              key={`nutri-active-${selectedDay}`}
              className={
                exitingDay !== null
                  ? "tab-page-pane tab-page-enter dash-stack"
                  : "tab-page-pane dash-stack"
              }
            >
              {renderDayMealCards(
                visibleDays,
                generationKey > 0 && exitingDay === null
              )}
            </div>
          </div>
        </div>
      )}

      {swapTarget && (
        <SwapFoodModal
          key={`${swapTarget.dayOfWeek}-${swapTarget.mealType}-${swapTarget.item.food_id}`}
          dayOfWeek={swapTarget.dayOfWeek}
          dayLabel={swapTarget.dayLabel}
          mealType={swapTarget.mealType}
          currentItem={swapTarget.item}
          dailyBudget={dailyBudget}
          currentDayCost={swapTarget.currentDayCost}
          swapping={swapping}
          swapError={error}
          onSelectCandidate={handleConfirmSwap}
          onClose={() => {
            if (!swapping) {
              setError("");
              setSwapTarget(null);
            }
          }}
        />
      )}

      {confirmGenerateOpen && (
        <div
          className="progress-summary-backdrop"
          onClick={() => setConfirmGenerateOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="nutrition-confirm-generate-title"
        >
          <div
            className="progress-summary-card"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="nutrition-confirm-generate-title"
              className="progress-summary-title"
              style={{ marginBottom: "0.5rem" }}
            >
              Xác nhận sinh lại thực đơn mới?
            </h3>
            <p className="text-muted" style={{ marginBottom: "1rem" }}>
              Thực đơn 7 ngày hiện tại (bao gồm các món bạn đã đổi) sẽ được thay thế bằng thực đơn mới.
            </p>
            <div
              className="progress-summary-footer"
              style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmGenerateOpen(false)}
              >
                Huỷ
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleGenerate}
                disabled={isGenerateDisabled}
              >
                Xác nhận sinh lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

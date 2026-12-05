import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  ImagePlus,
  Sparkles,
  TrendingUp,
  Trophy,
  User,
  Utensils,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MUSCLE_LABELS } from "../../constants/exerciseLabels";
import { useAuth } from "../../context/useAuth";
import { exerciseService } from "../../services/exerciseService";
import { nutritionService } from "../../services/nutritionService";
import { progressService } from "../../services/progressService";
import { workoutService } from "../../services/workoutService";

const FEATURE_CARDS = [
  {
    icon: Dumbbell,
    title: "Lịch tập luyện",
    description:
      "Tự động chia lịch Full Body, Upper/Lower hoặc Push/Pull/Legs theo lịch rảnh và lọc bỏ bài tập rủi ro theo bệnh nền.",
    image: "/workout_plan.png",
    to: "/workout",
    cta: "Mở Lịch tập",
  },
  {
    icon: BookOpen,
    title: "Kho bài tập",
    description:
      "Tra cứu nhanh theo tên, nhóm cơ chính, cường độ vận động kèm hướng dẫn kỹ thuật và lưu ý y khoa chi tiết.",
    image: "/exercise_library.png",
    to: "/exercises",
    cta: "Khám phá Kho bài tập",
  },
  {
    icon: Utensils,
    title: "Thực đơn dinh dưỡng",
    description:
      "Phân bổ 3 bữa Sáng · Trưa · Tối cho cả tuần theo đúng mức Calo/Macro mục tiêu và ngân sách ăn uống hằng ngày.",
    image: "/meal_plan.png",
    to: "/nutrition",
    cta: "Xem Thực đơn",
  },
  {
    icon: TrendingUp,
    title: "Theo dõi tiến độ",
    description:
      "Ghi nhận mức tạ, số hiệp, số lần lặp theo từng ngày và trực quan hóa biểu đồ tăng tiến sức mạnh theo thời gian.",
    image: "/progress.png",
    to: "/progress",
    cta: "Mở Tiến độ",
  },
  {
    icon: User,
    title: "Hồ sơ cá nhân",
    description:
      "Quản lý chỉ số sinh trắc, IBW, BMI, BMR, TDEE, mục tiêu năng lượng và cập nhật lịch rảnh hay ngân sách tức thì.",
    image: "/profile.png",
    to: "/profile",
    cta: "Quản lý Hồ sơ",
  },
];

function getIsoWeekday(date) {
  const jsDay = date.getDay();
  return jsDay === 0 ? 7 : jsDay;
}

function toIsoDateStr(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getCurrentWeekRange(now) {
  const isoToday = getIsoWeekday(now);
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - (isoToday - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    startStr: toIsoDateStr(monday),
    endStr: toIsoDateStr(sunday),
  };
}

function formatTodayVi(date) {
  const dayNames = [
    "Chủ nhật",
    "Thứ 2",
    "Thứ 3",
    "Thứ 4",
    "Thứ 5",
    "Thứ 6",
    "Thứ 7",
  ];
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dayNames[date.getDay()]}, ${dd}/${mm}/${yyyy}`;
}

function formatSessionName(sessionName, fallbackSplit) {
  const cleaned = String(sessionName || "")
    .replace(/\s*[-–]?\s*Session\s*\d*/gi, "")
    .trim();
  return cleaned || fallbackSplit || "Buổi tập";
}

function formatExerciseShortName(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  const match = raw.match(/\(([^)]+)\)\s*$/);
  if (match && /[a-zA-Z]/.test(match[1])) {
    return match[1].trim();
  }
  return raw;
}

function formatVnd(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")} đ`;
}

function getBmiCategory(bmi) {
  if (bmi == null) return "Chưa có";
  if (bmi < 18.5) return "Thiếu cân";
  if (bmi < 25) return "Bình thường";
  if (bmi < 30) return "Thừa cân";
  return "Béo phì";
}

function ConcentricRings({ sessionsPct = 0, setsPct = 0 }) {
  const rings = [
    { r: 48, pct: sessionsPct, color: "var(--primary)" },
    { r: 33, pct: setsPct, color: "var(--warm-accent)" },
  ];

  return (
    <svg
      width="120"
      height="120"
      viewBox="0 0 120 120"
      className="bento-concentric-svg"
      aria-hidden="true"
    >
      {rings.map((ring) => {
        const c = 2 * Math.PI * ring.r;
        const clamped = Math.max(0, Math.min(100, ring.pct));
        const offset = c * (1 - clamped / 100);
        return (
          <g key={ring.r}>
            <circle
              cx="60"
              cy="60"
              r={ring.r}
              fill="none"
              stroke="var(--surface-subtle)"
              strokeWidth="10"
            />
            <circle
              cx="60"
              cy="60"
              r={ring.r}
              fill="none"
              stroke={ring.color}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={offset}
              transform="rotate(-90 60 60)"
              className="bento-ring-progress"
            />
          </g>
        );
      })}
    </svg>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();

  const [now] = useState(() => new Date());
  const todayStr = useMemo(() => toIsoDateStr(now), [now]);
  const todayIso = useMemo(() => getIsoWeekday(now), [now]);
  const weekRange = useMemo(() => getCurrentWeekRange(now), [now]);

  const initialWorkoutCache = workoutService.peekWorkoutPlan();
  const initialMealCache = nutritionService.peekMealPlan();
  const initialWeeklyCache = progressService.peekWeeklySummary(todayStr);
  const initialCalendarCache = progressService.peekCalendar(
    weekRange.startStr,
    weekRange.endStr
  );
  const hasInitialCache = Boolean(
    initialWorkoutCache !== undefined &&
      initialWeeklyCache !== undefined &&
      initialCalendarCache !== undefined
  );

  const [workoutData, setWorkoutData] = useState(() =>
    initialWorkoutCache?.has_plan ? initialWorkoutCache.workout_plan || null : null
  );
  const [mealData, setMealData] = useState(() =>
    Array.isArray(initialMealCache?.weekly_plan) &&
    initialMealCache.weekly_plan.length > 0
      ? initialMealCache
      : null
  );
  const [weeklySummary, setWeeklySummary] = useState(
    () => initialWeeklyCache ?? null
  );
  const [weeklyCalendarDays, setWeeklyCalendarDays] = useState(() =>
    Array.isArray(initialCalendarCache?.days) ? initialCalendarCache.days : []
  );
  const [loading, setLoading] = useState(!hasInitialCache);
  const [workoutListAtBottom, setWorkoutListAtBottom] = useState(false);

  function handleWorkoutListScroll(e) {
    const el = e.currentTarget;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 8;
    setWorkoutListAtBottom((prev) => (prev === atBottom ? prev : atBottom));
  }

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      const [workoutRes, mealRes, progressRes, calendarRes] =
        await Promise.allSettled([
          workoutService.getWorkoutPlan(),
          nutritionService.getMealPlan(),
          progressService.getWeeklySummary(todayStr),
          progressService.getCalendar(weekRange.startStr, weekRange.endStr),
        ]);

      if (!active) return;

      if (workoutRes.status === "fulfilled" && workoutRes.value?.has_plan) {
        setWorkoutData(workoutRes.value.workout_plan || null);
      } else {
        setWorkoutData(null);
      }

      if (
        mealRes.status === "fulfilled" &&
        Array.isArray(mealRes.value?.weekly_plan) &&
        mealRes.value.weekly_plan.length > 0
      ) {
        setMealData(mealRes.value);
      } else {
        setMealData(null);
      }

      if (progressRes.status === "fulfilled" && progressRes.value) {
        setWeeklySummary(progressRes.value);
      } else {
        setWeeklySummary(null);
      }

      if (
        calendarRes.status === "fulfilled" &&
        Array.isArray(calendarRes.value?.days)
      ) {
        setWeeklyCalendarDays(calendarRes.value.days);
      } else {
        setWeeklyCalendarDays([]);
      }

      setLoading(false);

      // Nạp ngầm dữ liệu các tab phụ (Kho bài tập & Tiến độ) để chuyển trang tức thì
      Promise.allSettled([
        exerciseService.getExercises(),
        progressService.getWeightStats(),
        progressService.getLoggedExercises(),
      ]).catch(() => {});
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [todayStr, weekRange.endStr, weekRange.startStr]);

  const bio = user?.biometrics || {};
  const targets = user?.plan_targets || {};

  const schedule = useMemo(
    () => workoutData?.weekly_schedule || [],
    [workoutData]
  );

  // Determine completed session indices this week & next session to show
  const completedSessionIndices = useMemo(() => {
    const set = new Set();
    for (const dayLog of weeklyCalendarDays) {
      if (
        typeof dayLog?.session_index === "number" &&
        dayLog.session_index >= 0 &&
        dayLog.session_index < schedule.length
      ) {
        set.add(dayLog.session_index);
      }
    }
    return set;
  }, [weeklyCalendarDays, schedule.length]);

  const plannedSessions = Number(
    weeklySummary?.planned_sessions ??
    schedule.length ??
    targets.available_days?.length ??
    0
  );
  const completedSessions = Number(
    weeklySummary?.completed_sessions ?? completedSessionIndices.size ?? 0
  );

  const isWeekAllCompleted =
    schedule.length > 0 &&
    (completedSessionIndices.size >= schedule.length ||
      completedSessions >= schedule.length);

  const nextSessionIndex = useMemo(() => {
    if (schedule.length === 0 || isWeekAllCompleted) return -1;
    for (let i = 0; i < schedule.length; i += 1) {
      if (!completedSessionIndices.has(i)) return i;
    }
    return Math.min(completedSessions, schedule.length - 1);
  }, [schedule.length, isWeekAllCompleted, completedSessionIndices, completedSessions]);

  const nextSession =
    nextSessionIndex >= 0 ? schedule[nextSessionIndex] || null : null;
  const nextExercises = nextSession?.exercises || [];

  // Today's meals
  const todayMealDay = useMemo(() => {
    const wp = mealData?.weekly_plan || [];
    return wp.find((d) => Number(d?.day_of_week) === todayIso) || null;
  }, [mealData, todayIso]);

  const todayMeals = useMemo(() => todayMealDay?.meals || [], [todayMealDay]);
  const todayCost = Number(todayMealDay?.daily_total_cost || 0);
  const todayCalories = useMemo(() => {
    if (todayMealDay?.daily_total_calories != null) {
      return Number(todayMealDay.daily_total_calories);
    }
    return todayMeals.reduce(
      (sum, meal) => sum + Number(meal?.total_calories || 0),
      0
    );
  }, [todayMealDay, todayMeals]);

  const todayMacros = useMemo(() => {
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    for (const meal of todayMeals) {
      for (const item of meal?.items || []) {
        protein += Number(item?.protein_g || 0);
        carbs += Number(item?.carbs_g || 0);
        fat += Number(item?.fat_g || 0);
      }
    }
    return {
      protein: Math.round(protein),
      carbs: Math.round(carbs),
      fat: Math.round(fat),
    };
  }, [todayMeals]);

  // Weekly progress numbers
  const adherencePct = Number(weeklySummary?.adherence_pct ?? 0);
  const plannedSets = Number(weeklySummary?.planned_total_sets ?? 0);
  const completedSets = Number(weeklySummary?.completed_total_sets ?? 0);
  const setsPct =
    plannedSets > 0
      ? Math.min(100, Math.round((completedSets / plannedSets) * 100))
      : 0;
  const remainingSessions = Math.max(0, plannedSessions - completedSessions);

  const dashboardContent = (
    <div className="dash-bento-page">
      {/* Compact Welcome Strip */}
      <section className="dash-welcome-strip">
        <div>
          <span className="dash-date-pill">
            <CalendarDays size={14} aria-hidden="true" />
            <span>{formatTodayVi(now)}</span>
          </span>
          <h1 className="dash-welcome-title">
            Xin chào, {user?.full_name || "bạn"}
          </h1>
        </div>
      </section>

      {/* SECTION 1: BENTO GRID (4 Balanced Cards) */}
      <section className="bento-grid" aria-label="Tổng quan hôm nay">
        {/* Card 1: Buổi tập hôm nay (Sequential Session 1 -> 2 -> ... -> Done) */}
        <article className="bento-card bento-card-workout">
          <div className="bento-card-head">
            <div className="bento-title-row">
              <span className="bento-title-icon" aria-hidden="true">
                <Dumbbell size={20} strokeWidth={2.1} />
              </span>
              <h2 className="bento-card-title">Buổi tập hôm nay</h2>
            </div>
          </div>

          {/* Session Progression Strip (Buổi 1, Buổi 2, ...) */}
          {!loading && schedule.length > 0 && (
            <div className="bento-session-strip" aria-label="Tiến độ các buổi tập trong tuần">
              {schedule.map((_, idx) => {
                const isDone =
                  completedSessionIndices.has(idx) ||
                  (completedSessionIndices.size === 0 && idx < completedSessions);
                const isCurrent = !isWeekAllCompleted && idx === nextSessionIndex;
                return (
                  <div
                    key={idx}
                    className={`bento-session-pill${isDone ? " is-done" : ""}${isCurrent ? " is-current" : ""
                      }`}
                  >
                    {isDone ? (
                      <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                    ) : null}
                    <span>Buổi {idx + 1}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Session Body */}
          <div className="bento-workout-body">
            {loading ? (
              <div className="bento-skeleton-stack">
                <div className="bento-skeleton-row" />
                <div className="bento-skeleton-row" />
                <div className="bento-skeleton-row" />
              </div>
            ) : !workoutData || schedule.length === 0 ? (
              <div className="bento-empty-box">
                <Sparkles size={22} aria-hidden="true" />
                <p>Bạn chưa tạo lịch tập cá nhân hóa cho tuần này.</p>
              </div>
            ) : isWeekAllCompleted ? (
              <div className="bento-done-box">
                <span className="bento-done-icon" aria-hidden="true">
                  <Trophy size={26} />
                </span>
                <strong>Đã hoàn thành xong!</strong>
                <p>
                  Tuyệt vời! Bạn đã hoàn thành toàn bộ{" "}
                  <strong>
                    {completedSessions}/{schedule.length} buổi tập
                  </strong>{" "}
                  trong tuần này.
                </p>
              </div>
            ) : (
              <>
                <div className="bento-session-banner">
                  <div className="bento-session-name">
                    Buổi {nextSessionIndex + 1} —{" "}
                    {formatSessionName(
                      nextSession?.session_name,
                      workoutData.split_type
                    )}
                  </div>
                  <span className="bento-session-count">
                    {nextExercises.length} bài tập
                  </span>
                </div>

                <div
                  className={`bento-list-scroll-wrap${nextExercises.length > 4 && !workoutListAtBottom
                      ? " has-more"
                      : ""
                    }`}
                >
                  <ul
                    className={`bento-list${nextExercises.length > 4 ? " bento-list-scrollable" : ""
                      }`}
                    onScroll={
                      nextExercises.length > 4
                        ? handleWorkoutListScroll
                        : undefined
                    }
                  >
                    {nextExercises.map((ex, idx) => (
                      <li
                        key={`${ex.exercise_id}-${idx}`}
                        className="bento-list-item"
                      >
                        <span className="bento-list-index">{idx + 1}</span>
                        <div className="bento-list-copy">
                          <div className="bento-list-title">
                            {formatExerciseShortName(ex.name)}
                          </div>
                          <div className="bento-list-sub">
                            {ex.sets} hiệp × {ex.reps} lần
                            {ex.target_muscle
                              ? ` · ${MUSCLE_LABELS[ex.target_muscle] ||
                              ex.target_muscle
                              }`
                              : ""}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {nextExercises.length > 4 && (
                  <div
                    className={`bento-scroll-hint${workoutListAtBottom ? " is-end" : ""
                      }`}
                  >
                    <ChevronDown size={14} aria-hidden="true" />
                    <span>
                      {workoutListAtBottom
                        ? `Đã xem hết ${nextExercises.length} bài tập`
                        : `Lướt xuống để xem thêm ${nextExercises.length - 4} bài tập khác`}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          <Link
            to={workoutData ? "/progress" : "/workout"}
            className="bento-cta-pill bento-cta-primary"
          >
            <span>
              {!workoutData
                ? "Tạo lịch tập ngay"
                : isWeekAllCompleted
                  ? "Xem lại nhật ký tuần này"
                  : `Bắt đầu ghi nhận Buổi ${nextSessionIndex + 1}`}
            </span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </article>

        {/* Card 2: Lịch ăn hôm nay */}
        <article className="bento-card bento-card-meals">
          <div className="bento-card-head">
            <div className="bento-title-row">
              <span className="bento-title-icon" aria-hidden="true">
                <Utensils size={20} strokeWidth={2.1} />
              </span>
              <h2 className="bento-card-title">Lịch ăn hôm nay</h2>
            </div>
          </div>

          {!loading && todayMealDay && todayMeals.length > 0 && (
            <div className="bento-meal-summary" aria-label="Tổng quan dinh dưỡng hôm nay">
              <div className="bento-meal-summary-stat">
                <span className="bento-meal-summary-label">Chi phí</span>
                <strong className="bento-meal-summary-val">
                  {formatVnd(todayCost)}
                </strong>
              </div>
              <span className="bento-meal-summary-sep" aria-hidden="true" />
              <div className="bento-meal-summary-stat">
                <span className="bento-meal-summary-label">Calories</span>
                <strong className="bento-meal-summary-val">
                  {Math.round(todayCalories).toLocaleString("vi-VN")} kcal
                </strong>
              </div>
              <span className="bento-meal-summary-sep" aria-hidden="true" />
              <div className="bento-meal-summary-stat is-macro">
                <span className="bento-meal-summary-label">Macro</span>
                <div className="bento-meal-macro-row">
                  <span className="bento-meal-macro-pill is-protein">
                    <span className="bento-macro-dot" aria-hidden="true" />
                    P {todayMacros.protein}g
                  </span>
                  <span className="bento-meal-macro-pill is-carb">
                    <span className="bento-macro-dot" aria-hidden="true" />
                    C {todayMacros.carbs}g
                  </span>
                  <span className="bento-meal-macro-pill is-fat">
                    <span className="bento-macro-dot" aria-hidden="true" />
                    F {todayMacros.fat}g
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="bento-meals-body">
            {loading ? (
              <div className="bento-skeleton-stack">
                <div className="bento-skeleton-row" />
                <div className="bento-skeleton-row" />
                <div className="bento-skeleton-row" />
              </div>
            ) : !todayMealDay || todayMeals.length === 0 ? (
              <div className="bento-empty-box">
                <Utensils size={22} aria-hidden="true" />
                <p>
                  Chưa có thực đơn dinh dưỡng 7 ngày. Hãy tạo thực đơn tự động
                  theo ngân sách!
                </p>
              </div>
            ) : (
              <ul className="bento-meal-list">
                {todayMeals.map((meal, idx) => {
                  const itemNames = (meal.items || [])
                    .map((it) => it.name)
                    .filter(Boolean)
                    .slice(0, 3)
                    .join(" · ");
                  return (
                    <li
                      key={`${meal.meal_name}-${idx}`}
                      className="bento-meal-item"
                    >
                      <div className="bento-meal-row-top">
                        <strong className="bento-meal-name">
                          {meal.meal_name}
                        </strong>
                        <span className="bento-meal-kcal">
                          {Math.round(Number(meal.total_calories || 0))} kcal
                        </span>
                      </div>
                      <p className="bento-meal-foods">
                        {itemNames || "Đang cập nhật món ăn"}
                        {(meal.items || []).length > 3
                          ? ` (+${meal.items.length - 3} món)`
                          : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <Link to="/nutrition" className="bento-cta-pill bento-cta-secondary">
            <span>{mealData ? "Xem thực đơn 7 ngày" : "Tạo thực đơn ngay"}</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </article>

        {/* Card 3: Tiến độ tuần này */}
        <article className="bento-card bento-card-progress">
          <div className="bento-card-head">
            <div className="bento-title-row">
              <span className="bento-title-icon" aria-hidden="true">
                <TrendingUp size={20} strokeWidth={2.1} />
              </span>
              <h2 className="bento-card-title">Tiến độ tuần này</h2>
            </div>
            <span className="bento-chip">{Math.round(adherencePct)}%</span>
          </div>

          <div className="bento-progress-bar-wrap">
            <div className="bento-progress-bar-track">
              <div
                className="bento-progress-bar-fill"
                style={{ width: `${Math.min(100, Math.round(adherencePct))}%` }}
              />
            </div>
          </div>

          {plannedSessions > 0 && (
            <div
              className={`bento-momentum-pill${isWeekAllCompleted ? " is-done" : ""
                }`}
            >
              {isWeekAllCompleted
                ? "Xuất sắc! Bạn đã hoàn thành trọn vẹn 100% mục tiêu tuần này."
                : completedSessions > 0 && remainingSessions > 0
                  ? `Chỉ còn ${remainingSessions} buổi nữa là chốt 100% tuần — giữ vững đà tập nhé!`
                  : "Hoàn thành Buổi 1 hôm nay để khởi động đà tập luyện tuần này."}
            </div>
          )}

          <div className="bento-performance-grid">
            <div className="bento-perf-metrics">
              <div className="bento-perf-item">
                <span className="bento-perf-dot emerald" />
                <div>
                  <div className="bento-perf-val">
                    {completedSessions}/{plannedSessions || 0} buổi
                  </div>
                  <div className="bento-perf-label">Buổi tập hoàn thành</div>
                </div>
              </div>
              <div className="bento-perf-item">
                <span className="bento-perf-dot sky" />
                <div>
                  <div className="bento-perf-val">
                    {completedSets}/{plannedSets || 0} set
                  </div>
                  <div className="bento-perf-label">Khối lượng hiệp tập</div>
                </div>
              </div>
            </div>

            <ConcentricRings sessionsPct={adherencePct} setsPct={setsPct} />
          </div>

          <Link to="/progress" className="bento-link-subtle">
            <span>Mở lịch theo dõi tiến độ</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </article>

        {/* Card 4: Chỉ số cơ thể (Cân nặng hiện tại & BMI hiện tại) */}
        <article className="bento-card bento-card-metrics">
          <div className="bento-card-head">
            <div className="bento-title-row">
              <span className="bento-title-icon" aria-hidden="true">
                <Activity size={20} strokeWidth={2.1} />
              </span>
              <h2 className="bento-card-title">Chỉ số cơ thể</h2>
            </div>
          </div>

          <div className="bento-mini-stats bento-mini-stats-2">
            <div className="bento-mini-stat bento-mini-stat-lg">
              <span className="bento-mini-label">Cân nặng hiện tại</span>
              <strong className="bento-mini-value">
                {bio.weight_kg != null ? `${bio.weight_kg} kg` : "—"}
              </strong>
              <span className="bento-mini-hint">
                {bio.height_cm != null ? `Chiều cao ${bio.height_cm} cm` : "Chưa cập nhật"}
              </span>
            </div>
            <div className="bento-mini-stat bento-mini-stat-lg">
              <span className="bento-mini-label">BMI hiện tại</span>
              <strong className="bento-mini-value">
                {bio.bmi != null ? bio.bmi : "—"}
              </strong>
              <span className="bento-mini-hint">{getBmiCategory(bio.bmi)}</span>
            </div>
          </div>

          <Link to="/profile" className="bento-link-subtle">
            <span>Xem &amp; giải thích toàn bộ chỉ số</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </article>
      </section>

      {/* SECTION 2: SEPARATE CORE FEATURES AREA WITH IMAGE SLOTS */}
      <section
        className="dash-features-band"
        aria-labelledby="core-features-heading"
      >
        <div className="dash-features-band-head">
          <h2 id="core-features-heading" className="dash-features-band-title">
            Các chức năng chính
          </h2>
        </div>

        <div className="dash-feature-bento-grid">
          {FEATURE_CARDS.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.to} className="bento-feature-card">
                {/* Dedicated 16:10 image slot */}
                <div
                  className={`bento-feature-media${feature.image ? " has-img" : ""
                    }`}
                >
                  {feature.image ? (
                    <img
                      src={feature.image}
                      alt={feature.title}
                      width={1900}
                      height={871}
                      decoding="async"
                      className="bento-feature-img"
                    />
                  ) : (
                    <div
                      className="bento-feature-placeholder"
                      aria-hidden="true"
                    >
                      <ImagePlus size={22} strokeWidth={1.7} />
                      <span>Khung hình ảnh</span>
                    </div>
                  )}
                  <span
                    className="bento-feature-badge-icon"
                    aria-hidden="true"
                  >
                    <Icon size={17} strokeWidth={2.1} />
                  </span>
                </div>

                <div className="bento-feature-content">
                  <h3 className="bento-feature-title">{feature.title}</h3>
                  <p className="bento-feature-desc">{feature.description}</p>
                  <Link to={feature.to} className="bento-feature-cta">
                    <span>{feature.cta}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );

  return dashboardContent;
}

import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  PlayCircle,
  Plus,
  Save,
  Scale,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ToastNotice from "../../components/common/ToastNotice";
import ExerciseDetailModal from "../../components/exercises/ExerciseDetailModal";
import SessionSummaryModal from "../../components/progress/SessionSummaryModal";
import { INTENSITY_LABELS, MUSCLE_LABELS } from "../../constants/exerciseLabels";
import { useAuth } from "../../context/useAuth";
import { getApiErrorMessage } from "../../services/api";
import { exerciseService } from "../../services/exerciseService";
import { progressService } from "../../services/progressService";
import { evaluateExerciseRepNotice } from "../../utils/progressionHelper";

const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAY_FULL = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
];

function toYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseYMD(ymd) {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getMondayOfWeek(d) {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function addDays(d, amount) {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() + amount);
  return copy;
}

function formatViDateFull(ymd) {
  const d = parseYMD(ymd);
  const wd = WEEKDAY_FULL[d.getDay()];
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${wd}, ${dd}/${mm}/${yyyy}`;
}

function formatViDateShort(ymd) {
  const d = parseYMD(ymd);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function buildMonthGrid(year, monthIndex) {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const lastOfMonth = new Date(year, monthIndex + 1, 0);
  const startGrid = getMondayOfWeek(firstOfMonth);
  const cells = [];
  let cursor = new Date(startGrid);
  // Luôn phủ kín các tuần chứa tháng hiện tại (5 hoặc 6 hàng x 7 cột)
  while (cursor <= lastOfMonth || cells.length % 7 !== 0) {
    cells.push(new Date(cursor));
    cursor = addDays(cursor, 1);
  }
  return cells;
}

function getInitialMinMonthStart(createdAt) {
  if (createdAt) {
    const created = new Date(createdAt);
    if (!Number.isNaN(created.getTime())) {
      return `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, "0")}-01`;
    }
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

function buildDraftExercisesFromDay(exercises) {
  return (exercises || []).map((ex) => {
    const loggedSets = ex.logged_sets || [];
    const prevSets = ex.previous_sets || [];
    const plannedSetsCount = Math.max(1, Number(ex.planned_sets) || 3);
    const plannedRepsStr = String(ex.planned_reps || 10);

    if (loggedSets.length > 0) {
      return {
        ...ex,
        draftSets: loggedSets.map((s, idx) => ({
          weight_kg: String(s.weight_kg),
          reps: String(s.reps),
          placeholder_weight:
            prevSets[idx] != null ? String(prevSets[idx].weight_kg) : "0",
          placeholder_reps:
            prevSets[idx] != null
              ? String(prevSets[idx].reps)
              : plannedRepsStr,
        })),
      };
    }

    if (prevSets.length > 0) {
      return {
        ...ex,
        draftSets: prevSets.map((ps) => ({
          weight_kg: "",
          reps: "",
          placeholder_weight: String(ps.weight_kg),
          placeholder_reps: String(ps.reps),
        })),
      };
    }

    return {
      ...ex,
      draftSets: Array.from({ length: plannedSetsCount }, () => ({
        weight_kg: "",
        reps: "",
        placeholder_weight: "0",
        placeholder_reps: plannedRepsStr,
      })),
    };
  });
}

export default function ProgressPage() {
  const { user, refreshProfile } = useAuth();
  const todayStr = useMemo(() => toYMD(new Date()), []);

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [viewAnchorDate, setViewAnchorDate] = useState(() => parseYMD(todayStr));

  const initialWeekStart = useMemo(
    () => toYMD(getMondayOfWeek(parseYMD(todayStr))),
    [todayStr]
  );
  const initialWeekEnd = useMemo(
    () => toYMD(addDays(getMondayOfWeek(parseYMD(todayStr)), 6)),
    [todayStr]
  );
  const initialCalendarCache = progressService.peekCalendar(
    initialWeekStart,
    initialWeekEnd
  );
  const initialWeeklyCache = progressService.peekWeeklySummary(todayStr);
  const initialWeightCache = progressService.peekWeightStats();
  const initialLoggedCache = progressService.peekLoggedExercises();

  const [minMonthStart, setMinMonthStart] = useState(
    () =>
      initialCalendarCache?.min_month_start ||
      getInitialMinMonthStart(user?.created_at)
  );

  const [calendarDaysMap, setCalendarDaysMap] = useState(() => {
    const map = {};
    for (const item of initialCalendarCache?.days || []) {
      map[item.logged_date] = item;
    }
    return map;
  });
  const [calendarPlannedMap, setCalendarPlannedMap] = useState(() => {
    const map = {};
    for (const item of initialCalendarCache?.planned_days || []) {
      map[item.date] = item;
    }
    return map;
  });
  const [weeklySummary, setWeeklySummary] = useState(
    () => initialWeeklyCache ?? null
  );
  const [weightStats, setWeightStats] = useState(
    () => initialWeightCache ?? null
  );
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [dayData, setDayData] = useState(null);
  const [bodyWeightInput, setBodyWeightInput] = useState("");
  const [draftExercises, setDraftExercises] = useState([]);
  const [dayLoading, setDayLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [loggedSessionsCount, setLoggedSessionsCount] = useState(() =>
    Number(
      initialLoggedCache?.total_days ??
      (Array.isArray(initialLoggedCache?.sessions_by_date)
        ? initialLoggedCache.sessions_by_date.length
        : 0)
    )
  );

  const [error, setError] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  const fatLossWeightWarning = useMemo(() => {
    if (!weightStats?.has_data) return null;
    if (weightStats.fat_loss_weight_warning !== undefined) {
      return weightStats.fat_loss_weight_warning;
    }
    const goal = String(user?.plan_targets?.fitness_goal || "").toLowerCase();
    if (goal !== "fat_loss") return null;

    const weights = (weightStats.chart || [])
      .map((pt) => Number(pt?.body_weight_kg))
      .filter((n) => Number.isFinite(n));

    let consecutive = 0;
    for (let i = weights.length - 1; i > 0; i -= 1) {
      if (weights[i] > weights[i - 1]) {
        consecutive += 1;
      } else {
        break;
      }
    }
    if (consecutive < 3) return null;

    const fromWeight = Number(weights[weights.length - 1 - consecutive].toFixed(1));
    const toWeight = Number(weights[weights.length - 1].toFixed(1));
    const totalGain = Number((toWeight - fromWeight).toFixed(1));
    return {
      active: true,
      consecutive_increases: consecutive,
      from_weight_kg: fromWeight,
      to_weight_kg: toWeight,
      total_gain_kg: totalGain,
      title: `Cảnh báo tăng cân ${consecutive} lần liên tiếp`,
      message: `Mục tiêu của bạn là Giảm mỡ (Fat Loss), nhưng cân nặng đã tăng ${consecutive} lần liên tiếp (+${totalGain} kg, từ ${fromWeight} kg lên ${toWeight} kg). Hãy kiểm tra lại lượng calo nạp vào, đồ ăn phụ/nước ngọt và độ đều đặn của các buổi tập.`,
    };
  }, [weightStats, user?.plan_targets?.fitness_goal]);

  // 4-Tab Exercise Detail Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalExercise, setModalExercise] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");
  const [modalRefreshKey, setModalRefreshKey] = useState(0);
  const [modalInitialTab, setModalInitialTab] = useState("overview");

  // Modal thống kê tổng kết sau buổi tập
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);

  const minMonthDate = useMemo(() => parseYMD(minMonthStart), [minMonthStart]);
  const isFutureSelected = selectedDate > todayStr;

  // Tính danh sách ngày hiển thị trong Calendar (tuần hoặc tháng)
  const visibleCalendarDates = useMemo(() => {
    if (!calendarExpanded) {
      const monday = getMondayOfWeek(viewAnchorDate);
      return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    }
    return buildMonthGrid(
      viewAnchorDate.getFullYear(),
      viewAnchorDate.getMonth()
    );
  }, [calendarExpanded, viewAnchorDate]);

  const calendarRangeStart = useMemo(
    () => toYMD(visibleCalendarDates[0]),
    [visibleCalendarDates]
  );
  const calendarRangeEnd = useMemo(
    () => toYMD(visibleCalendarDates[visibleCalendarDates.length - 1]),
    [visibleCalendarDates]
  );

  // Kiểm tra nút Lùi tuần/tháng có vượt quá tháng tạo tài khoản không
  const canGoPrev = useMemo(() => {
    if (!calendarExpanded) {
      const prevWeekSunday = addDays(getMondayOfWeek(viewAnchorDate), -1);
      return prevWeekSunday >= minMonthDate;
    }
    const prevMonth = new Date(
      viewAnchorDate.getFullYear(),
      viewAnchorDate.getMonth() - 1,
      1
    );
    return prevMonth >= minMonthDate;
  }, [calendarExpanded, viewAnchorDate, minMonthDate]);

  // Cho phép chuyển sang tuần/tháng tiếp theo để xem trước các buổi tập sắp tới
  const canGoNext = true;

  const fetchCalendarRange = useCallback(async (startStr, endStr) => {
    try {
      const data = await progressService.getCalendar(startStr, endStr);
      if (data?.min_month_start) {
        setMinMonthStart(data.min_month_start);
      }
      const nextMap = {};
      for (const item of data?.days || []) {
        nextMap[item.logged_date] = item;
      }
      setCalendarDaysMap(nextMap);
      const nextPlanned = {};
      for (const item of data?.planned_days || []) {
        nextPlanned[item.date] = item;
      }
      setCalendarPlannedMap(nextPlanned);
    } catch {
      // Lỗi sẽ được hiển thị ở phần tải ngày nếu cần
    }
  }, []);

  const fetchLoggedExercises = useCallback(async () => {
    try {
      const data = await progressService.getLoggedExercises();
      setLoggedSessionsCount(
        Number(
          data?.total_days ??
          (Array.isArray(data?.sessions_by_date)
            ? data.sessions_by_date.length
            : 0)
        )
      );
    } catch {
      setLoggedSessionsCount(0);
    }
  }, []);

  const anchorDateStr = useMemo(() => toYMD(viewAnchorDate), [viewAnchorDate]);

  const fetchWeeklySummary = useCallback(async (dateStr) => {
    try {
      const data = await progressService.getWeeklySummary(dateStr);
      setWeeklySummary(data);
    } catch {
      // Giữ nguyên state hiện tại nếu lỗi tạm thời
    }
  }, []);

  const fetchWeightStats = useCallback(async () => {
    try {
      const data = await progressService.getWeightStats();
      setWeightStats(data);
    } catch {
      // Giữ nguyên state hiện tại nếu lỗi tạm thời
    }
  }, []);

  const loadDayDetail = useCallback(async (dateStr, sessionIdx = null) => {
    setDayLoading(true);
    setError("");
    try {
      const data = await progressService.getDayProgress(dateStr, sessionIdx);
      if (data?.min_month_start) {
        setMinMonthStart(data.min_month_start);
      }
      setDayData(data);
      setBodyWeightInput(
        data?.body_weight_kg !== null && data?.body_weight_kg !== undefined
          ? String(data.body_weight_kg)
          : ""
      );
      setDraftExercises(buildDraftExercisesFromDay(data?.exercises));
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể tải dữ liệu tập luyện của ngày này.")
      );
    } finally {
      setDayLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function runCalendarLoad() {
      try {
        const data = await progressService.getCalendar(
          calendarRangeStart,
          calendarRangeEnd
        );
        if (!isMounted) return;
        if (data?.min_month_start) {
          setMinMonthStart(data.min_month_start);
        }
        const nextMap = {};
        for (const item of data?.days || []) {
          nextMap[item.logged_date] = item;
        }
        setCalendarDaysMap(nextMap);
        const nextPlanned = {};
        for (const item of data?.planned_days || []) {
          nextPlanned[item.date] = item;
        }
        setCalendarPlannedMap(nextPlanned);
      } catch {
        // Lỗi tải chi tiết sẽ được hiển thị ở phần ngày đang chọn
      }
    }

    runCalendarLoad();
    return () => {
      isMounted = false;
    };
  }, [calendarRangeStart, calendarRangeEnd]);

  useEffect(() => {
    if (!dayModalOpen) return undefined;
    let isMounted = true;

    async function runDayLoad() {
      const cachedDay = progressService.peekDayProgress(selectedDate, null);
      if (cachedDay === undefined) {
        setDayLoading(true);
      }
      setError("");
      try {
        const data = await progressService.getDayProgress(selectedDate, null);
        if (!isMounted) return;
        if (data?.min_month_start) {
          setMinMonthStart(data.min_month_start);
        }
        setDayData(data);
        setBodyWeightInput(
          data?.body_weight_kg !== null && data?.body_weight_kg !== undefined
            ? String(data.body_weight_kg)
            : ""
        );
        setDraftExercises(buildDraftExercisesFromDay(data?.exercises));
      } catch (err) {
        if (isMounted) {
          setError(
            getApiErrorMessage(
              err,
              "Không thể tải dữ liệu tập luyện của ngày này."
            )
          );
        }
      } finally {
        if (isMounted) {
          setDayLoading(false);
        }
      }
    }

    runDayLoad();
    return () => {
      isMounted = false;
    };
  }, [selectedDate, dayModalOpen]);

  useEffect(() => {
    if (!dayModalOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape" && !modalOpen && !summaryModalOpen) {
        setDayModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dayModalOpen, modalOpen, summaryModalOpen]);

  useEffect(() => {
    let isMounted = true;

    async function runExercisesLoad() {
      try {
        const data = await progressService.getLoggedExercises();
        if (isMounted) {
          setLoggedSessionsCount(
            Number(
              data?.total_days ??
              (Array.isArray(data?.sessions_by_date)
                ? data.sessions_by_date.length
                : 0)
            )
          );
        }
      } catch {
        if (isMounted) {
          setLoggedSessionsCount(0);
        }
      }
    }

    runExercisesLoad();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function runWeeklySummaryLoad() {
      try {
        const data = await progressService.getWeeklySummary(anchorDateStr);
        if (isMounted) {
          setWeeklySummary(data);
        }
      } catch {
        if (isMounted) {
          setWeeklySummary(null);
        }
      }
    }

    runWeeklySummaryLoad();
    return () => {
      isMounted = false;
    };
  }, [anchorDateStr]);

  useEffect(() => {
    let isMounted = true;

    async function runWeightStatsLoad() {
      try {
        const data = await progressService.getWeightStats();
        if (isMounted) {
          setWeightStats(data);
        }
      } catch {
        if (isMounted) {
          setWeightStats(null);
        }
      }
    }

    runWeightStatsLoad();
    return () => {
      isMounted = false;
    };
  }, []);

  function handlePrevCalendar() {
    if (!canGoPrev) return;
    if (!calendarExpanded) {
      setViewAnchorDate((prev) => addDays(prev, -7));
    } else {
      setViewAnchorDate(
        (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
      );
    }
  }

  function handleNextCalendar() {
    if (!canGoNext) return;
    if (!calendarExpanded) {
      setViewAnchorDate((prev) => addDays(prev, 7));
    } else {
      setViewAnchorDate(
        (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
      );
    }
  }

  function handleJumpToday() {
    const todayObj = parseYMD(todayStr);
    setViewAnchorDate(todayObj);
    setSelectedDate(todayStr);
  }

  function handleSelectDay(dateObj) {
    const str = toYMD(dateObj);
    if (dateObj < minMonthDate) return;
    setSelectedDate(str);
    setViewAnchorDate(dateObj);
    setDayModalOpen(true);
  }

  function handleSwitchSession(sessionIndex) {
    if (!dayData || (!dayData.is_rest_day && dayData.session_index === sessionIndex)) return;
    loadDayDetail(selectedDate, sessionIndex);
  }

  function handleAddSet(exerciseId) {
    setDraftExercises((prev) =>
      prev.map((ex) => {
        if (ex.exercise_id !== exerciseId) return ex;
        const lastSet = ex.draftSets[ex.draftSets.length - 1];
        const nextSet = {
          weight_kg: "",
          reps: "",
          placeholder_weight:
            lastSet?.weight_kg !== "" && lastSet?.weight_kg != null
              ? String(lastSet.weight_kg)
              : lastSet?.placeholder_weight || "0",
          placeholder_reps:
            lastSet?.reps !== "" && lastSet?.reps != null
              ? String(lastSet.reps)
              : lastSet?.placeholder_reps || String(ex.planned_reps || 10),
        };
        return {
          ...ex,
          draftSets: [...ex.draftSets, nextSet],
        };
      })
    );
  }

  function handleRemoveSet(exerciseId, setIdx) {
    setDraftExercises((prev) =>
      prev.map((ex) => {
        if (ex.exercise_id !== exerciseId) return ex;
        return {
          ...ex,
          draftSets: ex.draftSets.filter((_, idx) => idx !== setIdx),
        };
      })
    );
  }

  function handleChangeSetField(exerciseId, setIdx, field, rawValue) {
    setDraftExercises((prev) =>
      prev.map((ex) => {
        if (ex.exercise_id !== exerciseId) return ex;
        return {
          ...ex,
          draftSets: ex.draftSets.map((s, idx) =>
            idx === setIdx ? { ...s, [field]: rawValue } : s
          ),
        };
      })
    );
  }

  // Tính % hoàn thành trực tiếp theo số bài đã có ít nhất 1 set hợp lệ (reps > 0)
  const liveProgress = useMemo(() => {
    const total = draftExercises.length;
    if (total === 0) return { completed: 0, total: 0, pct: 0, totalVolume: 0 };
    let completed = 0;
    let totalVolume = 0;

    for (const ex of draftExercises) {
      const validSets = ex.draftSets.filter((s) => Number(s.reps) > 0);
      if (validSets.length > 0) {
        completed += 1;
      }
      for (const s of validSets) {
        const w = Math.max(0, Number(s.weight_kg) || 0);
        const r = Math.max(0, Number(s.reps) || 0);
        totalVolume += w * r;
      }
    }

    return {
      completed,
      total,
      pct: Math.round((completed / total) * 100),
      totalVolume: Math.round(totalVolume * 10) / 10,
    };
  }, [draftExercises]);

  async function handleSaveDay() {
    if (!dayData?.has_workout_plan || saving || selectedDate > todayStr) return;

    const trimmedWeight = String(bodyWeightInput ?? "").trim();
    let parsedBodyWeight = null;
    if (trimmedWeight !== "") {
      const numWeight = Number(trimmedWeight);
      if (Number.isNaN(numWeight) || numWeight <= 0 || numWeight > 500) {
        setError("Cân nặng buổi tập phải lớn hơn 0 và nhỏ hơn hoặc bằng 500 kg.");
        return;
      }
      parsedBodyWeight = Math.round(numWeight * 10) / 10;
    }

    setSaving(true);
    setError("");
    setToastMsg("");
    try {
      const payload = {
        session_index: dayData.session_index,
        body_weight_kg: parsedBodyWeight,
        exercises: draftExercises.map((ex) => ({
          exercise_id: ex.exercise_id,
          sets: ex.draftSets
            .filter((s) => Number(s.reps) > 0)
            .map((s) => ({
              weight_kg: Math.max(0, Number(s.weight_kg) || 0),
              reps: Math.max(0, Math.round(Number(s.reps) || 0)),
            })),
        })),
      };
      const updated = await progressService.saveDayProgress(
        selectedDate,
        payload
      );
      setDayData(updated);
      setBodyWeightInput(
        updated?.body_weight_kg !== null && updated?.body_weight_kg !== undefined
          ? String(updated.body_weight_kg)
          : ""
      );
      setDraftExercises(buildDraftExercisesFromDay(updated?.exercises));
      const shouldRefreshProfile =
        parsedBodyWeight !== null ||
        (dayData?.body_weight_kg !== null && dayData?.body_weight_kg !== undefined);
      await Promise.all([
        fetchCalendarRange(calendarRangeStart, calendarRangeEnd),
        fetchLoggedExercises(),
        fetchWeeklySummary(anchorDateStr),
        fetchWeightStats(),
        shouldRefreshProfile ? refreshProfile() : Promise.resolve(),
      ]);
      setModalRefreshKey((k) => k + 1);
      if (updated?.is_saved && updated?.session_summary) {
        setSummaryModalOpen(true);
      }
      setToastMsg(
        updated?.is_saved
          ? `Đã lưu buổi tập ngày ${formatViDateShort(selectedDate)} (${updated.completion_pct}% hoàn thành)!`
          : `Đã xóa nhật ký trống ngày ${formatViDateShort(selectedDate)}.`
      );
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Không thể lưu nhật ký buổi tập. Vui lòng thử lại.")
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenExerciseById(exerciseId, initialTab = "overview") {
    setModalInitialTab(initialTab);
    setModalOpen(true);
    setModalExercise(null);
    setModalLoading(true);
    setModalError("");
    try {
      const detail = await exerciseService.getExerciseById(exerciseId);
      setModalExercise(detail);
    } catch (err) {
      setModalError(
        getApiErrorMessage(err, "Không thể tải thông tin chi tiết bài tập.")
      );
    } finally {
      setModalLoading(false);
    }
  }

  const headerMonthLabel = `Tháng ${viewAnchorDate.getMonth() + 1}, ${viewAnchorDate.getFullYear()}`;

  return (
    <div className="dash-stack">
      {toastMsg && (
        <ToastNotice message={toastMsg} onClose={() => setToastMsg("")} />
      )}

      {/* KHỐI DUY NHẤT: LỊCH TẬP + MỤC EXERCISES */}
      <section className="card progress-unified-card">
        <div className="progress-unified-section">
          <div className="progress-cal-topbar">
            <div className="progress-cal-title-group">
              <div>
                <h1 className="progress-cal-month">{headerMonthLabel}</h1>
                <p className="progress-cal-sub">
                  Chọn ngày trên lịch để ghi nhận hiệp tập, mức tạ và số reps
                </p>
              </div>
            </div>

            <div className="progress-cal-actions">
              <button
                type="button"
                className="progress-cal-nav-btn"
                onClick={handlePrevCalendar}
                disabled={!canGoPrev}
                aria-label={calendarExpanded ? "Tháng trước" : "Tuần trước"}
                title={
                  canGoPrev
                    ? calendarExpanded
                      ? "Tháng trước"
                      : "Tuần trước"
                    : "Đã tới tháng tạo tài khoản"
                }
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="progress-cal-today-btn"
                onClick={handleJumpToday}
              >
                Hôm nay
              </button>
              <button
                type="button"
                className="progress-cal-nav-btn"
                onClick={handleNextCalendar}
                disabled={!canGoNext}
                aria-label={calendarExpanded ? "Tháng sau" : "Tuần sau"}
                title={
                  canGoNext
                    ? calendarExpanded
                      ? "Tháng sau"
                      : "Tuần sau"
                    : "Không thể chọn ngày trong tương lai"
                }
              >
                <ChevronRight size={16} />
              </button>

              <button
                type="button"
                className="progress-cal-expand-btn"
                onClick={() => setCalendarExpanded((prev) => !prev)}
                aria-expanded={calendarExpanded}
              >
                {calendarExpanded ? (
                  <>
                    <ChevronUp size={15} />
                    <span>Thu gọn tuần</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={15} />
                    <span>Mở rộng lịch</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Lịch dạng iPhone (7 cột T2 -> CN) */}
          <div className="progress-cal-weekdays">
            {WEEKDAY_SHORT.map((lbl) => (
              <div key={lbl} className="progress-cal-weekday">
                {lbl}
              </div>
            ))}
          </div>

          <div
            className={
              calendarExpanded
                ? "progress-cal-grid expanded"
                : "progress-cal-grid week"
            }
          >
            {visibleCalendarDates.map((dObj) => {
              const dStr = toYMD(dObj);
              const isBeforeAccount = dObj < minMonthDate;
              const isFuture = dStr > todayStr;
              const isDisabledDay = isBeforeAccount;
              const isOutsideMonth =
                calendarExpanded &&
                dObj.getMonth() !== viewAnchorDate.getMonth();
              const isSelected = dStr === selectedDate;
              const isToday = dStr === todayStr;
              const dayLog = calendarDaysMap[dStr];
              const plannedDay = calendarPlannedMap[dStr];
              const pct = dayLog ? Math.round(dayLog.completion_pct || 0) : null;

              return (
                <button
                  key={dStr}
                  type="button"
                  disabled={isDisabledDay}
                  onClick={() => handleSelectDay(dObj)}
                  className={[
                    "progress-cal-cell",
                    isSelected ? "selected" : "",
                    isToday ? "today" : "",
                    isDisabledDay ? "disabled" : "",
                    isFuture ? "future" : "",
                    isOutsideMonth ? "muted" : "",
                    dayLog ? "logged" : "",
                    pct === 100 ? "full" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className="progress-cal-day-top">
                    <span className="progress-cal-day-num">{dObj.getDate()}</span>
                    {isToday && (
                      <span className="progress-cal-today-tag">Hôm nay</span>
                    )}
                  </div>
                  {dayLog ? (
                    <div className="progress-cal-logged-info">
                      <span className="progress-cal-day-pill">
                        Buổi {dayLog.session_number} · {pct}%
                      </span>
                      {dayLog.session_name && (
                        <span className="progress-cal-session-name">
                          {dayLog.session_name}
                        </span>
                      )}
                    </div>
                  ) : !isDisabledDay ? (
                    plannedDay?.is_rest_day ? (
                      <span className="progress-cal-day-hint">Nghỉ</span>
                    ) : plannedDay?.session_name ? (
                      <div className="progress-cal-logged-info">
                        <span className="progress-cal-session-name">
                          {plannedDay.session_name}
                        </span>
                        <span className="progress-cal-day-hint">
                          {isFuture ? "Xem trước" : "Chưa tập"}
                        </span>
                      </div>
                    ) : (
                      <span className="progress-cal-day-hint">
                        {isFuture ? "Xem trước" : "Chưa tập"}
                      </span>
                    )
                  ) : (
                    <span className="progress-cal-day-dot" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* KHÉP KÍN VÒNG LẶP: TỔNG QUAN TUẦN & SỐ HIỆP NHÓM CƠ */}
        {weeklySummary?.has_workout_plan && (
          <div className="progress-unified-section progress-unified-divider progress-weekly-overview">
            <div className="progress-weekly-header">
              <div>
                <h2 className="card-title" style={{ margin: 0 }}>
                  Tuần này ({formatViDateShort(weeklySummary.week_start).slice(0, 5)} –{" "}
                  {formatViDateShort(weeklySummary.week_end).slice(0, 5)})
                </h2>
                <p className="page-description" style={{ margin: "2px 0 0" }}>
                  Mục tiêu mỗi nhóm cơ từ 10–20 sets/tuần để phát triển đều
                </p>
              </div>
              <div className="progress-weekly-summary-text">
                <strong>
                  {weeklySummary.completed_sessions}/{weeklySummary.planned_sessions} buổi
                </strong>
                <span className="progress-weekly-dot">·</span>
                <span>
                  {weeklySummary.completed_total_sets}/{weeklySummary.planned_total_sets} sets
                </span>
              </div>
            </div>

            <div className="progress-weekly-bar-track" aria-hidden="true">
              <div
                className="progress-weekly-bar-fill"
                style={{
                  width: `${Math.min(100, Math.round(weeklySummary.adherence_pct || 0))}%`,
                }}
              />
            </div>

            {Array.isArray(weeklySummary.muscle_volumes) &&
              weeklySummary.muscle_volumes.length > 0 && (
                <div className="progress-muscle-tiles">
                  {weeklySummary.muscle_volumes.map((item) => {
                    const barPct = Math.min(
                      100,
                      Math.round((Number(item.sets || 0) / 20) * 100)
                    );
                    return (
                      <div
                        key={item.target_muscle}
                        className={`progress-muscle-tile status-${item.status}`}
                      >
                        <div className="progress-muscle-tile-top">
                          <span className="progress-muscle-tile-name">
                            {MUSCLE_LABELS[item.target_muscle] ||
                              item.target_muscle}
                          </span>
                          <span className="progress-muscle-tile-val">
                            <strong>{item.sets}</strong>/20
                          </span>
                        </div>
                        <div className="progress-muscle-mini-track" aria-hidden="true">
                          <div
                            className="progress-muscle-mini-fill"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
          </div>
        )}

        {/* THỐNG KÊ CÂN NẶNG (WEIGHT TRACKING) */}
        <div className="progress-unified-section progress-unified-divider progress-weight-overview">
          <div className="progress-weekly-header">
            <div>
              <h2 className="card-title progress-weight-heading" style={{ margin: 0 }}>
                <Scale size={17} aria-hidden="true" />
                <span>Theo dõi cân nặng</span>
              </h2>
              <p className="page-description" style={{ margin: "2px 0 0" }}>
                Cân nặng cơ thể ghi nhận trong từng buổi tập
              </p>
            </div>
            {weightStats?.has_data && (
              <span className="progress-weight-count">
                {weightStats.total_entries} lần ghi nhận
              </span>
            )}
          </div>

          {weightStats?.has_data ? (
            <>
              <div className="progress-weight-stats-row">
                <div className="progress-weight-stat-card">
                  <span className="progress-weight-stat-label">Gần nhất</span>
                  <strong className="progress-weight-stat-value">
                    {weightStats.latest_weight_kg} kg
                  </strong>
                  <span className="progress-weight-stat-sub">
                    Ngày {weightStats.latest_date}
                  </span>
                </div>

                <div className="progress-weight-stat-card">
                  <span className="progress-weight-stat-label">Thay đổi</span>
                  <strong className="progress-weight-stat-value">
                    {weightStats.total_entries >= 2
                      ? `${weightStats.total_change_kg > 0 ? "+" : ""}${weightStats.total_change_kg} kg`
                      : "Mốc đầu"}
                  </strong>
                  <span className="progress-weight-stat-sub">
                    {weightStats.total_entries >= 2
                      ? `Từ ${weightStats.starting_weight_kg} kg`
                      : "Chưa đủ dữ liệu so sánh"}
                  </span>
                </div>

                <div className="progress-weight-stat-card">
                  <span className="progress-weight-stat-label">Biên độ</span>
                  <strong className="progress-weight-stat-value">
                    {weightStats.min_weight_kg} – {weightStats.max_weight_kg} kg
                  </strong>
                  <span className="progress-weight-stat-sub">
                    Thấp nhất – Cao nhất
                  </span>
                </div>
              </div>

              {fatLossWeightWarning && (
                <div className="progress-weight-warning" role="alert">
                  <AlertTriangle
                    size={18}
                    className="progress-weight-warning-icon"
                    aria-hidden="true"
                  />
                  <div className="progress-weight-warning-body">
                    <strong className="progress-weight-warning-title">
                      {fatLossWeightWarning.title}
                    </strong>
                    <p className="progress-weight-warning-msg">
                      {fatLossWeightWarning.message}
                    </p>
                  </div>
                </div>
              )}

              <div className="progress-weight-chart-wrap">
                <ResponsiveContainer width="100%" height={190}>
                  <AreaChart
                    data={weightStats.chart}
                    margin={{ top: 10, right: 12, left: 0, bottom: 2 }}
                  >
                    <defs>
                      <linearGradient id="weightAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11.5, fill: "#64748b" }}
                      axisLine={{ stroke: "#cbd5e1" }}
                    />
                    <YAxis
                      domain={["dataMin - 1", "dataMax + 1"]}
                      tick={{ fontSize: 11.5, fill: "#64748b" }}
                      axisLine={{ stroke: "#cbd5e1" }}
                      width={56}
                      tickFormatter={(v) => `${Number(Number(v).toFixed(1))} kg`}
                    />
                    <Tooltip
                      formatter={(val) => [`${val} kg`, "Cân nặng"]}
                      labelFormatter={(_lbl, payload) => {
                        const p = payload?.[0]?.payload;
                        if (!p) return "";
                        return p.session_name
                          ? `${p.date_display} · ${p.session_name}`
                          : p.date_display;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="body_weight_kg"
                      stroke="#059669"
                      strokeWidth={2.4}
                      fill="url(#weightAreaFill)"
                      dot={{ r: 3.5, fill: "#059669", strokeWidth: 1.5, stroke: "#ffffff" }}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <p className="progress-weight-empty">
              Chưa có dữ liệu cân nặng — hãy nhập cân nặng khi ghi nhận buổi tập trên lịch để theo dõi xu hướng.
            </p>
          )}
        </div>

        <Link
          to="/progress/exercises"
          className="progress-exercise-nav-card progress-unified-divider"
        >
          <div className="progress-exercise-trigger-left">
            <div style={{ textAlign: "left" }}>
              <h2 className="card-title" style={{ margin: 0 }}>
                Các buổi tập đã ghi nhận
              </h2>
              <p className="page-description" style={{ margin: "2px 0 0" }}>
                Xem lại lịch sử các buổi tập đã lưu theo từng ngày, biểu đồ mức
                tạ và volume chi tiết
              </p>
            </div>
          </div>

          <div className="progress-exercise-trigger-right">
            <span className="badge badge-success">
              {loggedSessionsCount} buổi tập đã ghi nhận
            </span>
            <ChevronRight size={18} />
          </div>
        </Link>
      </section>

      {/* Modal trang nhỏ ghi nhận buổi tập khi bấm vào 1 ngày trên lịch */}
      {dayModalOpen && (
        <div
          className="progress-day-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="progress-day-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDayModalOpen(false);
          }}
        >
          <div className="card progress-day-modal-card">
            <div className="progress-day-modal-topbar">
              <div>
                <div className="progress-session-date-badge">
                  {formatViDateFull(selectedDate)}
                </div>
                <h2
                  id="progress-day-modal-title"
                  className="progress-session-title"
                >
                  {dayData?.has_workout_plan
                    ? dayData?.is_rest_day
                      ? "Ngày nghỉ phục hồi"
                      : `Buổi ${dayData.session_number} — ${dayData.session_name}`
                    : "Ghi nhận buổi tập"}
                </h2>
              </div>

              <button
                type="button"
                className="ex-modal-close-btn"
                onClick={() => setDayModalOpen(false)}
                aria-label="Đóng cửa sổ ghi nhận buổi tập"
                title="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            {error && (
              <div className="alert alert-error" style={{ marginBottom: 14 }}>
                {error}
              </div>
            )}

            {dayLoading ? (
              <p className="page-description" style={{ margin: 0 }}>
                Đang tải lịch tập cho ngày {formatViDateShort(selectedDate)}...
              </p>
            ) : !dayData?.has_workout_plan ? (
              <div className="workout-empty">
                <h3 className="workout-empty-title">
                  Bạn chưa có lịch tập luyện
                </h3>
                <p className="workout-empty-desc">
                  Hãy tạo lịch tập cá nhân hóa trước để hệ thống tự động chia
                  các buổi tập vào lịch theo dõi.
                </p>
                <Link
                  to="/workout"
                  className="btn btn-primary"
                  onClick={() => setDayModalOpen(false)}
                >
                  Đi tới Lịch tập luyện
                </Link>
              </div>
            ) : dayData?.is_rest_day ? (
              <div className="workout-empty" style={{ padding: "1.5rem 1rem" }}>
                <h3 className="workout-empty-title">
                  Ngày nghỉ phục hồi
                </h3>
                <p className="workout-empty-desc" style={{ maxWidth: 460 }}>
                  {dayData.rest_day_note ||
                    "Hôm nay là ngày nghỉ phục hồi theo lịch tập của bạn. Bạn nên nghỉ ngơi, ngủ đủ giấc và giãn cơ nhẹ để cơ bắp phục hồi tối ưu cho buổi tập tiếp theo!"}
                </p>
                {(dayData.available_sessions || []).length > 0 && (
                  <div style={{ marginTop: "0.75rem" }}>
                    <p
                      className="page-description"
                      style={{ marginBottom: "0.5rem", fontSize: "0.85rem" }}
                    >
                      Hoặc chọn buổi bên dưới nếu bạn muốn tập bù hôm nay:
                    </p>
                    <div
                      className="progress-session-switcher"
                      style={{ justifyContent: "center", flexWrap: "wrap" }}
                    >
                      {(dayData.available_sessions || []).map((s) => (
                        <button
                          key={s.session_index}
                          type="button"
                          className="progress-session-pill"
                          onClick={() => handleSwitchSession(s.session_index)}
                          title={s.session_name}
                        >
                          Buổi {s.session_number} · {s.session_name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="progress-day-modal-controls">
                  <div className="tag-list">
                    {(dayData.target_muscles || []).map((m) => (
                      <span key={m} className="badge">
                        {MUSCLE_LABELS[m] || m}
                      </span>
                    ))}
                  </div>

                  <div className="progress-session-actions">
                    <div className="progress-session-switcher">
                      {(dayData.available_sessions || []).map((s) => (
                        <button
                          key={s.session_index}
                          type="button"
                          className={
                            s.session_index === dayData.session_index
                              ? "progress-session-pill active"
                              : "progress-session-pill"
                          }
                          onClick={() => handleSwitchSession(s.session_index)}
                          title={s.session_name}
                        >
                          Buổi {s.session_number}
                        </button>
                      ))}
                    </div>

                    {dayData?.is_saved && dayData?.session_summary && (
                      <button
                        type="button"
                        className="btn btn-secondary progress-summary-open-btn"
                        onClick={() => setSummaryModalOpen(true)}
                      >
                        <BarChart3 size={15} />
                        <span>Xem thống kê</span>
                      </button>
                    )}

                    {!isFutureSelected && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleSaveDay}
                        disabled={saving}
                      >
                        <Save size={16} />
                        <span>
                          {saving ? "Đang hoàn thành..." : "Hoàn thành buổi tập"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {isFutureSelected && (
                  <div className="ex-modal-trend-banner tone-info" style={{ marginBottom: 14 }}>
                    Đang xem trước lịch tập ngày {formatViDateShort(selectedDate)} — Bạn có thể chuyển tab Buổi 1, 2, 3... để xem các buổi tiếp theo và ghi nhận kết quả khi tới ngày tập.
                  </div>
                )}

                {/* Nhập cân nặng buổi tập (Weight Tracking) */}
                <div className="progress-body-weight-box">
                  <div className="progress-body-weight-info">
                    <div className="progress-body-weight-icon" aria-hidden="true">
                      <Scale size={17} />
                    </div>
                    <div>
                      <label
                        htmlFor="session-body-weight-input"
                        className="progress-body-weight-label"
                      >
                        Cân nặng hiện tại
                      </label>
                      <p className="progress-body-weight-hint">
                        {dayData.previous_body_weight_kg != null
                          ? `Gần nhất: ${dayData.previous_body_weight_kg} kg (tùy chọn)`
                          : "Tùy chọn — ghi nhận để theo dõi xu hướng cân nặng"}
                      </p>
                    </div>
                  </div>

                  <div className="progress-body-weight-input-wrap">
                    <input
                      id="session-body-weight-input"
                      type="number"
                      min="1"
                      max="500"
                      step="0.1"
                      inputMode="decimal"
                      className="progress-set-input progress-body-weight-input"
                      disabled={isFutureSelected}
                      placeholder={
                        dayData.previous_body_weight_kg != null
                          ? String(dayData.previous_body_weight_kg)
                          : "Ví dụ: 65.5"
                      }
                      value={bodyWeightInput}
                      onChange={(e) => setBodyWeightInput(e.target.value)}
                    />
                    <span className="progress-body-weight-unit">kg</span>
                  </div>
                </div>

                {/* Thanh tiến độ % hoàn thành của buổi tập */}
                <div className="progress-completion-box">
                  <div className="progress-completion-top">
                    <span className="progress-completion-label">
                      Mức độ hoàn thành buổi tập (
                      <strong>
                        {liveProgress.completed}/{liveProgress.total}
                      </strong>{" "}
                      bài đã tập)
                    </span>
                    <div className="progress-completion-right">
                      <span className="progress-pct-text">
                        {liveProgress.pct}%
                      </span>
                    </div>
                  </div>
                  <div className="progress-bar-track">
                    <div
                      className="progress-bar-fill"
                      style={{ width: `${liveProgress.pct}%` }}
                    />
                  </div>
                </div>

                {/* Danh sách bài tập trong buổi + Bảng Set kiểu Hevy */}
                <div className="progress-ex-list">
                  {draftExercises.map((ex, idx) => {
                    const isPlank =
                      Number(ex.exercise_id) === 58 ||
                      /\bplank\b/i.test(
                        String(ex.name_en || ex.name_vi || ex.name || "")
                      );
                    const validSets = ex.draftSets.filter(
                      (s) => Number(s.reps) > 0
                    );
                    const exCompleted = validSets.length > 0;
                    const repNotice = evaluateExerciseRepNotice(validSets, {
                      ...ex,
                      total_rows: ex.draftSets.length,
                    });
                    const hasLoggedToday = (ex.logged_sets || []).length > 0;
                    const hasPrevCarryover =
                      !hasLoggedToday && Boolean(ex.previous_logged_date);

                    return (
                      <article
                        key={ex.exercise_id}
                        className={
                          exCompleted
                            ? "progress-ex-card completed"
                            : "progress-ex-card"
                        }
                      >
                        <div className="progress-ex-head">
                          <div className="progress-ex-title-wrap">
                            <span className="progress-ex-index">{idx + 1}</span>
                            <div>
                              <div className="progress-ex-name-row">
                                <button
                                  type="button"
                                  className="workout-ex-link progress-ex-name-btn"
                                  onClick={() =>
                                    handleOpenExerciseById(ex.exercise_id, "overview")
                                  }
                                >
                                  {ex.name_en}
                                </button>
                                <button
                                  type="button"
                                  className="exercise-video-btn"
                                  onClick={() =>
                                    handleOpenExerciseById(
                                      ex.exercise_id,
                                      "instructions"
                                    )
                                  }
                                  aria-label={`Xem video hướng dẫn ${ex.name_en}`}
                                >
                                  <PlayCircle size={13} aria-hidden="true" />
                                  <span>Xem video</span>
                                </button>
                              </div>
                              <div className="progress-ex-meta-row">
                                <span>{ex.name_vi}</span>
                                <span>·</span>
                                <span>
                                  {MUSCLE_LABELS[ex.target_muscle] ||
                                    ex.target_muscle}
                                </span>
                                <span>·</span>
                                <span>
                                  {INTENSITY_LABELS[ex.intensity_level] ||
                                    ex.intensity_level}
                                </span>
                                <span>·</span>
                                <span>
                                  Gợi ý: {ex.planned_sets} ×{" "}
                                  {isPlank ? "1 phút" : ex.planned_reps}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="progress-ex-status-group">
                            {exCompleted ? (
                              <span className="progress-status-pill done">
                                <CheckCircle2 size={14} />
                                <span>Đã tập ({validSets.length} sets)</span>
                              </span>
                            ) : (
                              <span className="progress-status-pill pending">
                                Chưa ghi nhận
                              </span>
                            )}
                          </div>
                        </div>

                        {!hasLoggedToday && !isFutureSelected && ex.draftSets.length > 0 && (
                          <div className="progress-prefill-hint">
                            {hasPrevCarryover
                              ? `Số mờ là kết quả gần nhất ngày ${formatViDateShort(ex.previous_logged_date)} của cùng buổi tập này — nhập số liệu mới bên dưới.`
                              : isPlank
                                ? "Số phút mờ theo lịch tập đã tạo (1 phút) — nhập số liệu thực tế của bạn bên dưới."
                                : `Số reps mờ theo lịch tập đã tạo (${ex.planned_reps} reps) — nhập số liệu thực tế của bạn bên dưới.`}
                          </div>
                        )}

                        {ex.draftSets.length > 0 && (
                          <div className="progress-sets-table-wrap">
                            <table className="progress-sets-table">
                              <thead>
                                <tr>
                                  <th style={{ width: 52 }}>Set</th>
                                  <th>Tạ (kg)</th>
                                  <th>{isPlank ? "Phút" : "Reps"}</th>
                                  {!isFutureSelected && (
                                    <th style={{ width: 42 }} aria-label="Xóa"></th>
                                  )}
                                </tr>
                              </thead>
                              <tbody>
                                {ex.draftSets.map((s, setIdx) => {
                                  const isSetDone =
                                    s.reps !== "" && Number(s.reps) > 0;
                                  return (
                                    <tr
                                      key={setIdx}
                                      className={
                                        isSetDone
                                          ? "progress-set-row done"
                                          : "progress-set-row"
                                      }
                                    >
                                      <td className="progress-set-num">
                                        {setIdx + 1}
                                      </td>
                                      <td>
                                        <input
                                          type="number"
                                          min="0"
                                          step="0.5"
                                          inputMode="decimal"
                                          className="progress-set-input"
                                          disabled={isFutureSelected}
                                          aria-label={`Mức tạ hiệp ${setIdx + 1}`}
                                          placeholder={
                                            s.placeholder_weight ?? "0"
                                          }
                                          value={s.weight_kg}
                                          onChange={(e) =>
                                            handleChangeSetField(
                                              ex.exercise_id,
                                              setIdx,
                                              "weight_kg",
                                              e.target.value
                                            )
                                          }
                                        />
                                      </td>
                                      <td>
                                        <input
                                          type="number"
                                          min="0"
                                          step="1"
                                          inputMode="numeric"
                                          className="progress-set-input"
                                          disabled={isFutureSelected}
                                          aria-label={
                                            isPlank
                                              ? `Số phút hiệp ${setIdx + 1}`
                                              : `Số reps hiệp ${setIdx + 1}`
                                          }
                                          placeholder={
                                            isPlank
                                              ? "1"
                                              : s.placeholder_reps ??
                                              String(ex.planned_reps || 10)
                                          }
                                          value={s.reps}
                                          onChange={(e) =>
                                            handleChangeSetField(
                                              ex.exercise_id,
                                              setIdx,
                                              "reps",
                                              e.target.value
                                            )
                                          }
                                        />
                                      </td>
                                      {!isFutureSelected && (
                                        <td>
                                          <button
                                            type="button"
                                            className="progress-set-del-btn"
                                            onClick={() =>
                                              handleRemoveSet(
                                                ex.exercise_id,
                                                setIdx
                                              )
                                            }
                                            aria-label={`Xóa hiệp ${setIdx + 1}`}
                                            title="Xóa set"
                                          >
                                            <Trash2 size={15} />
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {repNotice && (
                          <div
                            className={`progress-rep-notice ${repNotice.tone}`}
                            role="status"
                          >
                            <div
                              className="progress-rep-notice-icon"
                              aria-hidden="true"
                            >
                              {repNotice.tone === "success" ? (
                                <TrendingUp size={16} />
                              ) : repNotice.tone === "warning" ? (
                                <AlertCircle size={16} />
                              ) : (
                                <Sparkles size={16} />
                              )}
                            </div>
                            <div className="progress-rep-notice-body">
                              <strong className="progress-rep-notice-title">
                                {repNotice.title}
                              </strong>
                              <p className="progress-rep-notice-msg">
                                {repNotice.message}
                              </p>
                            </div>
                          </div>
                        )}

                        {!isFutureSelected && (
                          <div className="progress-ex-footer">
                            <button
                              type="button"
                              className="progress-add-set-btn"
                              onClick={() => handleAddSet(ex.exercise_id)}
                            >
                              <Plus size={15} />
                              <span>Thêm set</span>
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal 3 phần (ẩn Chống chỉ định y khoa vì các bài trong lịch đã được lọc an toàn) */}
      <ExerciseDetailModal
        isOpen={modalOpen}
        exercise={modalExercise}
        loading={modalLoading}
        error={modalError}
        refreshKey={modalRefreshKey}
        initialTab={modalInitialTab}
        hideMedicalTab
        onClose={() => setModalOpen(false)}
      />

      {/* Modal thống kê tổng kết sau buổi tập */}
      <SessionSummaryModal
        isOpen={summaryModalOpen}
        summary={dayData?.session_summary || null}
        sessionTitle={
          dayData?.has_workout_plan
            ? `Buổi ${dayData.session_number} — ${dayData.session_name}`
            : ""
        }
        dateDisplay={formatViDateFull(selectedDate)}
        onClose={() => setSummaryModalOpen(false)}
      />
    </div>
  );
}

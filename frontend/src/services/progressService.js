import api from "./api";
import { fetchWithCache, getCached, invalidateCache } from "./apiCache";

const calendarKey = (startDate, endDate) =>
  `progress:calendar:${startDate}:${endDate}`;
const dayKey = (loggedDate, sessionIndex = null) =>
  `progress:day:${loggedDate}:${sessionIndex ?? "default"}`;
const LOGGED_EXERCISES_KEY = "progress:exercises";
const exerciseProgressKey = (exerciseId) => `progress:exercise:${exerciseId}`;
const weeklySummaryKey = (anchorDate = null) =>
  `progress:weekly:${anchorDate || "current"}`;
const WEIGHT_STATS_KEY = "progress:weight-stats";

export const progressService = {
  peekCalendar(startDate, endDate) {
    return getCached(calendarKey(startDate, endDate));
  },

  async getCalendar(startDate, endDate, { force = false } = {}) {
    return fetchWithCache(
      calendarKey(startDate, endDate),
      async () => {
        const response = await api.get("/api/progress/calendar", {
          params: { start_date: startDate, end_date: endDate },
        });
        return response.data;
      },
      { force }
    );
  },

  peekDayProgress(loggedDate, sessionIndex = null) {
    return getCached(dayKey(loggedDate, sessionIndex));
  },

  async getDayProgress(loggedDate, sessionIndex = null, { force = false } = {}) {
    return fetchWithCache(
      dayKey(loggedDate, sessionIndex),
      async () => {
        const params = {};
        if (sessionIndex !== null && sessionIndex !== undefined) {
          params.session_index = sessionIndex;
        }
        const response = await api.get(`/api/progress/day/${loggedDate}`, {
          params,
        });
        return response.data;
      },
      { force }
    );
  },

  async saveDayProgress(loggedDate, payload) {
    const response = await api.put(`/api/progress/day/${loggedDate}`, payload);
    invalidateCache("progress:");
    // Cập nhật cân nặng sẽ tự tính lại BMR/TDEE và co giãn gam thực đơn (plan_adjuster)
    invalidateCache("nutrition:plan");
    invalidateCache("user:profile");
    return response.data;
  },

  peekLoggedExercises() {
    return getCached(LOGGED_EXERCISES_KEY);
  },

  async getLoggedExercises({ force = false } = {}) {
    return fetchWithCache(
      LOGGED_EXERCISES_KEY,
      async () => {
        const response = await api.get("/api/progress/exercises");
        return response.data;
      },
      { force }
    );
  },

  peekExerciseProgress(exerciseId) {
    return getCached(exerciseProgressKey(exerciseId));
  },

  async getExerciseProgress(exerciseId, { force = false } = {}) {
    return fetchWithCache(
      exerciseProgressKey(exerciseId),
      async () => {
        const response = await api.get(`/api/progress/exercises/${exerciseId}`);
        return response.data;
      },
      { force }
    );
  },

  peekWeeklySummary(anchorDate = null) {
    return getCached(weeklySummaryKey(anchorDate));
  },

  async getWeeklySummary(anchorDate = null, { force = false } = {}) {
    return fetchWithCache(
      weeklySummaryKey(anchorDate),
      async () => {
        const params = anchorDate ? { anchor_date: anchorDate } : {};
        const response = await api.get("/api/progress/weekly-summary", {
          params,
        });
        return response.data;
      },
      { force }
    );
  },

  peekWeightStats() {
    return getCached(WEIGHT_STATS_KEY);
  },

  async getWeightStats({ force = false } = {}) {
    return fetchWithCache(
      WEIGHT_STATS_KEY,
      async () => {
        const response = await api.get("/api/progress/weight-stats");
        return response.data;
      },
      { force }
    );
  },

  async deleteSessions(loggedDates) {
    const response = await api.delete("/api/progress/sessions", {
      data: { logged_dates: loggedDates },
    });
    invalidateCache("progress:");
    invalidateCache("nutrition:plan");
    invalidateCache("user:profile");
    return response.data;
  },
};

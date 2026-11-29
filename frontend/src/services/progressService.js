import api from "./api";

export const progressService = {
  async getCalendar(startDate, endDate) {
    const response = await api.get("/api/progress/calendar", {
      params: { start_date: startDate, end_date: endDate },
    });
    return response.data;
  },

  async getDayProgress(loggedDate, sessionIndex = null) {
    const params = {};
    if (sessionIndex !== null && sessionIndex !== undefined) {
      params.session_index = sessionIndex;
    }
    const response = await api.get(`/api/progress/day/${loggedDate}`, {
      params,
    });
    return response.data;
  },

  async saveDayProgress(loggedDate, payload) {
    const response = await api.put(`/api/progress/day/${loggedDate}`, payload);
    return response.data;
  },

  async getLoggedExercises() {
    const response = await api.get("/api/progress/exercises");
    return response.data;
  },

  async getExerciseProgress(exerciseId) {
    const response = await api.get(`/api/progress/exercises/${exerciseId}`);
    return response.data;
  },
};

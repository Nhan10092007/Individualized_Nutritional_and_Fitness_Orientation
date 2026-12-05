import api from "./api";
import { fetchWithCache, getCached } from "./apiCache";

function buildExerciseListKey(params = {}) {
  const normalized = {};
  if (params.q && String(params.q).trim()) {
    normalized.q = String(params.q).trim();
  }
  if (params.target_muscle) {
    normalized.target_muscle = String(params.target_muscle);
  }
  if (params.intensity_level) {
    normalized.intensity_level = String(params.intensity_level);
  }
  if (params.safe_only) {
    normalized.safe_only = true;
  }
  return `exercises:list:${JSON.stringify(normalized)}`;
}

function buildExerciseDetailKey(exerciseId) {
  return `exercises:detail:${String(exerciseId)}`;
}

export const exerciseService = {
  peekExercises(params = {}) {
    return getCached(buildExerciseListKey(params));
  },

  async getExercises(params = {}, { force = false } = {}) {
    const key = buildExerciseListKey(params);
    return fetchWithCache(
      key,
      async () => {
        const response = await api.get("/api/exercises", { params });
        return response.data;
      },
      { force }
    );
  },

  peekExerciseById(exerciseId) {
    return getCached(buildExerciseDetailKey(exerciseId));
  },

  async getExerciseById(exerciseId, { force = false } = {}) {
    const key = buildExerciseDetailKey(exerciseId);
    return fetchWithCache(
      key,
      async () => {
        const response = await api.get(`/api/exercises/${exerciseId}`);
        return response.data;
      },
      { force }
    );
  },
};

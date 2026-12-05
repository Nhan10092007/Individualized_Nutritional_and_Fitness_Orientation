import api from "./api";
import {
  fetchWithCache,
  getCached,
  invalidateCache,
  setCached,
} from "./apiCache";

const WORKOUT_PLAN_KEY = "workout:plan";

export const workoutService = {
  peekWorkoutPlan() {
    return getCached(WORKOUT_PLAN_KEY);
  },

  async getWorkoutPlan({ force = false } = {}) {
    return fetchWithCache(
      WORKOUT_PLAN_KEY,
      async () => {
        const response = await api.get("/api/workout/plan");
        return response.data;
      },
      { force }
    );
  },

  async generateWorkoutPlan() {
    const response = await api.post("/api/workout/generate");
    const data = response.data;
    if (data?.workout_plan) {
      setCached(WORKOUT_PLAN_KEY, {
        has_plan: true,
        workout_plan: data.workout_plan,
        created_at: data.created_at || new Date().toISOString(),
      });
    } else {
      invalidateCache(WORKOUT_PLAN_KEY);
    }
    invalidateCache("progress:");
    return data;
  },

  async swapExercise({ day, exercise_index, new_exercise_id }) {
    const response = await api.patch("/api/workout/plan/swap-exercise", {
      day,
      exercise_index,
      new_exercise_id,
    });
    const data = response.data;
    if (data?.workout_plan) {
      setCached(WORKOUT_PLAN_KEY, {
        has_plan: true,
        workout_plan: data.workout_plan,
        created_at: data.created_at || new Date().toISOString(),
      });
    } else {
      invalidateCache(WORKOUT_PLAN_KEY);
    }
    invalidateCache("progress:");
    return data;
  },
};

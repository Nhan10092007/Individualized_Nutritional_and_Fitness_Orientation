import api from "./api";
import {
  fetchWithCache,
  getCached,
  invalidateCache,
  setCached,
} from "./apiCache";

const MEAL_PLAN_KEY = "nutrition:plan";

export const nutritionService = {
  peekMealPlan() {
    return getCached(MEAL_PLAN_KEY);
  },

  async getMealPlan({ force = false } = {}) {
    return fetchWithCache(
      MEAL_PLAN_KEY,
      async () => {
        const response = await api.get("/api/nutrition/plan");
        return response.data;
      },
      { force }
    );
  },

  async generateMealPlan(days = 7) {
    const response = await api.post("/api/nutrition/generate", { days });
    const data = response.data;
    if (data?.weekly_plan?.length) {
      setCached(MEAL_PLAN_KEY, data);
    } else {
      invalidateCache(MEAL_PLAN_KEY);
    }
    return data;
  },

  async getSwapFoodOptions(
    { dayOfWeek, mealType, foodId, limit = 5 },
    { signal } = {}
  ) {
    const response = await api.get("/api/nutrition/plan/swap-options", {
      params: {
        day_of_week: dayOfWeek,
        meal_type: mealType,
        food_id: foodId,
        limit,
      },
      signal,
    });
    return response.data;
  },

  async swapMealFood({ day_of_week, meal_type, old_food_id, new_food_id }) {
    const response = await api.patch("/api/nutrition/plan/swap-food", {
      day_of_week,
      meal_type,
      old_food_id,
      new_food_id,
    });
    const data = response.data;
    if (data?.weekly_plan?.length) {
      setCached(MEAL_PLAN_KEY, data);
    } else {
      invalidateCache(MEAL_PLAN_KEY);
    }
    return data;
  },
};

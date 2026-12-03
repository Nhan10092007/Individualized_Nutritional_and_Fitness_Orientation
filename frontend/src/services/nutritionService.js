import api from "./api";

export const nutritionService = {
  async getMealPlan() {
    const response = await api.get("/api/nutrition/plan");
    return response.data;
  },

  async generateMealPlan(days = 7) {
    const response = await api.post("/api/nutrition/generate", { days });
    return response.data;
  },

  async getSwapFoodOptions({ dayOfWeek, mealType, foodId, limit = 5 }, { signal } = {}) {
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
    return response.data;
  },
};

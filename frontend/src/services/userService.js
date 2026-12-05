import api from "./api";
import { clearAllCache, fetchWithCache, getCached } from "./apiCache";

const PROFILE_KEY = "user:profile";

export const userService = {
  peekProfile() {
    return getCached(PROFILE_KEY);
  },

  async getProfile({ force = false } = {}) {
    return fetchWithCache(
      PROFILE_KEY,
      async () => {
        const response = await api.get("/api/users/profile");
        return response.data;
      },
      { force }
    );
  },

  async submitOnboarding(payload) {
    const response = await api.post("/api/users/onboarding", payload);
    // Đổi chỉ số sinh trắc / lịch / ngân sách / bệnh nền ảnh hưởng toàn bộ kế hoạch
    clearAllCache();
    return response.data;
  },
};

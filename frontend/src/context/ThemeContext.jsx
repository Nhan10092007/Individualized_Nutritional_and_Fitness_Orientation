import { useCallback, useEffect, useMemo, useState } from "react";
import AmbientMatrixBackground from "../components/common/AmbientMatrixBackground";
import { ThemeContext } from "./themeContextObject";

const STORAGE_KEY = "filan_theme_darkness";
const UI_MODE_STORAGE_KEY = "filan_ui_mode";

function getInitialUiMode() {
  try {
    const saved = localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (saved === "map3d" || saved === "classic") {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return "classic";
}

function applyBauhausStudioTokens() {
  const root = document.documentElement;
  root.dataset.theme = "light";
  root.style.setProperty("--bg", "#f6f4ee");
  root.style.setProperty("--bg-gradient", "linear-gradient(180deg, #f6f4ee 0%, #f1ede4 100%)");
  root.style.setProperty("--surface", "#ffffff");
  root.style.setProperty("--surface-glass", "#ffffff");
  root.style.setProperty("--surface-muted", "#efece4");
  root.style.setProperty("--surface-subtle", "#e5e0d5");
  root.style.setProperty("--text", "#111111");
  root.style.setProperty("--text-secondary", "#262626");
  root.style.setProperty("--text-muted", "#525252");
  root.style.setProperty("--border", "#111111");
  root.style.setProperty("--border-strong", "#111111");
  root.style.setProperty("--primary", "#1d4ed8");
  root.style.setProperty("--primary-hover", "#1e40af");
  root.style.setProperty("--primary-soft", "#dbeafe");
  root.style.setProperty("--primary-border", "#111111");
  root.style.setProperty("--warm-accent", "#f5c400");
  root.style.setProperty("--warm-accent-2", "#d92b2b");
  root.style.setProperty("--warm-soft", "#fef3c7");
  root.style.setProperty("--warm-border", "#111111");
  root.style.setProperty("--accent", "#1d4ed8");
  root.style.setProperty("--accent-soft", "#dbeafe");
  root.style.setProperty("--accent-border", "#111111");
  root.style.setProperty("--success", "#15803d");
  root.style.setProperty("--success-bg", "#dcfce7");
  root.style.setProperty("--success-border", "#111111");
  root.style.setProperty("--warning", "#b45309");
  root.style.setProperty("--warning-bg", "#fef3c7");
  root.style.setProperty("--warning-border", "#111111");
  root.style.setProperty("--danger", "#d92b2b");
  root.style.setProperty("--danger-bg", "#fee2e2");
  root.style.setProperty("--danger-border", "#111111");
  root.style.setProperty("--glass-nav-bg", "#ffffff");
  root.style.setProperty("--glass-nav-border", "#111111");
  root.style.setProperty("--glass-pill-bg", "#f5c400");
  root.style.setProperty("--glass-pill-border", "#111111");
  root.style.setProperty("--shadow-card", "4px 4px 0 #111111");
  root.style.setProperty("--shadow-card-hover", "6px 6px 0 #111111");
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function lerpRgb(c1, c2, t) {
  return `rgb(${lerp(c1[0], c2[0], t)}, ${lerp(c1[1], c2[1], t)}, ${lerp(c1[2], c2[2], t)})`;
}

function lerpRgba(c1, c2, t, alpha) {
  return `rgba(${lerp(c1[0], c2[0], t)}, ${lerp(c1[1], c2[1], t)}, ${lerp(c1[2], c2[2], t)}, ${alpha})`;
}

/**
 * Áp dụng mức độ tối (0% = Sáng trắng -> 50% = Tối dịu -> 100% = Đen sâu)
 * luôn bảo toàn độ tương phản WCAG AA/AAA (>= 12:1 cho chữ chính) ở mọi mức trượt.
 */
function applyThemeTokens(rawPct) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(rawPct) || 0)));
  const root = document.documentElement;
  const isDark = pct >= 45;

  root.dataset.theme = isDark ? "dark" : "light";
  root.style.setProperty("--theme-darkness", String(pct));

  if (!isDark) {
    // 0% -> 44%: Light Mode 60-30-10 (White / Emerald / Citrus & Lemon Gold)
    const u = pct / 44;
    const bgHex = lerpRgb([247, 251, 248], [224, 234, 224], u);
    const surface = lerpRgba([255, 255, 255], [240, 246, 240], u, 0.94);
    const surfaceSolid = lerpRgb([255, 255, 255], [240, 246, 240], u);
    const surfaceMuted = lerpRgb([243, 248, 244], [218, 230, 220], u);
    const surfaceSubtle = lerpRgb([232, 242, 234], [204, 220, 208], u);

    root.style.setProperty("--bg", bgHex);
    root.style.setProperty(
      "--bg-gradient",
      `radial-gradient(circle at 12% 10%, rgba(16, 185, 129, ${(0.21 + u * 0.05).toFixed(2)}) 0%, transparent 44%), ` +
        `radial-gradient(circle at 86% 16%, rgba(234, 179, 8, ${(0.14 + u * 0.04).toFixed(2)}) 0%, transparent 42%), ` +
        `radial-gradient(circle at 72% 84%, rgba(132, 204, 22, ${(0.11 + u * 0.03).toFixed(2)}) 0%, transparent 44%), ` +
        `radial-gradient(circle at 38% 92%, rgba(5, 150, 105, ${(0.13 + u * 0.05).toFixed(2)}) 0%, transparent 48%), ` +
        `linear-gradient(155deg, ${bgHex} 0%, ${lerpRgb([244, 249, 238], [214, 226, 212], u)} 100%)`
    );
    root.style.setProperty("--surface", surfaceSolid);
    root.style.setProperty("--surface-glass", surface);
    root.style.setProperty("--surface-muted", surfaceMuted);
    root.style.setProperty("--surface-subtle", surfaceSubtle);
    root.style.setProperty("--text", "#0c1912");
    root.style.setProperty("--text-secondary", "#2b4034");
    root.style.setProperty("--text-muted", "#4c6356");
    root.style.setProperty("--border", `rgba(15, 42, 29, ${(0.1 + u * 0.05).toFixed(2)})`);
    root.style.setProperty("--border-strong", `rgba(15, 42, 29, ${(0.18 + u * 0.06).toFixed(2)})`);
    root.style.setProperty("--primary", "#059669");
    root.style.setProperty("--primary-hover", "#047857");
    root.style.setProperty("--primary-soft", "rgba(16, 185, 129, 0.13)");
    root.style.setProperty("--primary-border", "rgba(5, 150, 105, 0.34)");
    root.style.setProperty("--warm-accent", "#ca8a04");
    root.style.setProperty("--warm-accent-2", "#84cc16");
    root.style.setProperty("--warm-soft", "rgba(234, 179, 8, 0.14)");
    root.style.setProperty("--warm-border", "rgba(202, 138, 4, 0.35)");
    root.style.setProperty("--accent", "#0284c7");
    root.style.setProperty("--accent-soft", "rgba(14, 165, 233, 0.12)");
    root.style.setProperty("--accent-border", "rgba(14, 165, 233, 0.32)");
    root.style.setProperty("--success", "#047857");
    root.style.setProperty("--success-bg", "rgba(16, 185, 129, 0.13)");
    root.style.setProperty("--success-border", "rgba(16, 185, 129, 0.35)");
    root.style.setProperty("--warning", "#b45309");
    root.style.setProperty("--warning-bg", "rgba(245, 158, 11, 0.14)");
    root.style.setProperty("--warning-border", "rgba(245, 158, 11, 0.35)");
    root.style.setProperty("--danger", "#b91c1c");
    root.style.setProperty("--danger-bg", "rgba(239, 68, 68, 0.12)");
    root.style.setProperty("--danger-border", "rgba(239, 68, 68, 0.32)");
    root.style.setProperty("--glass-nav-bg", "rgba(255, 255, 255, 0.72)");
    root.style.setProperty("--glass-nav-border", "rgba(255, 255, 255, 0.88)");
    root.style.setProperty("--glass-pill-bg", "rgba(16, 185, 129, 0.17)");
    root.style.setProperty("--glass-pill-border", "rgba(5, 150, 105, 0.32)");
    root.style.setProperty("--shadow-card", "0 10px 30px -10px rgba(10, 42, 28, 0.08)");
    root.style.setProperty("--shadow-card-hover", "0 16px 36px -10px rgba(5, 150, 105, 0.16)");
  } else {
    // 45% -> 100%: Dark Mode 60-30-10 (Obsidian Black / Emerald / Burnt Orange & Terracotta)
    const u = (pct - 45) / 55;
    const bgHex = lerpRgb([26, 36, 31], [7, 10, 9], u);
    const surface = lerpRgba([34, 46, 40], [14, 19, 17], u, 0.92);
    const surfaceSolid = lerpRgb([34, 46, 40], [14, 19, 17], u);
    const surfaceMuted = lerpRgb([43, 57, 50], [21, 29, 25], u);
    const surfaceSubtle = lerpRgb([52, 68, 60], [28, 38, 33], u);

    root.style.setProperty("--bg", bgHex);
    root.style.setProperty(
      "--bg-gradient",
      `radial-gradient(circle at 14% 12%, rgba(16, 185, 129, ${(0.22 - u * 0.05).toFixed(2)}) 0%, transparent 45%), ` +
        `radial-gradient(circle at 86% 18%, rgba(217, 119, 87, ${(0.17 - u * 0.04).toFixed(2)}) 0%, transparent 44%), ` +
        `radial-gradient(circle at 74% 84%, rgba(234, 88, 12, ${(0.11 - u * 0.03).toFixed(2)}) 0%, transparent 46%), ` +
        `radial-gradient(circle at 42% 92%, rgba(5, 150, 105, ${(0.14 - u * 0.04).toFixed(2)}) 0%, transparent 50%), ` +
        `linear-gradient(155deg, ${bgHex} 0%, ${lerpRgb([19, 27, 23], [5, 7, 6], u)} 100%)`
    );
    root.style.setProperty("--surface", surfaceSolid);
    root.style.setProperty("--surface-glass", surface);
    root.style.setProperty("--surface-muted", surfaceMuted);
    root.style.setProperty("--surface-subtle", surfaceSubtle);
    root.style.setProperty("--text", "#f8fafc");
    root.style.setProperty("--text-secondary", "#d1ddd6");
    root.style.setProperty("--text-muted", "#93a69c");
    root.style.setProperty("--border", "rgba(255, 255, 255, 0.11)");
    root.style.setProperty("--border-strong", "rgba(255, 255, 255, 0.2)");
    root.style.setProperty("--primary", "#10b981");
    root.style.setProperty("--primary-hover", "#34d399");
    root.style.setProperty("--primary-soft", "rgba(16, 185, 129, 0.18)");
    root.style.setProperty("--primary-border", "rgba(52, 211, 153, 0.38)");
    root.style.setProperty("--warm-accent", "#e0724a");
    root.style.setProperty("--warm-accent-2", "#ea580c");
    root.style.setProperty("--warm-soft", "rgba(224, 114, 74, 0.16)");
    root.style.setProperty("--warm-border", "rgba(234, 88, 12, 0.4)");
    root.style.setProperty("--accent", "#38bdf8");
    root.style.setProperty("--accent-soft", "rgba(56, 189, 248, 0.16)");
    root.style.setProperty("--accent-border", "rgba(56, 189, 248, 0.35)");
    root.style.setProperty("--success", "#34d399");
    root.style.setProperty("--success-bg", "rgba(16, 185, 129, 0.18)");
    root.style.setProperty("--success-border", "rgba(52, 211, 153, 0.38)");
    root.style.setProperty("--warning", "#fbbf24");
    root.style.setProperty("--warning-bg", "rgba(245, 158, 11, 0.18)");
    root.style.setProperty("--warning-border", "rgba(251, 191, 36, 0.38)");
    root.style.setProperty("--danger", "#f87171");
    root.style.setProperty("--danger-bg", "rgba(239, 68, 68, 0.18)");
    root.style.setProperty("--danger-border", "rgba(248, 113, 113, 0.38)");
    root.style.setProperty("--glass-nav-bg", "rgba(18, 26, 22, 0.72)");
    root.style.setProperty("--glass-nav-border", "rgba(255, 255, 255, 0.16)");
    root.style.setProperty("--glass-pill-bg", "rgba(16, 185, 129, 0.24)");
    root.style.setProperty("--glass-pill-border", "rgba(52, 211, 153, 0.45)");
    root.style.setProperty("--shadow-card", "0 14px 36px -12px rgba(0, 0, 0, 0.52)");
    root.style.setProperty("--shadow-card-hover", "0 20px 44px -10px rgba(16, 185, 129, 0.22)");
  }
}

export function ThemeProvider({ children }) {
  const [darkness, setDarknessState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved != null) {
        const parsed = Number(saved);
        if (!Number.isNaN(parsed)) return parsed >= 45 ? 100 : 0;
      }
    } catch {
      // ignore storage errors
    }
    return 0;
  });

  const [uiMode, setUiModeState] = useState(() => getInitialUiMode());
  const [mapOverviewOpen, setMapOverviewOpen] = useState(
    () => getInitialUiMode() === "map3d"
  );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.uiMode = uiMode;

    if (uiMode === "map3d") {
      applyBauhausStudioTokens();
    } else {
      applyThemeTokens(darkness);
    }

    try {
      localStorage.setItem(STORAGE_KEY, String(darkness));
      localStorage.setItem(UI_MODE_STORAGE_KEY, uiMode);
    } catch {
      // ignore storage errors
    }
  }, [darkness, uiMode]);

  useEffect(() => {
    if (uiMode === "map3d") return undefined;

    const root = document.documentElement;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return undefined;
    }

    let rafId = 0;
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;

    const flushCoords = () => {
      rafId = 0;
      root.style.setProperty("--cursor-x", `${Math.round(targetX)}px`);
      root.style.setProperty("--cursor-y", `${Math.round(targetY)}px`);
    };

    const handlePointerMove = (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      root.style.setProperty("--cursor-opacity", "1");
      if (!rafId) {
        rafId = window.requestAnimationFrame(flushCoords);
      }
    };

    const handlePointerLeave = () => {
      root.style.setProperty("--cursor-opacity", "0");
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("blur", handlePointerLeave);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("blur", handlePointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [uiMode]);

  const setDarkness = useCallback((value) => {
    const next = Number(value) >= 45 ? 100 : 0;
    setDarknessState(next);
  }, []);

  const setIsDark = useCallback((nextDark) => {
    setDarknessState(nextDark ? 100 : 0);
  }, []);

  const toggleTheme = useCallback(() => {
    setDarknessState((prev) => (prev >= 45 ? 0 : 100));
  }, []);

  const setUiMode = useCallback((nextMode) => {
    const normalized = nextMode === "map3d" ? "map3d" : "classic";
    setUiModeState(normalized);
    if (normalized === "map3d") {
      setMapOverviewOpen(true);
    }
  }, []);

  const openMapOverview = useCallback(() => {
    setMapOverviewOpen(true);
  }, []);

  const isMap3D = uiMode === "map3d";

  const value = useMemo(
    () => ({
      darkness,
      isDark: !isMap3D && darkness >= 45,
      setDarkness,
      setIsDark,
      toggleTheme,
      uiMode,
      isMap3D,
      setUiMode,
      mapOverviewOpen,
      setMapOverviewOpen,
      openMapOverview,
    }),
    [
      darkness,
      isMap3D,
      setDarkness,
      setIsDark,
      toggleTheme,
      uiMode,
      setUiMode,
      mapOverviewOpen,
      openMapOverview,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>
      {!isMap3D && (
        <>
          <div className="ambient-cursor-bg" aria-hidden="true" />
          <AmbientMatrixBackground isDark={darkness >= 45} />
        </>
      )}
      {children}
    </ThemeContext.Provider>
  );
}

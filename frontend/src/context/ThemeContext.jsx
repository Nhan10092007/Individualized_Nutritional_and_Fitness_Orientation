import { useCallback, useEffect, useMemo, useState } from "react";
import { ThemeContext } from "./themeContextObject";

const STORAGE_KEY = "filan_theme_darkness";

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
    // 0% -> 44%: Light Mode -> Soft Sage Dimmed (chữ tối sắc nét, tương phản > 14:1)
    const u = pct / 44;
    const bgHex = lerpRgb([245, 252, 248], [218, 232, 224], u);
    const surface = lerpRgba([255, 255, 255], [236, 245, 240], u, 0.92);
    const surfaceSolid = lerpRgb([255, 255, 255], [236, 245, 240], u);
    const surfaceMuted = lerpRgb([241, 248, 244], [214, 229, 221], u);
    const surfaceSubtle = lerpRgb([230, 241, 235], [202, 220, 210], u);

    root.style.setProperty("--bg", bgHex);
    root.style.setProperty(
      "--bg-gradient",
      `radial-gradient(circle at 12% 10%, rgba(16, 185, 129, ${(0.22 + u * 0.06).toFixed(2)}) 0%, transparent 44%), ` +
        `radial-gradient(circle at 88% 16%, rgba(52, 211, 153, ${(0.18 + u * 0.05).toFixed(2)}) 0%, transparent 42%), ` +
        `radial-gradient(circle at 52% 94%, rgba(5, 150, 105, ${(0.14 + u * 0.06).toFixed(2)}) 0%, transparent 48%), ` +
        `linear-gradient(155deg, ${bgHex} 0%, ${lerpRgb([234, 248, 240], [204, 223, 213], u)} 100%)`
    );
    root.style.setProperty("--surface", surfaceSolid);
    root.style.setProperty("--surface-glass", surface);
    root.style.setProperty("--surface-muted", surfaceMuted);
    root.style.setProperty("--surface-subtle", surfaceSubtle);
    root.style.setProperty("--text", "#0b1510");
    root.style.setProperty("--text-secondary", "#2c4036");
    root.style.setProperty("--text-muted", "#4b6357");
    root.style.setProperty("--border", `rgba(15, 42, 29, ${(0.1 + u * 0.06).toFixed(2)})`);
    root.style.setProperty("--border-strong", `rgba(15, 42, 29, ${(0.18 + u * 0.06).toFixed(2)})`);
    root.style.setProperty("--primary", "#059669");
    root.style.setProperty("--primary-hover", "#047857");
    root.style.setProperty("--primary-soft", "rgba(16, 185, 129, 0.13)");
    root.style.setProperty("--primary-border", "rgba(5, 150, 105, 0.34)");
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
    root.style.setProperty("--glass-nav-bg", "rgba(255, 255, 255, 0.68)");
    root.style.setProperty("--glass-nav-border", "rgba(255, 255, 255, 0.85)");
    root.style.setProperty("--glass-pill-bg", "rgba(16, 185, 129, 0.18)");
    root.style.setProperty("--glass-pill-border", "rgba(5, 150, 105, 0.32)");
    root.style.setProperty("--shadow-card", "0 10px 30px -10px rgba(10, 42, 28, 0.08)");
    root.style.setProperty("--shadow-card-hover", "0 16px 36px -10px rgba(5, 150, 105, 0.16)");
  } else {
    // 45% -> 100%: Twilight Slate-Pine -> Deep Obsidian (chữ trắng sáng, tương phản > 13:1 -> 18:1)
    const u = (pct - 45) / 55;
    const bgHex = lerpRgb([30, 44, 38], [7, 12, 9], u);
    const surface = lerpRgba([38, 54, 47], [15, 22, 18], u, 0.9);
    const surfaceSolid = lerpRgb([38, 54, 47], [15, 22, 18], u);
    const surfaceMuted = lerpRgb([46, 65, 57], [22, 32, 27], u);
    const surfaceSubtle = lerpRgb([55, 76, 67], [29, 42, 36], u);

    root.style.setProperty("--bg", bgHex);
    root.style.setProperty(
      "--bg-gradient",
      `radial-gradient(circle at 14% 12%, rgba(16, 185, 129, ${(0.24 - u * 0.04).toFixed(2)}) 0%, transparent 45%), ` +
        `radial-gradient(circle at 86% 18%, rgba(5, 150, 105, ${(0.2 - u * 0.04).toFixed(2)}) 0%, transparent 44%), ` +
        `radial-gradient(circle at 50% 92%, rgba(52, 211, 153, ${(0.14 - u * 0.03).toFixed(2)}) 0%, transparent 50%), ` +
        `linear-gradient(155deg, ${bgHex} 0%, ${lerpRgb([22, 34, 29], [5, 9, 7], u)} 100%)`
    );
    root.style.setProperty("--surface", surfaceSolid);
    root.style.setProperty("--surface-glass", surface);
    root.style.setProperty("--surface-muted", surfaceMuted);
    root.style.setProperty("--surface-subtle", surfaceSubtle);
    root.style.setProperty("--text", "#f8fafc");
    root.style.setProperty("--text-secondary", "#cbd5e1");
    root.style.setProperty("--text-muted", "#94a3b8");
    root.style.setProperty("--border", "rgba(255, 255, 255, 0.11)");
    root.style.setProperty("--border-strong", "rgba(255, 255, 255, 0.2)");
    root.style.setProperty("--primary", "#10b981");
    root.style.setProperty("--primary-hover", "#34d399");
    root.style.setProperty("--primary-soft", "rgba(16, 185, 129, 0.18)");
    root.style.setProperty("--primary-border", "rgba(52, 211, 153, 0.36)");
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
    root.style.setProperty("--glass-nav-bg", "rgba(20, 30, 26, 0.68)");
    root.style.setProperty("--glass-nav-border", "rgba(255, 255, 255, 0.16)");
    root.style.setProperty("--glass-pill-bg", "rgba(16, 185, 129, 0.26)");
    root.style.setProperty("--glass-pill-border", "rgba(52, 211, 153, 0.45)");
    root.style.setProperty("--shadow-card", "0 14px 36px -12px rgba(0, 0, 0, 0.5)");
    root.style.setProperty("--shadow-card-hover", "0 20px 44px -10px rgba(16, 185, 129, 0.22)");
  }
}

export function ThemeProvider({ children }) {
  const [darkness, setDarknessState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved != null) {
        const parsed = Number(saved);
        if (!Number.isNaN(parsed)) return Math.max(0, Math.min(100, Math.round(parsed)));
      }
    } catch {
      // ignore storage errors
    }
    return 0;
  });

  useEffect(() => {
    applyThemeTokens(darkness);
    try {
      localStorage.setItem(STORAGE_KEY, String(darkness));
    } catch {
      // ignore storage errors
    }
  }, [darkness]);

  useEffect(() => {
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
  }, []);

  const setDarkness = useCallback((value) => {
    const next = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    setDarknessState(next);
  }, []);

  const value = useMemo(
    () => ({
      darkness,
      isDark: darkness >= 45,
      setDarkness,
    }),
    [darkness, setDarkness]
  );

  return (
    <ThemeContext.Provider value={value}>
      <div className="ambient-cursor-bg" aria-hidden="true" />
      {children}
    </ThemeContext.Provider>
  );
}

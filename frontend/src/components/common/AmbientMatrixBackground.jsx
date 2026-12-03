import { useEffect, useRef } from "react";

const MATRIX_GLYPHS = ["0", "1", "·", "+", "◦", "▪", "¦"];
const COL_SPACING = 38;
const ROW_HEIGHT = 20;
const FRAME_INTERVAL_MS = 36;
const FRAME_COUNT = 11;

function randomGlyph() {
  return MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)];
}

function createStreams(width, height) {
  const colCount = Math.max(1, Math.ceil(width / COL_SPACING));
  const rowCount = Math.max(8, Math.ceil(height / ROW_HEIGHT));
  const streams = [];

  for (let i = 0; i < colCount; i += 1) {
    // ~72% active columns for balanced virtual-matrix coverage
    if (Math.random() > 0.72) continue;

    const trail = 6 + Math.floor(Math.random() * 5); // 6..10 chars
    const chars = Array.from({ length: trail }, () => randomGlyph());
    streams.push({
      x: i * COL_SPACING + COL_SPACING * 0.5,
      y: -Math.random() * rowCount * 0.9,
      speed: 0.045 + Math.random() * 0.065,
      trail,
      chars,
      opacityScale: 0.6 + Math.random() * 0.4,
      isWarm: Math.random() < 0.16,
    });
  }
  return streams;
}

function createCorridorFrames() {
  return Array.from({ length: FRAME_COUNT }, (_, idx) => ({
    z: idx / FRAME_COUNT,
    isWarmRim: idx % 3 === 1,
  }));
}

export default function AmbientMatrixBackground({ isDark }) {
  const canvasRef = useRef(null);
  const isDarkRef = useRef(isDark);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return undefined;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return undefined;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let streams = [];
    const frames = createCorridorFrames();
    let rafId = 0;
    let lastDrawTime = 0;

    let targetNx = 0;
    let targetNy = 0;
    let currentPx = 0;
    let currentPy = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      streams = createStreams(width, height);
    };

    const handlePointerMove = (e) => {
      if (width <= 0 || height <= 0) return;
      targetNx = (e.clientX / width) * 2 - 1;
      targetNy = (e.clientY / height) * 2 - 1;
    };

    const handlePointerLeave = () => {
      targetNx = 0;
      targetNy = 0;
    };

    const drawCorridor = (dark) => {
      const cx = width * 0.5;
      const cy = height * 0.47;

      currentPx += (targetNx * 26 - currentPx) * 0.04;
      currentPy += (targetNy * 18 - currentPy) * 0.04;

      const vpX = cx + currentPx;
      const vpY = cy + currentPy;

      // Subtle perspective diagonal rays from vanishing point to corners
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = dark
        ? "rgba(52, 211, 153, 0.038)"
        : "rgba(5, 150, 105, 0.03)";
      const corners = [
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
      ];
      ctx.beginPath();
      for (let c = 0; c < corners.length; c += 1) {
        ctx.moveTo(vpX, vpY);
        ctx.lineTo(corners[c][0], corners[c][1]);
      }
      ctx.stroke();

      // Advance depth and sort far-to-near so innermost frames layer cleanly
      for (let i = 0; i < frames.length; i += 1) {
        frames[i].z = (frames[i].z + 0.0018) % 1;
      }
      const ordered = frames.slice().sort((a, b) => a.z - b.z);

      const emeraldRgb = dark ? "52, 211, 153" : "5, 150, 105";
      const warmRgb = dark ? "224, 114, 74" : "202, 138, 4";

      for (let i = 0; i < ordered.length; i += 1) {
        const frame = ordered[i];
        const z = frame.z;
        const scale = Math.pow(z, 2.25);
        const edgeFade = Math.sin(z * Math.PI);

        const frameCx = cx + currentPx * (1 - scale);
        const frameCy = cy + currentPy * (1 - scale);
        const w = width * (0.04 + scale * 1.18);
        const h = height * (0.06 + scale * 1.18);
        const x = frameCx - w * 0.5;
        const y = frameCy - h * 0.5;

        // Subtle nested Undertale corridor tint on the innermost core
        if (z < 0.22) {
          const coreAlpha = (1 - z / 0.22) * (dark ? 0.035 : 0.022);
          ctx.fillStyle = `rgba(${emeraldRgb}, ${coreAlpha.toFixed(3)})`;
          ctx.fillRect(x, y, w, h);
        }

        const borderAlpha = 0.04 + edgeFade * 0.08;
        const rgb = frame.isWarmRim ? warmRgb : emeraldRgb;
        ctx.strokeStyle = `rgba(${rgb}, ${borderAlpha.toFixed(3)})`;
        ctx.lineWidth = 1 + scale * 0.7;
        ctx.strokeRect(x, y, w, h);
      }

      ctx.restore();
    };

    const drawMatrixStreams = (dark) => {
      ctx.save();
      ctx.font = '500 12px "Be Vietnam Pro", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const emeraldRgb = dark ? "52, 211, 153" : "5, 150, 105";
      const warmRgb = dark ? "234, 118, 72" : "202, 138, 4";
      const headPeakAlpha = dark ? 0.16 : 0.13;
      const tailMinAlpha = dark ? 0.012 : 0.01;
      const halfW = Math.max(1, width * 0.5);

      for (let i = 0; i < streams.length; i += 1) {
        const s = streams[i];
        s.y += s.speed;

        if (Math.random() < 0.025) {
          const idx = Math.floor(Math.random() * s.trail);
          s.chars[idx] = randomGlyph();
        }

        // Crisper along outer edges & open margins, softer near center reading band
        const distFromCenter = Math.min(1, Math.abs(s.x - halfW) / halfW);
        const edgeWeight = 0.58 + 0.42 * distFromCenter;
        const rgb = s.isWarm ? warmRgb : emeraldRgb;

        const headRow = Math.floor(s.y);
        for (let t = 0; t < s.trail; t += 1) {
          const row = headRow - t;
          const py = row * ROW_HEIGHT;
          if (py < -ROW_HEIGHT || py > height + ROW_HEIGHT) continue;

          const ratio = 1 - t / s.trail;
          const alpha =
            (tailMinAlpha + (headPeakAlpha - tailMinAlpha) * ratio * ratio) *
            s.opacityScale *
            edgeWeight;

          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.fillText(s.chars[t], s.x, py);
        }

        if ((headRow - s.trail) * ROW_HEIGHT > height) {
          s.y = -Math.random() * 10;
          s.speed = 0.045 + Math.random() * 0.065;
          s.opacityScale = 0.6 + Math.random() * 0.4;
          s.isWarm = Math.random() < 0.16;
        }
      }

      ctx.restore();
    };

    const drawFrame = (timestamp) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      if (timestamp - lastDrawTime >= FRAME_INTERVAL_MS) {
        lastDrawTime = timestamp;
        ctx.clearRect(0, 0, width, height);

        const dark = isDarkRef.current;
        drawCorridor(dark);
        drawMatrixStreams(dark);
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && !rafId) {
        lastDrawTime = 0;
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    rafId = window.requestAnimationFrame(drawFrame);

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerleave", handlePointerLeave);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerleave", handlePointerLeave);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <>
      <div className="ambient-matrix-grid" aria-hidden="true" />
      <canvas ref={canvasRef} className="ambient-matrix-canvas" aria-hidden="true" />
    </>
  );
}

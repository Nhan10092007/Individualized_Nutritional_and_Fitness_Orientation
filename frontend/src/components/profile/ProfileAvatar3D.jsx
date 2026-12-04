import { RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildMiiAvatar } from "./buildMiiAvatar";

function checkWebGLSupport() {
  try {
    if (typeof window === "undefined" || !window.WebGLRenderingContext) {
      return false;
    }
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

const THOUGHT_GOAL_CONFIG = {
  fat_loss: {
    title: "Tương lai: Giảm mỡ",
    caption: "Thân hình thon gọn & săn chắc",
    accent: "#1D4ED8",
    torsoW: 20,
    shoulderW: 28,
  },
  muscle_gain: {
    title: "Tương lai: Tăng cơ",
    caption: "Vai rộng, cơ bắp vạm vỡ",
    accent: "#D92B2B",
    torsoW: 30,
    shoulderW: 42,
  },
  maintain: {
    title: "Tương lai: Duy trì",
    caption: "Vóc dáng cân đối & dẻo dai",
    accent: "#15803D",
    torsoW: 24,
    shoulderW: 34,
  },
};

function FutureBodyIllustration({ goal }) {
  const cfg = THOUGHT_GOAL_CONFIG[goal] || THOUGHT_GOAL_CONFIG.maintain;
  const cx = 40;

  if (goal === "muscle_gain") {
    return (
      <svg
        width="76"
        height="76"
        viewBox="0 0 80 80"
        className="avatar-thought-svg"
        aria-hidden="true"
      >
        <circle cx="40" cy="40" r="36" fill="#F6F4EE" stroke="#111111" strokeWidth="2.5" />
        {/* Head */}
        <circle cx="40" cy="18" r="7.5" fill={cfg.accent} stroke="#111111" strokeWidth="2" />
        {/* Broad V-taper muscular torso */}
        <path
          d="M 22 29 L 58 29 L 49 54 L 31 54 Z"
          fill={cfg.accent}
          stroke="#111111"
          strokeWidth="2"
        />
        {/* Pectoral & abs definition */}
        <path d="M 28 36 Q 34 39 40 36 Q 46 39 52 36" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
        <line x1="40" y1="38" x2="40" y2="51" stroke="#FFFFFF" strokeWidth="1.5" />
        <line x1="35" y1="44" x2="45" y2="44" stroke="#FFFFFF" strokeWidth="1.5" />
        <line x1="36" y1="49" x2="44" y2="49" stroke="#FFFFFF" strokeWidth="1.5" />
        {/* Flexed double-bicep arms with bicep peaks */}
        <path
          d="M 22 31 Q 14 29 12 36 Q 10 27 14 20"
          fill="none"
          stroke="#111111"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <circle cx="15.5" cy="31.5" r="4.2" fill={cfg.accent} stroke="#111111" strokeWidth="1.8" />
        <circle cx="14" cy="19" r="3.2" fill={cfg.accent} stroke="#111111" strokeWidth="1.6" />
        <path
          d="M 58 31 Q 66 29 68 36 Q 70 27 66 20"
          fill="none"
          stroke="#111111"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <circle cx="64.5" cy="31.5" r="4.2" fill={cfg.accent} stroke="#111111" strokeWidth="1.8" />
        <circle cx="66" cy="19" r="3.2" fill={cfg.accent} stroke="#111111" strokeWidth="1.6" />
        {/* Athletic muscular legs */}
        <path d="M 32 54 L 30 71 L 36 71 L 38 56 Z" fill="#111111" />
        <path d="M 48 54 L 50 71 L 44 71 L 42 56 Z" fill="#111111" />
      </svg>
    );
  }

  const halfShoulder = cfg.shoulderW / 2;
  const halfWaist = cfg.torsoW / 2;
  const torsoPath = `M ${cx - halfShoulder} 32 L ${cx + halfShoulder} 32 L ${
    cx + halfWaist
  } 56 L ${cx - halfWaist} 56 Z`;

  return (
    <svg
      width="74"
      height="74"
      viewBox="0 0 80 80"
      className="avatar-thought-svg"
      aria-hidden="true"
    >
      <circle cx="40" cy="40" r="36" fill="#F6F4EE" stroke="#111111" strokeWidth="2.5" />
      <circle cx="40" cy="19" r="8.5" fill={cfg.accent} stroke="#111111" strokeWidth="2" />
      <path d={torsoPath} fill={cfg.accent} stroke="#111111" strokeWidth="2" />
      <line
        x1={cx - halfShoulder}
        y1="34"
        x2={cx - halfShoulder - 7}
        y2="54"
        stroke="#111111"
        strokeWidth="3.5"
        strokeLinecap="square"
      />
      <line
        x1={cx + halfShoulder}
        y1="34"
        x2={cx + halfShoulder + 7}
        y2="54"
        stroke="#111111"
        strokeWidth="3.5"
        strokeLinecap="square"
      />
      <line
        x1={cx - 6}
        y1="56"
        x2={cx - 8}
        y2="71"
        stroke="#111111"
        strokeWidth="4"
        strokeLinecap="square"
      />
      <line
        x1={cx + 6}
        y1="56"
        x2={cx + 8}
        y2="71"
        stroke="#111111"
        strokeWidth="4"
        strokeLinecap="square"
      />
    </svg>
  );
}

export default function ProfileAvatar3D({
  stats,
  outfitLevel,
  reaction,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(() => !checkWebGLSupport());

  const avatarApiRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const statsRef = useRef(stats);
  const reactionRef = useRef(reaction);
  const prevOutfitRef = useRef(outfitLevel);

  useEffect(() => {
    statsRef.current = stats;
    if (avatarApiRef.current) {
      avatarApiRef.current.applyStats(stats);
    }
  }, [stats]);

  useEffect(() => {
    if (prevOutfitRef.current !== outfitLevel) {
      prevOutfitRef.current = outfitLevel;
      avatarApiRef.current?.triggerOutfitCloud(outfitLevel);
    }
  }, [outfitLevel]);

  useEffect(() => {
    reactionRef.current = reaction;
    if (reaction?.type === "wave" && cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 1.54, 4.65);
      controlsRef.current.target.set(0, 0.96, 0);
      controlsRef.current.update();
    }
  }, [reaction]);

  useEffect(() => {
    if (webglFailed) return undefined;
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      window.requestAnimationFrame(() => setWebglFailed(true));
      return undefined;
    }

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 420;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 30);
    camera.position.set(0, 1.54, 4.65);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.minPolarAngle = Math.PI * 0.35;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 0.96, 0);
    controls.update();
    controlsRef.current = controls;

    // Bright studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xe7e2d8, 1.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.35);
    keyLight.position.set(3.2, 6.2, 4.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
    rimLight.position.set(-4, 3, -3.5);
    scene.add(rimLight);

    const avatarApi = buildMiiAvatar({
      ...statsRef.current,
      fitness_level: prevOutfitRef.current,
    });
    scene.add(avatarApi.avatarGroup);
    avatarApiRef.current = avatarApi;

    // Track global mouse pointer so eyes always follow cursor
    const pointer = { x: 0, y: 0 };
    const handlePointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.34;
      const normX = (e.clientX - cx) / Math.max(260, window.innerWidth * 0.42);
      const normY = -(e.clientY - cy) / Math.max(220, window.innerHeight * 0.42);
      pointer.x = Math.max(-1, Math.min(1, normX));
      pointer.y = Math.max(-1, Math.min(1, normY));
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const nextW = container.clientWidth || 320;
      const nextH = container.clientHeight || 420;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    };
    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    if (resizeObserver) resizeObserver.observe(container);
    window.addEventListener("resize", handleResize);

    let animId = 0;
    let lastNow = performance.now();
    const startNow = lastNow;

    function loop(now) {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const elapsedSec = (now - startNow) / 1000;

      controls.update();
      avatarApi.update(elapsedSec, dt, {
        pointer,
        reactionType: reactionRef.current?.type || "idle",
      });
      renderer.render(scene, camera);
      animId = window.requestAnimationFrame(loop);
    }
    animId = window.requestAnimationFrame(loop);

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      controls.dispose();
      avatarApi.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      avatarApiRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
    };
  }, [webglFailed]);

  const thoughtCfg =
    reaction?.type === "thinking"
      ? THOUGHT_GOAL_CONFIG[reaction.goal] || THOUGHT_GOAL_CONFIG.maintain
      : null;

  return (
    <div className="avatar-stage-wrap">
      {thoughtCfg && (
        <div
          className="avatar-thought-bubble"
          style={{ "--thought-accent": thoughtCfg.accent }}
          role="status"
        >
          <FutureBodyIllustration goal={reaction.goal} />
          <div className="avatar-thought-copy">
            <div className="avatar-thought-title">{thoughtCfg.title}</div>
            <div className="avatar-thought-sub">{thoughtCfg.caption}</div>
          </div>
          <span className="avatar-thought-dot dot-lg" aria-hidden="true" />
          <span className="avatar-thought-dot dot-sm" aria-hidden="true" />
        </div>
      )}

      {reaction?.label && reaction.type !== "thinking" && (
        <div className="avatar-reaction-pill" role="status">
          {reaction.label}
        </div>
      )}

      {webglFailed ? (
        <div className="avatar-webgl-fallback">
          <FutureBodyIllustration goal={stats?.fitness_goal} />
          <span>Nhân vật 3D không khả dụng trên trình duyệt này</span>
        </div>
      ) : (
        <div ref={mountRef} className="avatar-canvas-mount" />
      )}

      <div className="avatar-spin-hint">
        <RotateCw size={13} aria-hidden="true" />
        <span>Kéo để xoay 360°</span>
      </div>
    </div>
  );
}

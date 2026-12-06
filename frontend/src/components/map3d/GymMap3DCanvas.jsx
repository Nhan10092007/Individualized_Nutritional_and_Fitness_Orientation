import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  MAP3D_OVERVIEW_CAMERA,
  MAP3D_ROOMS,
  getRoomById,
} from "../../constants/map3dRooms";
import { buildGymDiorama } from "./buildGymDiorama";
import { buildTabletopWorld } from "./buildTabletopWorld";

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

function easeInOutQuart(t) {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function getInteriorLookTarget(room, angle) {
  const [cx, , cz] = room.interiorCamPos;
  return [cx + Math.cos(angle) * 4.2, 1.55, cz + Math.sin(angle) * 4.2];
}

function getResponsiveOverviewCameraPos(width, height) {
  const [bx, by, bz] = MAP3D_OVERVIEW_CAMERA.position;
  const aspect = height > 0 ? width / height : 1.6;
  if (aspect >= 0.95) return [bx, by, bz];
  const scale = Math.min(1.75, Math.max(1, 0.96 / Math.max(aspect, 0.45)));
  const [tx, ty, tz] = MAP3D_OVERVIEW_CAMERA.target;
  return [
    tx + (bx - tx) * scale,
    ty + (by - ty) * scale,
    tz + (bz - tz) * scale,
  ];
}

export default function GymMap3DCanvas({
  activeRoomId,
  transitionMode,
  transitionRoomId,
  onSelectRoom,
  onWallArrived,
  onOverviewArrived,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(() => !checkWebGLSupport());
  const [hoverBubble, setHoverBubble] = useState(null);

  const callbacksRef = useRef({
    onSelectRoom,
    onWallArrived,
    onOverviewArrived,
  });
  useEffect(() => {
    callbacksRef.current = { onSelectRoom, onWallArrived, onOverviewArrived };
  }, [onSelectRoom, onWallArrived, onOverviewArrived]);

  const modeRef = useRef({
    activeRoomId,
    transitionMode,
    transitionRoomId,
  });
  useEffect(() => {
    modeRef.current = { activeRoomId, transitionMode, transitionRoomId };
  }, [activeRoomId, transitionMode, transitionRoomId]);

  const engineRef = useRef(null);

  useEffect(() => {
    if (webglFailed) return undefined;
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      window.requestAnimationFrame(() => setWebglFailed(true));
      return undefined;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2ede3);
    scene.fog = new THREE.Fog(0xf2ede3, 46, 94);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    const initialRoom = getRoomById(modeRef.current.activeRoomId);
    const startsInOverview = modeRef.current.transitionMode === "overview";

    let interiorAngle = initialRoom.interiorStartAngle || 0;
    let currentInteriorRoomId = initialRoom.id;

    if (startsInOverview) {
      camera.position.set(...getResponsiveOverviewCameraPos(width, height));
    } else {
      camera.position.set(...initialRoom.interiorCamPos);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.minDistance = 15;
    controls.maxDistance = 76;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;
    controls.autoRotate = startsInOverview;
    controls.autoRotateSpeed = 0.48;
    controls.enabled = startsInOverview;

    if (startsInOverview) {
      controls.target.set(...MAP3D_OVERVIEW_CAMERA.target);
    } else {
      controls.target.set(...getInteriorLookTarget(initialRoom, interiorAngle));
    }
    controls.update();

    // Bright gym-studio lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe7e2d8, 1.38);
    hemiLight.position.set(0, 24, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.42);
    keyLight.position.set(18, 28, 20);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 80;
    keyLight.shadow.camera.left = -28;
    keyLight.shadow.camera.right = 28;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef6ff, 0.58);
    fillLight.position.set(-18, 14, -14);
    scene.add(fillLight);

    const { worldGroup, updateWorld, disposeWorld } = buildTabletopWorld();
    scene.add(worldGroup);

    const {
      rootGroup,
      roomHitMeshes,
      roomHighlightFrames,
      updatePeople,
      disposeDiorama,
    } = buildGymDiorama();
    scene.add(rootGroup);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const bubbleVec = new THREE.Vector3();

    let hoveredRoomId = null;
    let isDragging = false;
    let pointerDownPos = null;
    let resumeSpinTimer = null;
    let animFrameId = 0;
    let frameCount = 0;
    let lastFrameTime = performance.now();
    const startTime = lastFrameTime;

    const animState = {
      active: false,
      mode: null,
      room: null,
      startTime: null,
      duration: 760,
      fromPos: new THREE.Vector3(),
      toPos: new THREE.Vector3(),
      fromTarget: new THREE.Vector3(),
      toTarget: new THREE.Vector3(),
    };

    function updateRoomHighlights(nextHoveredId, selectedId) {
      roomHighlightFrames.forEach(({ material }, roomId) => {
        if (roomId === nextHoveredId) {
          material.emissiveIntensity = 0.55;
          material.opacity = 0.95;
        } else if (roomId === selectedId) {
          material.emissiveIntensity = 0.25;
          material.opacity = 0.65;
        } else {
          material.emissiveIntensity = 0.08;
          material.opacity = 0.4;
        }
      });
    }

    function projectBubble(room) {
      if (!room) {
        setHoverBubble(null);
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      bubbleVec.set(...room.bubbleAnchor);
      bubbleVec.project(camera);

      if (bubbleVec.z > 1) {
        setHoverBubble(null);
        return;
      }

      const rawX = ((bubbleVec.x + 1) / 2) * rect.width;
      const rawY = ((-bubbleVec.y + 1) / 2) * rect.height;

      const x = Math.max(125, Math.min(rect.width - 125, rawX));
      const y = Math.max(86, Math.min(rect.height - 86, rawY));

      setHoverBubble((prev) => {
        if (
          prev &&
          prev.room.id === room.id &&
          Math.abs(prev.x - x) < 1.5 &&
          Math.abs(prev.y - y) < 1.5
        ) {
          return prev;
        }
        return { room, x, y };
      });
    }

    function scheduleAutoSpinResume() {
      if (resumeSpinTimer) clearTimeout(resumeSpinTimer);
      resumeSpinTimer = setTimeout(() => {
        if (
          modeRef.current.transitionMode === "overview" &&
          !hoveredRoomId &&
          !isDragging
        ) {
          controls.autoRotate = true;
        }
      }, 2400);
    }

    const handleControlStart = () => {
      isDragging = true;
      controls.autoRotate = false;
      if (resumeSpinTimer) clearTimeout(resumeSpinTimer);
    };

    const handleControlEnd = () => {
      isDragging = false;
      scheduleAutoSpinResume();
    };

    controls.addEventListener("start", handleControlStart);
    controls.addEventListener("end", handleControlEnd);

    function hitTestRoom(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(roomHitMeshes, false);
      if (hits.length === 0) return null;
      return getRoomById(hits[0].object.userData.roomId);
    }

    const handlePointerMove = (event) => {
      if (modeRef.current.transitionMode !== "overview" || isDragging) {
        if (hoveredRoomId) {
          hoveredRoomId = null;
          renderer.domElement.style.cursor = "default";
          setHoverBubble(null);
          updateRoomHighlights(null, modeRef.current.activeRoomId);
        }
        return;
      }

      const hitRoom = hitTestRoom(event.clientX, event.clientY);
      const nextId = hitRoom ? hitRoom.id : null;

      if (nextId !== hoveredRoomId) {
        hoveredRoomId = nextId;
        updateRoomHighlights(hoveredRoomId, modeRef.current.activeRoomId);
        if (hitRoom) {
          controls.autoRotate = false;
          if (resumeSpinTimer) clearTimeout(resumeSpinTimer);
          renderer.domElement.style.cursor = "pointer";
          projectBubble(hitRoom);
        } else {
          renderer.domElement.style.cursor = "grab";
          setHoverBubble(null);
          scheduleAutoSpinResume();
        }
      } else if (hitRoom) {
        projectBubble(hitRoom);
      }
    };

    const handlePointerDown = (event) => {
      pointerDownPos = { x: event.clientX, y: event.clientY };
    };

    const handlePointerUp = (event) => {
      if (!pointerDownPos || modeRef.current.transitionMode !== "overview") {
        pointerDownPos = null;
        return;
      }
      const dx = event.clientX - pointerDownPos.x;
      const dy = event.clientY - pointerDownPos.y;
      pointerDownPos = null;

      if (Math.hypot(dx, dy) > 6) return;

      const clickedRoom = hitTestRoom(event.clientX, event.clientY);
      if (clickedRoom) {
        hoveredRoomId = null;
        setHoverBubble(null);
        renderer.domElement.style.cursor = "default";
        callbacksRef.current.onSelectRoom?.(clickedRoom);
      }
    };

    const handlePointerLeave = () => {
      if (hoveredRoomId) {
        hoveredRoomId = null;
        updateRoomHighlights(null, modeRef.current.activeRoomId);
      }
      setHoverBubble(null);
      renderer.domElement.style.cursor = "default";
      scheduleAutoSpinResume();
    };

    const domEl = renderer.domElement;
    domEl.style.cursor = startsInOverview ? "grab" : "default";
    domEl.addEventListener("pointermove", handlePointerMove);
    domEl.addEventListener("pointerdown", handlePointerDown);
    domEl.addEventListener("pointerup", handlePointerUp);
    domEl.addEventListener("pointerleave", handlePointerLeave);

    let lastResizeWidth = width;
    const handleResize = () => {
      if (!container) return;
      const nextW = container.clientWidth || window.innerWidth;
      const nextH = container.clientHeight || window.innerHeight;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      if (
        nextW !== lastResizeWidth &&
        modeRef.current.transitionMode === "overview" &&
        !animState.active
      ) {
        camera.position.set(...getResponsiveOverviewCameraPos(nextW, nextH));
        controls.update();
      }
      lastResizeWidth = nextW;
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    if (resizeObserver) resizeObserver.observe(container);
    window.addEventListener("resize", handleResize);

    function renderLoop(now) {
      const deltaSec = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      const elapsedSec = Math.max(0, (now - startTime) / 1000);
      frameCount += 1;

      // Always animate the 11 characters and 2 outer library patrons!
      updatePeople(elapsedSec);
      updateWorld(elapsedSec);

      const { transitionMode: curMode, activeRoomId: curRoomId } = modeRef.current;

      if (animState.active) {
        if (animState.startTime == null) {
          animState.startTime = now;
        }
        const elapsed = Math.max(0, now - animState.startTime);
        const rawT = Math.min(1, elapsed / animState.duration);
        const eased = easeInOutQuart(rawT);

        camera.position.lerpVectors(animState.fromPos, animState.toPos, eased);
        controls.target.lerpVectors(animState.fromTarget, animState.toTarget, eased);
        camera.lookAt(controls.target);

        renderer.render(scene, camera);

        if (rawT >= 1) {
          const finishedMode = animState.mode;
          const finishedRoom = animState.room;
          animState.active = false;
          animState.startTime = null;
          if (finishedMode === "entering" && finishedRoom) {
            interiorAngle = finishedRoom.interiorStartAngle || 0;
            currentInteriorRoomId = finishedRoom.id;
            callbacksRef.current.onWallArrived?.(finishedRoom);
          } else if (finishedMode === "switching" && finishedRoom) {
            interiorAngle = finishedRoom.interiorStartAngle || 0;
            currentInteriorRoomId = finishedRoom.id;
          } else if (finishedMode === "exiting") {
            controls.enabled = true;
            controls.autoRotate = true;
            controls.update();
            domEl.style.cursor = "grab";
            callbacksRef.current.onOverviewArrived?.();
          }
        }
        animFrameId = window.requestAnimationFrame(renderLoop);
        return;
      }

      if (frameCount % 4 === 0) {
        renderer.shadowMap.needsUpdate = true;
      }

      if (curMode === "wall") {
        // 360° slow interior pan inside the current room
        const room = getRoomById(curRoomId);
        interiorAngle += deltaSec * 0.14;
        camera.position.set(...room.interiorCamPos);
        const lookPt = getInteriorLookTarget(room, interiorAngle);
        controls.target.set(...lookPt);
        camera.lookAt(...lookPt);
        renderer.render(scene, camera);
        animFrameId = window.requestAnimationFrame(renderLoop);
        return;
      }

      controls.update();
      if (hoveredRoomId) {
        projectBubble(getRoomById(hoveredRoomId));
      }
      renderer.render(scene, camera);
      animFrameId = window.requestAnimationFrame(renderLoop);
    }

    function startCameraTransition(mode, room) {
      if (resumeSpinTimer) clearTimeout(resumeSpinTimer);
      hoveredRoomId = null;
      setHoverBubble(null);

      // Flush residual OrbitControls damping momentum cleanly before flying
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = true;
      controls.enabled = false;
      controls.autoRotate = false;
      domEl.style.cursor = "default";

      animState.active = true;
      animState.mode = mode;
      animState.room = room;
      animState.startTime = null;
      animState.fromPos.copy(camera.position);
      animState.fromTarget.copy(controls.target);

      if ((mode === "entering" || mode === "switching") && room) {
        animState.duration = mode === "switching" ? 560 : 760;
        animState.toPos.set(...room.interiorCamPos);
        const startAng = room.interiorStartAngle || 0;
        animState.toTarget.set(...getInteriorLookTarget(room, startAng));
        updateRoomHighlights(room.id, room.id);
      } else {
        const nextW = container.clientWidth || window.innerWidth;
        const nextH = container.clientHeight || window.innerHeight;
        animState.duration = 700;
        animState.toPos.set(...getResponsiveOverviewCameraPos(nextW, nextH));
        animState.toTarget.set(...MAP3D_OVERVIEW_CAMERA.target);
        updateRoomHighlights(null, modeRef.current.activeRoomId);
      }
    }

    engineRef.current = {
      startCameraTransition,
      getCurrentInteriorRoomId: () => currentInteriorRoomId,
      updateHighlights: (selectedId) => updateRoomHighlights(hoveredRoomId, selectedId),
    };

    updateRoomHighlights(null, modeRef.current.activeRoomId);
    animFrameId = window.requestAnimationFrame(renderLoop);

    return () => {
      if (animFrameId) window.cancelAnimationFrame(animFrameId);
      if (resumeSpinTimer) clearTimeout(resumeSpinTimer);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      controls.removeEventListener("start", handleControlStart);
      controls.removeEventListener("end", handleControlEnd);
      domEl.removeEventListener("pointermove", handlePointerMove);
      domEl.removeEventListener("pointerdown", handlePointerDown);
      domEl.removeEventListener("pointerup", handlePointerUp);
      domEl.removeEventListener("pointerleave", handlePointerLeave);
      controls.dispose();
      disposeWorld();
      disposeDiorama();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
      engineRef.current = null;
    };
  }, [webglFailed]);

  // React to transitionMode / room switching changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (transitionMode === "entering") {
      const targetRoom = getRoomById(transitionRoomId || activeRoomId);
      engine.startCameraTransition("entering", targetRoom);
    } else if (transitionMode === "exiting") {
      engine.startCameraTransition("exiting", null);
    } else if (transitionMode === "wall") {
      const targetRoom = getRoomById(activeRoomId);
      if (engine.getCurrentInteriorRoomId() !== targetRoom.id) {
        engine.startCameraTransition("switching", targetRoom);
      }
    } else if (transitionMode === "overview") {
      engine.updateHighlights(activeRoomId);
    }
  }, [transitionMode, transitionRoomId, activeRoomId]);

  if (webglFailed) {
    return (
      <div className="map3d-fallback-grid" role="region" aria-label="Sơ đồ 6 phòng Bauhaus">
        <div className="map3d-fallback-inner">
          {MAP3D_ROOMS.map((room) => (
            <button
              key={room.id}
              type="button"
              className={`map3d-fallback-room${
                activeRoomId === room.id ? " active" : ""
              }`}
              style={{ "--room-accent": room.accentColor }}
              onClick={() => {
                onSelectRoom?.(room);
                onWallArrived?.(room);
              }}
            >
              <span className="map3d-fallback-code">{room.code}</span>
              <span className="map3d-fallback-page">{room.pageLabel}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="map3d-canvas-wrap">
      <div ref={mountRef} className="map3d-canvas-mount" />

      {hoverBubble && transitionMode === "overview" && (
        <div
          className="map3d-hover-bubble"
          style={{
            left: `${hoverBubble.x}px`,
            top: `${hoverBubble.y}px`,
            "--room-accent": hoverBubble.room.accentColor,
          }}
          role="status"
          aria-live="polite"
        >
          <div className="map3d-hover-bar" />
          <div className="map3d-hover-page">{hoverBubble.room.pageLabel}</div>
          <div className="map3d-hover-sub">{hoverBubble.room.subtitle}</div>
        </div>
      )}
    </div>
  );
}

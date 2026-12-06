import {
  ArrowLeft,
  BookOpen,
  Dumbbell,
  LayoutDashboard,
  TrendingUp,
  User,
  Utensils,
} from "lucide-react";

const ROOM_ICONS = {
  reception: LayoutDashboard,
  gym: Dumbbell,
  library: BookOpen,
  kitchen: Utensils,
  bathroom: TrendingUp,
  locker: User,
};
import { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  MAP3D_ROOMS,
  getRoomById,
  getRoomByPath,
} from "../../constants/map3dRooms";
import { useTheme } from "../../context/useTheme";
import AccountMenu from "../common/AccountMenu";
import GymMap3DCanvas from "./GymMap3DCanvas";

export default function Map3DShell({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { mapOverviewOpen, setMapOverviewOpen } = useTheme();

  const activeRoom = getRoomByPath(location.pathname);

  const [transitionMode, setTransitionMode] = useState(() =>
    mapOverviewOpen ? "overview" : "wall"
  );
  const [transitionRoomId, setTransitionRoomId] = useState(activeRoom.id);

  const handleSelectRoomFromOverview = useCallback(
    (room) => {
      if (!room) return;
      setTransitionRoomId(room.id);
      setTransitionMode("entering");
      setMapOverviewOpen(false);
      if (location.pathname !== room.path) {
        navigate(room.path);
      }
    },
    [setMapOverviewOpen, location.pathname, navigate]
  );

  const handleWallArrived = useCallback(
    (room) => {
      const target = room || getRoomById(transitionRoomId);
      setTransitionMode("wall");
      setMapOverviewOpen(false);
      if (target && location.pathname !== target.path) {
        navigate(target.path);
      }
    },
    [transitionRoomId, location.pathname, navigate, setMapOverviewOpen]
  );

  const handleBackToMap = useCallback(() => {
    if (transitionMode === "overview" || transitionMode === "exiting") return;
    setTransitionRoomId(activeRoom.id);
    setMapOverviewOpen(true);
    setTransitionMode("exiting");
  }, [transitionMode, activeRoom.id, setMapOverviewOpen]);

  const handleOverviewArrived = useCallback(() => {
    setTransitionMode("overview");
  }, []);

  const handleQuickSwitchRoom = useCallback(
    (room) => {
      if (!room) return;
      if (transitionMode === "overview") {
        handleSelectRoomFromOverview(room);
        return;
      }
      setTransitionRoomId(room.id);
      if (location.pathname !== room.path) {
        navigate(room.path);
      }
    },
    [transitionMode, handleSelectRoomFromOverview, location.pathname, navigate]
  );

  const handleNavigateProfile = useCallback(() => {
    const lockerRoom = getRoomById("locker");
    if (transitionMode === "overview") {
      handleSelectRoomFromOverview(lockerRoom);
    } else {
      navigate("/profile");
    }
  }, [transitionMode, handleSelectRoomFromOverview, navigate]);

  const isWallVisible = transitionMode === "wall";
  const isOverview = transitionMode === "overview";

  return (
    <div
      className={`map3d-shell is-${transitionMode}`}
      style={{
        "--room-accent": activeRoom.accentColor,
        "--room-accent-soft": activeRoom.accentSoft,
        "--room-accent-text": activeRoom.textOnAccent,
      }}
    >
      {/* Full-screen Architectural Map / Live 360° Interior Room Backdrop */}
      <div className="map3d-backdrop" aria-hidden={isWallVisible}>
        <GymMap3DCanvas
          activeRoomId={activeRoom.id}
          transitionMode={transitionMode}
          transitionRoomId={transitionRoomId}
          onSelectRoom={handleSelectRoomFromOverview}
          onWallArrived={handleWallArrived}
          onOverviewArrived={handleOverviewArrived}
        />
      </div>

      {/* Bauhaus Floating Top Navigation Bar */}
      <header className="map3d-topbar">
        <div className="map3d-topbar-left">
          <button
            type="button"
            className="map3d-brand-btn"
            onClick={handleBackToMap}
            title="Về bản đồ tổng thể"
          >
            <span className="map3d-brand-shapes" aria-hidden="true">
              <span className="shape-circle" />
              <span className="shape-square" />
              <span className="shape-tri" />
            </span>
            <span className="map3d-brand-text">FILAN</span>
          </button>

          {!isOverview && (
            <button
              type="button"
              className="map3d-back-btn"
              onClick={handleBackToMap}
              disabled={transitionMode === "exiting"}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Bản đồ</span>
            </button>
          )}
        </div>

        <div className="map3d-topbar-center">
          <nav
            className={`map3d-room-strip${
              isOverview ? " is-overview-hidden-desktop" : ""
            }`}
            aria-label="Chuyển nhanh giữa 6 khu vực"
          >
            {MAP3D_ROOMS.map((room) => {
              const isActive = !isOverview && activeRoom.id === room.id;
              const Icon = ROOM_ICONS[room.id] || LayoutDashboard;
              return (
                <button
                  key={room.id}
                  type="button"
                  className={`map3d-room-pill${isActive ? " active" : ""}`}
                  style={{
                    "--pill-accent": room.accentColor,
                    "--pill-text": room.textOnAccent,
                  }}
                  onClick={() => handleQuickSwitchRoom(room)}
                  title={room.pageLabel}
                >
                  <Icon
                    size={16}
                    strokeWidth={isActive ? 2.3 : 1.9}
                    className="map3d-room-pill-icon"
                    aria-hidden="true"
                  />
                  <span className="map3d-room-pill-code">{room.code}</span>
                  <span className="map3d-room-pill-label">{room.pageLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="map3d-topbar-right">
          <AccountMenu
            onNavigateProfile={handleNavigateProfile}
            onMenuAction={(mode) => {
              if (mode === "map3d") handleBackToMap();
            }}
          />
        </div>
      </header>

      {/* Translucent Blurred Stage Over Live 360° Rotating Room Interior */}
      {isWallVisible && (
        <div className="map3d-wall-stage">
          <div className="map3d-wall-inner">
            <div className="map3d-room-ribbon">
              <div className="map3d-room-ribbon-left">
                <span className="map3d-ribbon-code">{activeRoom.code}</span>
                <div className="map3d-ribbon-title">{activeRoom.pageLabel}</div>
              </div>
              <div className="map3d-room-ribbon-sub">{activeRoom.subtitle}</div>
            </div>

            <main className="main-content map3d-wall-content" key={location.pathname}>
              {children}
            </main>
          </div>
        </div>
      )}
    </div>
  );
}

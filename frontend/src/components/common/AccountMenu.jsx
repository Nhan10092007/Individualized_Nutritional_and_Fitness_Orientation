import {
  Box,
  ChevronRight,
  LayoutGrid,
  LogOut,
  Moon,
  Sun,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import { useTheme } from "../../context/useTheme";

const DARKNESS_PRESETS = [
  { value: 0, label: "0% Sáng" },
  { value: 50, label: "50% Dịu" },
  { value: 100, label: "100% Đen" },
];

const UI_MODE_OPTIONS = [
  { value: "classic", label: "Cổ điển", icon: LayoutGrid },
  { value: "map3d", label: "Bản đồ", icon: Box },
];

function getInitials(fullName) {
  if (!fullName) return "FL";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AccountMenu({ onNavigateProfile, onMenuAction }) {
  const { user, logout } = useAuth();
  const { darkness, setDarkness, uiMode, setUiMode } = useTheme();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const popoverWrapRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;

    function handleClickOutside(event) {
      if (
        popoverWrapRef.current &&
        !popoverWrapRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  function handleLogout() {
    setMenuOpen(false);
    logout();
    navigate("/login", { replace: true });
  }

  function handleSelectUiMode(nextMode) {
    setUiMode(nextMode);
    setMenuOpen(false);
    if (onMenuAction) onMenuAction(nextMode);
  }

  function handleProfileClick(event) {
    setMenuOpen(false);
    if (onNavigateProfile) {
      event.preventDefault();
      onNavigateProfile();
    }
  }

  return (
    <div className="navbar-account-wrap" ref={popoverWrapRef}>
      <button
        type="button"
        className={`navbar-account-trigger${menuOpen ? " is-open" : ""}`}
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-label="Mở menu tài khoản và giao diện"
        aria-expanded={menuOpen}
        aria-haspopup="dialog"
      >
        <span className="navbar-account-avatar" aria-hidden="true">
          {getInitials(user?.full_name)}
        </span>
      </button>

      {menuOpen && (
        <div
          className="account-popover"
          role="dialog"
          aria-label="Thông tin tài khoản và giao diện"
        >
          {/* Line 1: Username | Line 2: Gmail */}
          <div className="account-popover-identity">
            <div className="account-popover-avatar" aria-hidden="true">
              {getInitials(user?.full_name)}
            </div>
            <div className="account-popover-lines">
              <div className="account-popover-name">
                {user?.full_name || "Thành viên FiLan"}
              </div>
              <div className="account-popover-email">
                {user?.email || "Chưa cập nhật email"}
              </div>
            </div>
          </div>

          <Link
            to="/profile"
            className="account-profile-link"
            onClick={handleProfileClick}
          >
            <span className="account-profile-link-left">
              <User size={16} aria-hidden="true" />
              <span>Hồ sơ cá nhân</span>
            </span>
            <ChevronRight size={15} aria-hidden="true" />
          </Link>

          {/* UI Mode Switcher: Classic vs 3D Bauhaus Map */}
          <div className="account-mode-section">
            <div className="account-mode-head">
              <span className="account-mode-title">Chế độ giao diện</span>
              <span className="account-mode-badge">
                {uiMode === "map3d" ? "Bản đồ · Bauhaus" : "Cổ điển"}
              </span>
            </div>
            <div className="account-mode-switcher" role="group" aria-label="Chọn chế độ giao diện">
              {UI_MODE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isActive = uiMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`account-mode-btn${isActive ? " active" : ""}`}
                    onClick={() => handleSelectUiMode(option.value)}
                    aria-pressed={isActive}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smooth Light -> Dark Slider (0% - 100%) — Classic mode only */}
          {uiMode === "classic" && (
            <div className="account-theme-section">
              <div className="account-slider-row">
                <Sun size={15} className="account-slider-icon" aria-hidden="true" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={darkness}
                  onChange={(e) => setDarkness(Number(e.target.value))}
                  className="account-darkness-slider"
                  style={{ "--slider-pct": `${darkness}%` }}
                  aria-label="Mức độ tối giao diện từ 0% đến 100%"
                />
                <Moon size={15} className="account-slider-icon" aria-hidden="true" />
              </div>

              <div className="account-preset-row">
                {DARKNESS_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    className={`account-preset-btn${
                      darkness === preset.value ? " active" : ""
                    }`}
                    onClick={() => setDarkness(preset.value)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="account-popover-divider" />

          {/* Logout button below */}
          <button
            type="button"
            className="account-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={16} aria-hidden="true" />
            <span>Đăng xuất</span>
          </button>
        </div>
      )}
    </div>
  );
}

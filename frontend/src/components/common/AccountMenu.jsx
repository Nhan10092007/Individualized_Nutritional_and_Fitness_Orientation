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
  const { isDark, toggleTheme, uiMode, setUiMode } = useTheme();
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
          {/* Line 1: Username | Line 2: Gmail + Compact Day/Night Toggle */}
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

            {uiMode === "classic" && (
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                aria-label={isDark ? "Chuyển sang chế độ Sáng" : "Chuyển sang chế độ Tối"}
                title={isDark ? "Chế độ Tối — Bấm để chuyển Sáng" : "Chế độ Sáng — Bấm để chuyển Tối"}
                className={`account-daynight-switch${isDark ? " is-dark" : ""}`}
                onClick={toggleTheme}
              >
                <span className="account-daynight-scenery" aria-hidden="true">
                  <span className="scenery-dot s1" />
                  <span className="scenery-dot s2" />
                  <span className="scenery-dot s3" />
                </span>
                <span className="account-daynight-knob" aria-hidden="true">
                  {isDark ? <Moon size={12} /> : <Sun size={12} />}
                </span>
              </button>
            )}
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

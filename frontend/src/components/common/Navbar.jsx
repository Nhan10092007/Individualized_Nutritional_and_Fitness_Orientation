import {
  BookOpen,
  ChevronRight,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Moon,
  Sun,
  TrendingUp,
  User,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import filanLogo from "../../assets/filan-logo.png";
import { useAuth } from "../../context/useAuth";
import { useTheme } from "../../context/useTheme";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { to: "/workout", label: "Lịch tập", icon: Dumbbell },
  { to: "/exercises", label: "Kho bài tập", icon: BookOpen },
  { to: "/nutrition", label: "Dinh dưỡng", icon: Utensils },
  { to: "/progress", label: "Tiến độ", icon: TrendingUp },
  { to: "/profile", label: "Hồ sơ", icon: User, hideOnMobile: true },
];

const DARKNESS_PRESETS = [
  { value: 0, label: "0% Sáng" },
  { value: 50, label: "50% Dịu" },
  { value: 100, label: "100% Đen" },
];

function getInitials(fullName) {
  if (!fullName) return "FL";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const { darkness, setDarkness } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, ready: false });
  const [isMorphing, setIsMorphing] = useState(false);

  const trackRef = useRef(null);
  const itemRefs = useRef({});
  const popoverWrapRef = useRef(null);
  const prevActivePathRef = useRef(null);
  const morphTimerRef = useRef(null);

  const activeNavTo =
    NAV_ITEMS.find(
      (item) =>
        location.pathname === item.to ||
        location.pathname.startsWith(`${item.to}/`)
    )?.to || "/dashboard";

  const measureActivePill = useCallback(
    (animateMorph = false) => {
      const trackEl = trackRef.current;
      const activeEl = itemRefs.current[activeNavTo];
      if (!trackEl || !activeEl || activeEl.offsetWidth === 0) {
        setPillStyle((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }

      const nextLeft = activeEl.offsetLeft;
      const nextWidth = activeEl.offsetWidth;

      setPillStyle({
        left: nextLeft,
        width: nextWidth,
        ready: true,
      });

      if (animateMorph) {
        if (morphTimerRef.current) clearTimeout(morphTimerRef.current);
        setIsMorphing(true);
        morphTimerRef.current = setTimeout(() => {
          setIsMorphing(false);
          morphTimerRef.current = null;
        }, 420);
      }

      if (typeof activeEl.scrollIntoView === "function") {
        activeEl.scrollIntoView({
          behavior: "smooth",
          inline: "center",
          block: "nearest",
        });
      }
    },
    [activeNavTo]
  );

  useLayoutEffect(() => {
    const isRouteChange =
      prevActivePathRef.current !== null &&
      prevActivePathRef.current !== activeNavTo;
    prevActivePathRef.current = activeNavTo;

    const rafId = window.requestAnimationFrame(() => {
      measureActivePill(isRouteChange);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeNavTo, measureActivePill]);

  useEffect(() => {
    const handleResize = () => measureActivePill(false);
    window.addEventListener("resize", handleResize);

    let observer = null;
    if (typeof ResizeObserver !== "undefined" && trackRef.current) {
      observer = new ResizeObserver(() => measureActivePill(false));
      observer.observe(trackRef.current);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => measureActivePill(false));
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      if (observer) observer.disconnect();
      if (morphTimerRef.current) clearTimeout(morphTimerRef.current);
    };
  }, [measureActivePill]);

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

  return (
    <header className="navbar glass-navbar">
      <div className="navbar-inner">
        <Link to="/dashboard" className="navbar-brand" aria-label="Trang tổng quan FiLan">
          <span className="navbar-logo-mark">
            <img src={filanLogo} alt="FiLan logo" className="navbar-logo-img" />
          </span>
          <span className="navbar-brand-text">FiLan</span>
        </Link>

        {/* Apple Liquid Glass Floating Tab Capsule */}
        <nav className="glass-nav-dock" aria-label="Điều hướng chính">
          <div className="glass-nav-track" ref={trackRef}>
            <span
              className={`glass-nav-pill${pillStyle.ready ? " is-ready" : ""}${
                isMorphing ? " is-morphing" : ""
              }`}
              style={{
                transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                width: `${pillStyle.width}px`,
              }}
              aria-hidden="true"
            />
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isItemActive = activeNavTo === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  ref={(el) => {
                    if (el) itemRefs.current[item.to] = el;
                  }}
                  onClick={() => setMenuOpen(false)}
                  className={`glass-nav-item${isItemActive ? " active" : ""}${
                    item.hideOnMobile ? " glass-nav-item-desktop-only" : ""
                  }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={isItemActive ? 2.3 : 1.9}
                    className="glass-nav-icon"
                    aria-hidden="true"
                  />
                  <span className="glass-nav-label">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>

        {/* Account Trigger & Popover */}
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
                onClick={() => setMenuOpen(false)}
              >
                <span className="account-profile-link-left">
                  <User size={16} aria-hidden="true" />
                  <span>Hồ sơ cá nhân</span>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </Link>

              {/* Smooth Light -> Dark Slider (0% - 100%) */}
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
      </div>
    </header>
  );
}

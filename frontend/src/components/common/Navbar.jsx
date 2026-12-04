import {
  BookOpen,
  Dumbbell,
  LayoutDashboard,
  TrendingUp,
  User,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import filanLogo from "../../assets/filan-logo.png";
import AccountMenu from "./AccountMenu";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { to: "/workout", label: "Lịch tập", icon: Dumbbell },
  { to: "/exercises", label: "Kho bài tập", icon: BookOpen },
  { to: "/nutrition", label: "Dinh dưỡng", icon: Utensils },
  { to: "/progress", label: "Tiến độ", icon: TrendingUp },
  { to: "/profile", label: "Hồ sơ", icon: User, hideOnMobile: true },
];

export default function Navbar() {
  const location = useLocation();

  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, ready: false });
  const [isMorphing, setIsMorphing] = useState(false);

  const trackRef = useRef(null);
  const itemRefs = useRef({});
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
        <AccountMenu />
      </div>
    </header>
  );
}

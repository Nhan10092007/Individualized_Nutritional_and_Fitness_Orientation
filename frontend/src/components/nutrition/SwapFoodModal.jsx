import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, Wallet, X } from "lucide-react";
import { getApiErrorMessage } from "../../services/api";
import { nutritionService } from "../../services/nutritionService";

function formatVnd(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")} đ`;
}

function formatSignedVnd(amount) {
  const num = Math.round(Number(amount || 0));
  if (num === 0) return "0 đ";
  const sign = num > 0 ? "+" : "-";
  return `${sign}${Math.abs(num).toLocaleString("vi-VN")} đ`;
}

function formatDelta(val, unit = "") {
  const num = Number(val || 0);
  if (Math.abs(num) < 0.05) return `0${unit}`;
  const sign = num > 0 ? "+" : "";
  const formatted = Number.isInteger(num) ? String(num) : num.toFixed(1);
  return `${sign}${formatted}${unit}`;
}

function deltaToneClass(val, invertGood = false) {
  const num = Number(val || 0);
  if (Math.abs(num) < 0.05) return "swap-delta-neutral";
  if (invertGood) {
    return num > 0 ? "swap-delta-warn" : "swap-delta-good";
  }
  return num > 0 ? "swap-delta-up" : "swap-delta-down";
}

function stripAccents(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function useAnimatedNumber(targetValue, durationMs = 260) {
  const [displayValue, setDisplayValue] = useState(targetValue);
  const currentRef = useRef(targetValue);

  useEffect(() => {
    const from = currentRef.current;
    const to = Number(targetValue || 0);
    if (Math.abs(from - to) < 0.5) {
      currentRef.current = to;
      const frame = requestAnimationFrame(() => setDisplayValue(to));
      return () => cancelAnimationFrame(frame);
    }

    let rafId = 0;
    const start = performance.now();

    function tick(now) {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = from + (to - from) * eased;
      currentRef.current = nextVal;
      setDisplayValue(nextVal);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = to;
      }
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetValue, durationMs]);

  return Math.round(displayValue);
}

export default function SwapFoodModal({
  dayOfWeek,
  dayLabel,
  mealType,
  currentItem,
  dailyBudget = 0,
  currentDayCost = 0,
  swapping = false,
  swapError = "",
  onSelectCandidate,
  onClose,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [optionsData, setOptionsData] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [hoveredId, setHoveredId] = useState(null);
  const [pendingFoodId, setPendingFoodId] = useState(null);
  const activePendingId = swapping ? pendingFoodId : null;

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && !swapping) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [swapping, onClose]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadOptions() {
      setLoading(true);
      setError("");
      try {
        let data;
        try {
          data = await nutritionService.getSwapFoodOptions(
            {
              dayOfWeek,
              mealType,
              foodId: currentItem.food_id,
              limit: 200,
            },
            { signal: controller.signal }
          );
        } catch (firstErr) {
          if (firstErr?.response?.status === 422) {
            data = await nutritionService.getSwapFoodOptions(
              {
                dayOfWeek,
                mealType,
                foodId: currentItem.food_id,
                limit: 12,
              },
              { signal: controller.signal }
            );
          } else {
            throw firstErr;
          }
        }
        setOptionsData(data);
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
        setError(getApiErrorMessage(err, "Không thể tải danh sách thực phẩm thay thế."));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadOptions();
    return () => controller.abort();
  }, [dayOfWeek, mealType, currentItem.food_id]);

  const candidates = useMemo(() => optionsData?.candidates || [], [optionsData]);
  const roleLabel = optionsData?.role_label || "Cùng nhóm";

  const filteredCandidates = useMemo(() => {
    const q = stripAccents(searchTerm).replace(/\s+/g, " ").trim();
    if (!q) return candidates;
    const tokens = q.split(" ");
    return candidates.filter((cand) => {
      const haystack = stripAccents(
        `${cand.name || ""} ${cand.unit_hint || ""}`
      );
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [candidates, searchTerm]);

  const hoveredCandidate = useMemo(
    () => filteredCandidates.find((c) => c.food_id === hoveredId) || null,
    [filteredCandidates, hoveredId]
  );

  const baseRemaining = Math.round(Number(dailyBudget || 0) - Number(currentDayCost || 0));
  const targetRemaining = hoveredCandidate
    ? Math.round(Number(dailyBudget || 0) - Number(hoveredCandidate.projected_daily_cost || 0))
    : baseRemaining;
  const animatedRemaining = useAnimatedNumber(targetRemaining, 260);
  const isBudgetNegative = targetRemaining < 0;

  return (
    <div
      className="exercises-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="swap-food-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !swapping) onClose();
      }}
    >
      <div className="card exercises-modal-card swap-modal-card">
        <div className="workout-session-header">
          <div>
            <h2 id="swap-food-title" className="workout-session-title">
              Đổi thực phẩm nhóm {roleLabel}
            </h2>
            <p className="page-description" style={{ margin: "4px 0 0" }}>
              Đang thay thế: <strong>{currentItem.name}</strong> (
              {Math.ceil(currentItem.grams || 0)}g · {dayLabel} · {mealType})
            </p>
          </div>
          <button
            type="button"
            className="ex-modal-close-btn"
            onClick={onClose}
            disabled={swapping}
            aria-label="Đóng cửa sổ đổi thực phẩm"
            title="Đóng"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Thanh ngân sách còn dư cập nhật nhảy số mượt khi hover */}
        {dailyBudget > 0 && (
          <div
            className={`swap-budget-bar ${
              isBudgetNegative ? "is-negative" : "is-positive"
            }`}
          >
            <div className="swap-budget-label">
              <Wallet size={15} aria-hidden="true" />
              <span>
                {hoveredCandidate
                  ? `Ngân sách còn dư sau khi đổi sang ${hoveredCandidate.name}:`
                  : `Ngân sách còn dư (${dayLabel}):`}
              </span>
            </div>
            <div className="swap-budget-value-wrap">
              <strong className="swap-budget-amount">
                {animatedRemaining < 0
                  ? `-${Math.abs(animatedRemaining).toLocaleString("vi-VN")} đ`
                  : `${animatedRemaining.toLocaleString("vi-VN")} đ`}
              </strong>
              {hoveredCandidate && (
                <span
                  className={`swap-delta-pill ${deltaToneClass(
                    hoveredCandidate.delta_cost_vnd,
                    true
                  )}`}
                >
                  {formatSignedVnd(hoveredCandidate.delta_cost_vnd)}
                </span>
              )}
            </div>
          </div>
        )}

        <label className="swap-modal-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="text"
            className="input"
            placeholder="Tìm theo tên thực phẩm..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            disabled={swapping}
            aria-label="Tìm theo tên thực phẩm"
          />
          {searchTerm && (
            <button
              type="button"
              className="swap-modal-search-clear"
              onClick={() => setSearchTerm("")}
              aria-label="Xóa từ khóa tìm kiếm"
              title="Xóa tìm kiếm"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </label>

        {swapError && (
          <div className="alert alert-error" style={{ margin: 0 }}>
            {swapError}
          </div>
        )}

        {loading ? (
          <p className="page-description" style={{ margin: 0 }}>
            Đang tải danh sách thực phẩm thay thế...
          </p>
        ) : error ? (
          <div className="alert alert-error" style={{ margin: 0 }}>
            {error}
          </div>
        ) : filteredCandidates.length === 0 ? (
          <div className="swap-modal-empty">
            {searchTerm.trim() ? (
              <>
                Không tìm thấy thực phẩm nào khớp với{" "}
                <strong>&ldquo;{searchTerm.trim()}&rdquo;</strong> trong nhóm{" "}
                <strong>{roleLabel}</strong>.
              </>
            ) : (
              <>
                Không còn thực phẩm thay thế phù hợp nào khác cho nhóm{" "}
                <strong>{roleLabel}</strong>.
              </>
            )}
          </div>
        ) : (
          <div className="swap-modal-list">
            {filteredCandidates.map((cand, idx) => {
              const isHovered = hoveredId === cand.food_id;
              return (
                <div
                  key={cand.food_id}
                  className={`swap-modal-item swap-modal-item-expandable ${
                    isHovered ? "is-hovered" : ""
                  }`}
                  style={{ animationDelay: `${Math.min(idx * 35, 210)}ms` }}
                  onMouseEnter={() => setHoveredId(cand.food_id)}
                  onMouseLeave={() =>
                    setHoveredId((prev) => (prev === cand.food_id ? null : prev))
                  }
                  onFocus={() => setHoveredId(cand.food_id)}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      setHoveredId((prev) => (prev === cand.food_id ? null : prev));
                    }
                  }}
                >
                  <div className="swap-modal-item-top">
                    <div className="swap-modal-item-info">
                      <div className="swap-modal-item-head">
                        <strong className="swap-modal-item-name">{cand.name}</strong>
                        <span className="badge badge-success">
                          {Math.ceil(cand.grams || 0)} g
                        </span>
                        <span className="badge">{formatVnd(cand.cost_vnd)}</span>
                      </div>
                      <div className="swap-modal-item-sub">
                        <span>{Math.round(cand.calories)} kcal</span>
                        {cand.unit_hint && <span>· {cand.unit_hint}</span>}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary swap-modal-choose-btn"
                      disabled={swapping}
                      onClick={() => {
                        setPendingFoodId(cand.food_id);
                        onSelectCandidate(cand);
                      }}
                    >
                      {activePendingId === cand.food_id && (
                        <Loader2
                          size={14}
                          className="workout-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {activePendingId === cand.food_id
                          ? "Đang đổi..."
                          : "Chọn món này"}
                      </span>
                    </button>
                  </div>

                  {/* Khung stat trượt mượt ngay dưới dòng khi hover */}
                  <div className="swap-hover-drawer" aria-hidden={!isHovered}>
                    <div className="swap-hover-stat-grid">
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name swap-stat-cal">Calo</span>
                        <span className="swap-stat-val">
                          {Math.round(cand.calories)} kcal
                        </span>
                        <span
                          className={`swap-delta-pill ${deltaToneClass(
                            cand.delta_calories
                          )}`}
                        >
                          {formatDelta(Math.round(cand.delta_calories))}
                        </span>
                      </div>
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name swap-stat-pro">Đạm (P)</span>
                        <span className="swap-stat-val">{cand.protein_g} g</span>
                        <span
                          className={`swap-delta-pill ${deltaToneClass(
                            cand.delta_protein_g
                          )}`}
                        >
                          {formatDelta(cand.delta_protein_g, "g")}
                        </span>
                      </div>
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name swap-stat-carb">
                          Tinh bột (C)
                        </span>
                        <span className="swap-stat-val">{cand.carbs_g} g</span>
                        <span
                          className={`swap-delta-pill ${deltaToneClass(
                            cand.delta_carbs_g
                          )}`}
                        >
                          {formatDelta(cand.delta_carbs_g, "g")}
                        </span>
                      </div>
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name swap-stat-fat">
                          Chất béo (F)
                        </span>
                        <span className="swap-stat-val">{cand.fat_g} g</span>
                        <span
                          className={`swap-delta-pill ${deltaToneClass(
                            cand.delta_fat_g
                          )}`}
                        >
                          {formatDelta(cand.delta_fat_g, "g")}
                        </span>
                      </div>
                      <div className="swap-hover-stat">
                        <span className="swap-stat-name">Chi phí</span>
                        <span className="swap-stat-val">
                          {formatVnd(cand.cost_vnd)}
                        </span>
                        <span
                          className={`swap-delta-pill ${deltaToneClass(
                            cand.delta_cost_vnd,
                            true
                          )}`}
                        >
                          {formatSignedVnd(cand.delta_cost_vnd)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

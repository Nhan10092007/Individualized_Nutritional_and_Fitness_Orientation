import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flame,
  PlayCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  INTENSITY_LABELS,
  MUSCLE_LABELS,
} from "../../constants/exerciseLabels";
import MuscleIcon from "./MuscleIcons";

const BOOK_PALETTES = [
  { bg: "#D92B2B", text: "#FFFFFF", band: "#F5C400" },
  { bg: "#1D4ED8", text: "#FFFFFF", band: "#FFFFFF" },
  { bg: "#F5C400", text: "#111111", band: "#111111" },
  { bg: "#15803D", text: "#FFFFFF", band: "#F5C400" },
  { bg: "#EA580C", text: "#FFFFFF", band: "#FFFFFF" },
  { bg: "#171717", text: "#FFFFFF", band: "#D92B2B" },
];

function getBookMeta(muscle, index) {
  const palette = BOOK_PALETTES[index % BOOK_PALETTES.length];
  const height = 104 + ((index * 7) % 18);
  return {
    muscle,
    label: MUSCLE_LABELS[muscle] || muscle,
    palette,
    height,
  };
}

function ExerciseBookCard({ ex, isSelected, onSelect, renderThumbnail }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(ex)}
      className={`lib-ex-card${isSelected ? " active" : ""}`}
    >
      <div className="lib-ex-thumb">{renderThumbnail(ex)}</div>
      <div className="lib-ex-body">
        <div className="lib-ex-name">{ex.name_en}</div>
        <div className="lib-ex-sub">{ex.name_vi}</div>
        <div className="lib-ex-badges">
          <span className="badge">
            {ex.target_muscle
              ? MUSCLE_LABELS[ex.target_muscle] || ex.target_muscle
              : ex.category}
          </span>
          <span className="badge">
            {INTENSITY_LABELS[ex.intensity_level] || ex.intensity_level}
          </span>
          {ex.video_url && (
            <span className="badge exercise-video-badge">
              <PlayCircle size={11} aria-hidden="true" />
              <span>Video</span>
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

function ShelfSide({
  books,
  side,
  activeMuscle,
  onPickBook,
}) {
  const topRow = books.slice(0, Math.ceil(books.length / 2));
  const bottomRow = books.slice(Math.ceil(books.length / 2));

  const renderBook = (book) => {
    const isCheckedOut = activeMuscle === book.muscle;
    if (isCheckedOut) {
      return (
        <div
          key={book.muscle}
          className="lib-book-slot-empty"
          style={{ height: `${book.height}px` }}
          title={`${book.label} (đang đọc)`}
        >
          <span>•</span>
        </div>
      );
    }

    return (
      <button
        key={book.muscle}
        type="button"
        className="lib-book-hit"
        style={{
          "--book-bg": book.palette.bg,
          "--book-text": book.palette.text,
          "--book-band": book.palette.band,
          height: `${book.height}px`,
        }}
        onClick={() => onPickBook(book.muscle, side)}
        aria-label={`Mở sách nhóm cơ ${book.label}`}
      >
        <span className="lib-book-visual">
          <span className="lib-book-band top" aria-hidden="true" />
          <span className="lib-book-muscle-icon" aria-hidden="true">
            <MuscleIcon muscle={book.muscle} size={17} />
          </span>
          <span className="lib-book-band bottom" aria-hidden="true" />
        </span>
        <span className="lib-book-tooltip" role="tooltip">
          {book.label}
        </span>
      </button>
    );
  };

  return (
    <aside
      className={`lib-bookshelf is-${side}`}
      aria-label={side === "left" ? "Kệ sách bên trái" : "Kệ sách bên phải"}
    >
      <div className="lib-shelf-tier">
        <div className="lib-shelf-books">{topRow.map(renderBook)}</div>
        <div className="lib-shelf-plank" />
      </div>
      <div className="lib-shelf-tier">
        <div className="lib-shelf-books">{bottomRow.map(renderBook)}</div>
        <div className="lib-shelf-plank" />
      </div>
    </aside>
  );
}

export default function LibraryBookshelfView({
  exercises,
  muscles,
  searchText,
  onSearchChange,
  selectedIntensity,
  onIntensityChange,
  safeOnly,
  onToggleSafeOnly,
  userConditions,
  onResetFilters,
  selectedMuscle,
  onSelectMuscle,
  selectedExercise,
  onSelectExercise,
  loading,
  error,
  renderThumbnail,
}) {
  // Initial mount: "ALL" book starts resting on desk -> lifts up -> shows cover -> opens!
  const [displayedMuscle, setDisplayedMuscle] = useState(selectedMuscle || "ALL");
  const [bookPhase, setBookPhase] = useState("desk_pickup");
  const [animOrigin, setAnimOrigin] = useState("desk");
  const [closingTarget, setClosingTarget] = useState("desk");
  const [pageIndex, setPageIndex] = useState(0);
  const [flipDir, setFlipDir] = useState(null);

  const timersRef = useRef([]);

  function clearAllTimers() {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }

  // Initial auto pick-up of "Tất cả nhóm cơ" book from desk on entering room
  useEffect(() => {
    const t1 = setTimeout(() => {
      setBookPhase("cover");
    }, 320);
    const t2 = setTimeout(() => {
      setBookPhase("open");
    }, 700);
    timersRef.current = [t1, t2];

    return () => clearAllTimers();
  }, []);

  const allBooks = useMemo(
    () => muscles.map((m, idx) => getBookMeta(m, idx)),
    [muscles]
  );
  const splitAt = Math.ceil(allBooks.length / 2);
  const leftBooks = allBooks.slice(0, splitAt);
  const rightBooks = allBooks.slice(splitAt);

  function getSideForMuscle(muscle) {
    if (muscle === "ALL") return "desk";
    return leftBooks.some((b) => b.muscle === muscle) ? "left" : "right";
  }

  function handlePickBook(nextMuscle, explicitSide) {
    if (nextMuscle === displayedMuscle && bookPhase === "open") return;

    clearAllTimers();
    const fromSide = getSideForMuscle(displayedMuscle);
    const targetSide = explicitSide || getSideForMuscle(nextMuscle);

    onSelectMuscle(nextMuscle);
    setClosingTarget(fromSide);
    setBookPhase("closing");

    const t1 = setTimeout(() => {
      setDisplayedMuscle(nextMuscle);
      setPageIndex(0);
      setFlipDir(null);
      setAnimOrigin(targetSide);
      setBookPhase("cover");
    }, 220);

    const t2 = setTimeout(() => {
      setBookPhase("open");
    }, 620);

    timersRef.current = [t1, t2];
  }

  function handleTurnPage(direction) {
    if (displayedMuscle === "ALL") return;
    const totalPages = Math.max(1, Math.ceil(exercises.length / 4));
    const nextIdx =
      direction === "next"
        ? Math.min(totalPages - 1, pageIndex + 1)
        : Math.max(0, pageIndex - 1);
    if (nextIdx === pageIndex) return;

    setFlipDir(direction);
    setPageIndex(nextIdx);
    const t = setTimeout(() => setFlipDir(null), 260);
    timersRef.current.push(t);
  }

  function handleFilterSearch(val) {
    setPageIndex(0);
    onSearchChange(val);
  }

  function handleFilterIntensity(val) {
    setPageIndex(0);
    onIntensityChange(val);
  }

  function handleFilterSafe() {
    setPageIndex(0);
    onToggleSafeOnly();
  }

  function handleReset() {
    onResetFilters();
    if (displayedMuscle !== "ALL") {
      handlePickBook("ALL", "desk");
    } else {
      setPageIndex(0);
    }
  }

  const activeBookMeta =
    allBooks.find((b) => b.muscle === displayedMuscle) || {
      muscle: "ALL",
      label: "Tất cả nhóm cơ",
      palette: { bg: "#1D4ED8", text: "#FFFFFF", band: "#F5C400" },
    };

  const isAllMode = displayedMuscle === "ALL";
  const totalPages = Math.max(1, Math.ceil(exercises.length / 4));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const spreadStart = safePageIndex * 4;
  const spreadExercises = exercises.slice(spreadStart, spreadStart + 4);
  const leftPageItems = spreadExercises.slice(0, 2);
  const rightPageItems = spreadExercises.slice(2, 4);

  const shellAnimClass =
    bookPhase === "closing"
      ? `is-closing-${closingTarget}`
      : bookPhase === "desk_pickup"
      ? "is-desk-pickup"
      : bookPhase === "cover"
      ? `is-cover-from-${animOrigin}`
      : "is-open";

  return (
    <div className="lib-studio-wrap">
      {/* Compact Bauhaus Search & Filter Bar */}
      <section className="lib-filter-bar" aria-label="Bộ lọc kho bài tập">
        <div className="exercises-search-wrap lib-search-wrap">
          <Search size={16} className="exercises-control-icon" />
          <input
            id="ex-search"
            type="text"
            className="exercises-search-input"
            placeholder="Tìm bài tập, dụng cụ..."
            aria-label="Tìm kiếm bài tập"
            value={searchText}
            onChange={(e) => handleFilterSearch(e.target.value)}
          />
          {searchText && (
            <button
              type="button"
              className="exercises-clear-search"
              onClick={() => handleFilterSearch("")}
              aria-label="Xóa từ khóa"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="exercises-intensity-wrap lib-intensity-wrap">
          <Flame size={16} className="exercises-control-icon" />
          <select
            id="ex-intensity"
            className="exercises-intensity-select"
            aria-label="Chọn mức độ vận động"
            value={selectedIntensity}
            onChange={(e) => handleFilterIntensity(e.target.value)}
          >
            <option value="ALL">Tất cả mức độ</option>
            <option value="Light">Nhẹ (Light)</option>
            <option value="Moderate">Trung bình (Moderate)</option>
            <option value="Vigorous">Cao (Vigorous)</option>
          </select>
          <ChevronDown size={15} className="exercises-select-chevron" />
        </div>

        {userConditions.length > 0 && (
          <button
            type="button"
            className={
              safeOnly
                ? "exercises-safe-toggle active"
                : "exercises-safe-toggle"
            }
            aria-pressed={safeOnly}
            onClick={handleFilterSafe}
          >
            <ShieldCheck size={16} />
            <span>An toàn y khoa</span>
          </button>
        )}

        <span className="badge badge-success lib-count-badge">
          {exercises.length} bài tập
        </span>

        <button
          type="button"
          className="exercises-reset-icon-btn"
          onClick={handleReset}
          title="Đặt lại bộ lọc"
          aria-label="Đặt lại bộ lọc"
        >
          <RotateCcw size={16} />
        </button>
      </section>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Mobile & Tablet Single Horizontal Bookshelf (all muscle books on 1 shelf) */}
      <div className="lib-mobile-shelf" role="region" aria-label="Kệ sách nhóm cơ">
        <div className="lib-mobile-shelf-books">
          {allBooks.map((book) => {
            const isActive = displayedMuscle === book.muscle;
            return (
              <button
                key={book.muscle}
                type="button"
                className={`lib-mobile-book${isActive ? " active" : ""}`}
                style={{
                  "--book-bg": book.palette.bg,
                  "--book-text": book.palette.text,
                  "--book-band": book.palette.band,
                }}
                onClick={() => handlePickBook(book.muscle, "left")}
                aria-pressed={isActive}
              >
                <span className="lib-mobile-book-icon" aria-hidden="true">
                  <MuscleIcon muscle={book.muscle} size={16} />
                </span>
                <span className="lib-mobile-book-label">{book.label}</span>
              </button>
            );
          })}
        </div>
        <div className="lib-shelf-plank" />
      </div>

      {/* 3-Column Library Stage: Left Shelf - Center Book - Right Shelf */}
      <div className="lib-stage-grid">
        <ShelfSide
          books={leftBooks}
          side="left"
          activeMuscle={displayedMuscle}
          onPickBook={handlePickBook}
        />

        <div className="lib-desk-center">
          <div className={`lib-book-shell ${shellAnimClass}`}>
            {bookPhase === "desk_pickup" || bookPhase === "cover" ? (
              <div
                className="lib-book-cover"
                style={{
                  "--book-bg": activeBookMeta.palette.bg,
                  "--book-text": activeBookMeta.palette.text,
                  "--book-band": activeBookMeta.palette.band,
                }}
              >
                <div className="lib-cover-spine-edge" />
                <div className="lib-cover-face">
                  <span className="lib-cover-kicker">
                    {isAllMode ? "BÁCH KHOA TOÀN THƯ" : "SỔ TAY NHÓM CƠ"}
                  </span>
                  <div className="lib-cover-emblem" aria-hidden="true">
                    {isAllMode ? (
                      <BookOpen size={28} />
                    ) : (
                      <MuscleIcon muscle={activeBookMeta.muscle} size={34} />
                    )}
                  </div>
                  <h2 className="lib-cover-title">{activeBookMeta.label}</h2>
                  <span className="lib-cover-sub">Đang mở trang bài tập...</span>
                </div>
              </div>
            ) : (
              <div
                className={`lib-book-spread${
                  isAllMode ? " is-compendium" : ""
                }${flipDir ? ` is-flip-${flipDir}` : ""}`}
              >
                <div
                  className="lib-spread-header"
                  style={{ "--book-bg": activeBookMeta.palette.bg }}
                >
                  <div className="lib-spread-title-group">
                    <span className="lib-spread-swatch" />
                    <h2 className="lib-spread-title">{activeBookMeta.label}</h2>
                  </div>
                  {!isAllMode && (
                    <span className="lib-spread-meta">
                      Trang {safePageIndex * 2 + 1}–{safePageIndex * 2 + 2}
                    </span>
                  )}
                </div>

                {loading ? (
                  <div className="lib-book-empty">
                    <p>Đang mở trang sách bài tập...</p>
                  </div>
                ) : exercises.length === 0 ? (
                  <div className="lib-book-empty">
                    <h3>Không tìm thấy bài tập phù hợp</h3>
                    <p>Hãy thử đổi từ khóa hoặc đặt lại bộ lọc phía trên.</p>
                  </div>
                ) : isAllMode ? (
                  <div className="lib-compendium-scroll">
                    <div className="lib-compendium-grid">
                      {exercises.map((ex) => (
                        <ExerciseBookCard
                          key={ex.id}
                          ex={ex}
                          isSelected={selectedExercise?.id === ex.id}
                          onSelect={onSelectExercise}
                          renderThumbnail={renderThumbnail}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="lib-pages-pair">
                      <div className="lib-page lib-page-left">
                        <div className="lib-page-num">
                          Trang {safePageIndex * 2 + 1}
                        </div>
                        <div className="lib-page-cards">
                          {leftPageItems.map((ex) => (
                            <ExerciseBookCard
                              key={ex.id}
                              ex={ex}
                              isSelected={selectedExercise?.id === ex.id}
                              onSelect={onSelectExercise}
                              renderThumbnail={renderThumbnail}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="lib-page-crease" aria-hidden="true" />

                      <div className="lib-page lib-page-right">
                        <div className="lib-page-num">
                          Trang {safePageIndex * 2 + 2}
                        </div>
                        <div className="lib-page-cards">
                          {rightPageItems.length > 0 ? (
                            rightPageItems.map((ex) => (
                              <ExerciseBookCard
                                key={ex.id}
                                ex={ex}
                                isSelected={selectedExercise?.id === ex.id}
                                onSelect={onSelectExercise}
                                renderThumbnail={renderThumbnail}
                              />
                            ))
                          ) : (
                            <div className="lib-page-blank-note">
                              Hết danh sách bài tập của nhóm cơ này.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="lib-page-nav">
                      <button
                        type="button"
                        className="btn btn-secondary lib-nav-btn"
                        onClick={() => handleTurnPage("prev")}
                        disabled={safePageIndex === 0}
                      >
                        <ChevronLeft size={16} aria-hidden="true" />
                        <span>Trang trước</span>
                      </button>

                      <span className="lib-page-indicator">
                        Cặp trang {safePageIndex + 1} / {totalPages}
                      </span>

                      <button
                        type="button"
                        className="btn btn-secondary lib-nav-btn"
                        onClick={() => handleTurnPage("next")}
                        disabled={safePageIndex >= totalPages - 1}
                      >
                        <span>Trang sau</span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Desk strip holding "Tất cả nhóm cơ" book when reading a muscle shelf book */}
          {displayedMuscle !== "ALL" && (
            <div className="lib-desk-surface">
              <button
                type="button"
                className="lib-desk-all-book"
                onClick={() => handlePickBook("ALL", "desk")}
              >
                <span className="lib-desk-book-spine" aria-hidden="true" />
                <span className="lib-desk-book-info">
                  <span className="lib-desk-book-title">Tất cả nhóm cơ</span>
                  <span className="lib-desk-book-sub">
                    Nhấc sách tổng hợp từ mặt bàn lên để xem toàn bộ bài tập
                  </span>
                </span>
                <BookOpen size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <ShelfSide
          books={rightBooks}
          side="right"
          activeMuscle={displayedMuscle}
          onPickBook={handlePickBook}
        />
      </div>
    </div>
  );
}

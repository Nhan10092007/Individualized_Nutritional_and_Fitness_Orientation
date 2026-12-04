export default function MuscleIcon({ muscle, size = 18, className = "" }) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className,
    "aria-hidden": true,
  };

  switch (muscle) {
    case "Chest":
      return (
        <svg {...props}>
          <path d="M3 7c3-1 6-1 9 1 3-2 6-2 9-1v7c-3 2-6 2-9 0-3 2-6 2-9 0V7z" />
          <line x1="12" y1="8" x2="12" y2="15" />
        </svg>
      );
    case "Back":
      return (
        <svg {...props}>
          <path d="M4 5l8 3 8-3-3 10-5 5-5-5L4 5z" />
          <line x1="12" y1="8" x2="12" y2="20" />
        </svg>
      );
    case "Shoulders":
      return (
        <svg {...props}>
          <circle cx="6.5" cy="11" r="3.5" />
          <circle cx="17.5" cy="11" r="3.5" />
          <path d="M9.5 9.5c1.5-1.5 3.5-1.5 5 0" />
          <path d="M8 14.5v4.5M16 14.5v4.5" />
        </svg>
      );
    case "Rear Delts":
      return (
        <svg {...props}>
          <circle cx="6.5" cy="10.5" r="3.2" />
          <circle cx="17.5" cy="10.5" r="3.2" />
          <path d="M9.5 9L12 14l2.5-5" />
          <line x1="12" y1="14" x2="12" y2="20" />
        </svg>
      );
    case "Biceps":
      return (
        <svg {...props}>
          <path d="M6 17c0-4 2-7 6-7 2 0 3.5 1 4.5 2.5L19 9l1.5 2-3.5 5.5c-1.2 1.8-3 2.5-5.5 2.5H7.5A1.5 1.5 0 0 1 6 17z" />
          <path d="M10.5 12.5c1.2-.8 2.5-.6 3.3.3" />
        </svg>
      );
    case "Triceps":
      return (
        <svg {...props}>
          <path d="M8 4v9c0 3.5 2 6 4 7 2-1 4-3.5 4-7V4" />
          <path d="M12 7v8" />
          <path d="M9.5 13.5l2.5 2 2.5-2" />
        </svg>
      );
    case "Quadriceps":
      return (
        <svg {...props}>
          <path d="M7 4c-1.5 4-1.5 9 0 13h4V4H7z" />
          <path d="M17 4c1.5 4 1.5 9 0 13h-4V4h4z" />
          <line x1="9" y1="17" x2="9" y2="21" />
          <line x1="15" y1="17" x2="15" y2="21" />
        </svg>
      );
    case "Hamstrings":
      return (
        <svg {...props}>
          <path d="M8 4c-2 4-1.5 9 0 14M16 4c2 4 1.5 9 0 14" />
          <path d="M10.5 6v10M13.5 6v10" />
          <path d="M7.5 19h9" />
        </svg>
      );
    case "Glutes":
      return (
        <svg {...props}>
          <path d="M4 9c0 5 3.5 8 8 6.5 4.5 1.5 8-1.5 8-6.5V6H4v3z" />
          <line x1="12" y1="6" x2="12" y2="15.5" />
        </svg>
      );
    case "Calves":
      return (
        <svg {...props}>
          <path d="M9 4v4c-2 2-2 5 0 7l1 5h4l1-5c2-2 2-5 0-7V4" />
          <path d="M10.5 10l1.5 3 1.5-3" />
        </svg>
      );
    case "Abs":
      return (
        <svg {...props}>
          <rect x="7" y="4" width="10" height="16" rx="2" />
          <line x1="12" y1="4" x2="12" y2="20" />
          <line x1="7" y1="9.5" x2="17" y2="9.5" />
          <line x1="7" y1="14.5" x2="17" y2="14.5" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <path d="M6 7h12M6 17h12M8 7v10M16 7v10M4 12h16" />
        </svg>
      );
  }
}

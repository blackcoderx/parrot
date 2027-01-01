// One line-icon set for every screen outside the PDF reader: 24-unit grid, currentColor.

interface IconProps {
  size?: number;
}

function icon(paths: React.ReactNode) {
  return function Icon({ size = 16 }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ flexShrink: 0 }}
        aria-hidden
      >
        {paths}
      </svg>
    );
  };
}

export const PanelIcon = icon(
  <>
    <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
    <path d="M9.5 5v14" />
  </>,
);

export const SearchIcon = icon(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </>,
);

export const TodayIcon = icon(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
  </>,
);

export const CardsIcon = icon(
  <>
    <rect x="4" y="7" width="11" height="13" rx="2" />
    <path d="M8 4h10a2 2 0 0 1 2 2v11" />
  </>,
);

export const FileIcon = icon(
  <>
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4" />
  </>,
);

export const ClipIcon = icon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c3 2.6 3 14.4 0 17M12 3.5c-3 2.6-3 14.4 0 17" />
  </>,
);

export const ClockIcon = icon(
  <>
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M12 9.5v4l2.5 1.5M9.5 3h5" />
  </>,
);

export const MoonIcon = icon(<path d="M19.5 14A8 8 0 0 1 10 4.5a8 8 0 1 0 9.5 9.5z" />);

export const SlidersIcon = icon(
  <>
    <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
    <circle cx="16" cy="8" r="3" />
    <circle cx="8" cy="16" r="3" />
  </>,
);

export const CalendarIcon = icon(
  <>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
    <path d="M4 10.5h16M8.5 3v4M15.5 3v4" />
  </>,
);

export const InboxIcon = icon(
  <>
    <path d="M4 13l2.5-8h11L20 13v6H4z" />
    <path d="M4 13h5l1 2.5h4l1-2.5h5" />
  </>,
);

export const NoteIcon = icon(
  <>
    <path d="M5 4h14v10.5L13.5 20H5z" />
    <path d="M13.5 20v-5.5H19M8.5 8.5h7M8.5 12h4" />
  </>,
);

export const LinkIcon = icon(
  <path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />,
);

export const ExpandIcon = icon(<path d="M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6" />);
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const ArrowIcon = icon(<path d="M5 12h14M13 6l6 6-6 6" />);
export const ChevronIcon = icon(<path d="M6 9.5l6 6 6-6" />);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6L6 18" />);
export const PencilIcon = icon(
  <path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4zM13.5 6.5l4 4" />,
);
export const FolderIcon = icon(
  <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.6l2 2.2h7.4a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
);
export const DotsIcon = icon(
  <g fill="currentColor" stroke="none">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </g>,
);

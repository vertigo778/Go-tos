type P = { size?: number; className?: string };
const base = (size: number) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "aria-hidden": true as const,
});
export const UpIcon = ({ size = 18, className }: P) => (
  <svg {...base(size)} strokeWidth={2.5} className={className}><path d="M6 15l6-6 6 6" /></svg>
);
export const DownIcon = ({ size = 18, className }: P) => (
  <svg {...base(size)} strokeWidth={2.5} className={className}><path d="M6 9l6 6 6-6" /></svg>
);
export const SearchIcon = ({ size = 16, className }: P) => (
  <svg {...base(size)} strokeWidth={2} className={className}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
);
export const BookmarkIcon = ({ size = 16, className }: P) => (
  <svg {...base(size)} strokeWidth={2} className={className}><path d="M6 3h12v18l-6-4-6 4z" /></svg>
);
export const CopyIcon = ({ size = 16, className }: P) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
  </svg>
);
export const PlusIcon = ({ size = 16, className }: P) => (
  <svg {...base(size)} strokeWidth={2.5} className={className}><path d="M12 5v14M5 12h14" /></svg>
);
export const LinkIcon = ({ size = 16, className }: P) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  </svg>
);
export const CameraIcon = ({ size = 16, className }: P) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </svg>
);

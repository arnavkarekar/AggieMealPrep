// AggieMealPrep SVG Brand Marks & Iconography Assets

export const ICONS = {
  dashboard: {
    label: "Dashboard",
    paths: '<path d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z"></path>',
  },
  foodLog: {
    label: "Food Log",
    paths: '<path d="M6 3h10a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2z M9 8h6 M9 12h6 M9 16h3"></path>',
  },
  plus: {
    label: "Add / Plus",
    paths: '<path d="M12 5v14 M5 12h14"></path>',
  },
  minus: {
    label: "Minus",
    paths: '<path d="M5 12h14"></path>',
  },
  strategy: {
    label: "Strategy",
    paths: '<circle cx="12" cy="6" r="2.5"></circle><circle cx="6" cy="17" r="2.5"></circle><circle cx="18" cy="17" r="2.5"></circle><path d="M11 8.2l-3.8 6.6 M13 8.2l3.8 6.6 M8.5 17h7"></path>',
  },
  more: {
    label: "More",
    paths: '<circle cx="12" cy="12" r="9"></circle><path d="M8 12h.01 M12 12h.01 M16 12h.01"></path>',
  },
  search: {
    label: "Search",
    paths: '<circle cx="11" cy="11" r="6.5"></circle><path d="M20 20l-4.2-4.2"></path>',
  },
  close: {
    label: "Close",
    paths: '<path d="M6 6l12 12 M18 6L6 18"></path>',
  },
  chevronRight: {
    label: "Chevron Right",
    paths: '<path d="M9 6l6 6-6 6"></path>',
  },
  chevronLeft: {
    label: "Chevron Left",
    paths: '<path d="M15 6l-6 6 6 6"></path>',
  },
  arrowDown: {
    label: "Lose Fat",
    paths: '<path d="M12 5v14 M6 13l6 6 6-6"></path>',
  },
  arrowUp: {
    label: "Build Muscle",
    paths: '<path d="M12 19V5 M6 11l6-6 6 6"></path>',
  },
  theme: {
    label: "Theme Contrast",
    paths: '<circle cx="12" cy="12" r="8"></circle><path d="M12 4a8 8 0 0 1 0 16z" style="fill:currentColor"></path>',
  },
  sun: {
    label: "Appearance",
    paths: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4"></path>',
  },
  bell: {
    label: "Reminders",
    paths: '<path d="M12 3a6 6 0 0 0-6 6c0 5-2 6-2 6h16s-2-1-2-6a6 6 0 0 0-6-6z M10 20a2 2 0 0 0 4 0"></path>',
  },
  mail: {
    label: "Email",
    paths: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path>',
  },
  lock: {
    label: "Password",
    paths: '<rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path>',
  },
  target: {
    label: "Body Stats",
    paths: '<path d="M12 3v4 M12 17v4 M3 12h4 M17 12h4"></path><circle cx="12" cy="12" r="5"></circle>',
  },
  list: {
    label: "Dietary",
    paths: '<path d="M4 7h16 M4 12h16 M4 17h10"></path>',
  },
  units: {
    label: "Units",
    paths: '<path d="M4 6h16 M4 12h16 M4 18h16"></path>',
  },
  exportData: {
    label: "Export Data",
    paths: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0z"></path>',
  },
};

export function iconSvg(name, extraClass = "") {
  const item = ICONS[name];
  if (!item) return "";
  return `<svg class="i ${extraClass}" viewBox="0 0 24 24" aria-hidden="true">${item.paths}</svg>`;
}

export function brandMarkSvg(size = 28) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="1" y="1" width="26" height="26" rx="8" style="fill:var(--brand)"></rect>
    <circle cx="14" cy="14" r="7" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="33 11" transform="rotate(-90 14 14)"></circle>
  </svg>`;
}

export function brandLockupHtml() {
  return `<span class="brand">${brandMarkSvg(28)}<span>AggieMealPrep</span><span class="tamu">TAMU</span></span>`;
}

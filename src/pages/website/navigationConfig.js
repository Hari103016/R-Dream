
export const routes = [
  ["Home", "/", "House"],
  ["Ventures", "/ventures", "Building2"],
  ["Available Plots", "/plots", "MapPinned"],
  ["Calculator", "/calculator", "Calculator"],
  ["About Us", "/about", "Info"],
  ["Contact", "/contact", "Mail"],
  ["Site Visit", "/site-visit", "CalendarDays"],
  ["Booking", "/booking", "CalendarDays"],
];

export const icons = [
  "House",
  "Building2",
  "MapPinned",
  "Calculator",
  "CalendarDays",
  "Info",
  "Mail",
];

// Validate navigation URLs

export const valid = (p) =>
  typeof p === "string" &&
  (
    routes.some((r) => r[1] === p) ||
    /^\/ventures\/[a-zA-Z0-9-]+(?:\/layout)?$/.test(p) ||
    /^https:\/\/[^\s]+$/.test(p)
  );

// Generate default navigation links

const rows = (ids) =>
  ids.map((i) => ({
    id: String(i),
    name: routes[i][0],
    path: routes[i][1],
    icon: routes[i][2],
    visible: true,
  }));

// Default navigation configuration

export const defaults = {
  header: rows([0, 1, 2, 3, 4, 5]),

  mobile: rows([0, 1, 2, 3, 6]),

  footer: rows([0, 1, 2, 3, 4, 5, 6]),

  // Top bar settings

  top: {
    enabled: false,
    location: "Andhra Pradesh, India",
    label: "Send an Enquiry",
    path: "/contact",
  },

  // Header action button

  action: {
    enabled: true,
    label: "Book a Site Visit",
    path: "/site-visit",
  },

  // Navigation display settings

  display: {
    header: true,
    sticky: true,
    logo: true,
    size: "Medium",
    alignment: "Center",
    style: "Horizontal",
    mobile: true,
    footer: true,
  },

  // Footer content settings

  content: {
    description:
      "Discover residential plotted developments and take the next step towards your dream home.",

    quick: "Quick Links",

    company: "Company",

    ctaTitle: "Find Your Dream Plot",

    ctaText:
      "Explore our available residential plots.",

    ctaLabel: "Explore Plots",

    ctaPath: "/plots",

    copyright: "",

    tagline: "Designed for a Better Tomorrow.",
  },
};

// Load saved navigation configuration

export function config(raw = {}) {
  const n = raw.navigation || {};

  const d = {
    ...defaults,
    ...n,
  };

  // Merge saved settings with defaults

  for (const k of [
    "top",
    "action",
    "display",
    "content",
  ]) {
    d[k] = {
      ...defaults[k],
      ...n[k],
    };
  }

  // Support previously saved navigation links

  for (const k of [
    "header",
    "mobile",
    "footer",
  ]) {
    if (!Array.isArray(n[k])) {
      try {
        const v = JSON.parse(
          raw[
            k === "header"
              ? "Header links"
              : k === "footer"
              ? "Footer links"
              : "Mobile links"
          ]
        );

        if (Array.isArray(v)) {
          d[k] = v.map((x, i) => ({
            ...x,
            id: String(i),
            icon: x.icon || "House",
          }));
        }
      } catch {
        // Retain default navigation links
      }
    }
  }

  // Preserve existing copyright content

  if (!n.content && raw.Copyright) {
    d.content.copyright = raw.Copyright;
  }

  return d;
}

// Filter visible and valid navigation links

export const visible = (rows, visit = true) =>
  rows.filter(
    (x) =>
      x.visible !== false &&
      x.name?.trim() &&
      valid(x.path) &&
      (visit || x.path !== "/site-visit")
  );

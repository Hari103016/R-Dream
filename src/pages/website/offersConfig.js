
export const pages = [
  "Home",
  "Ventures",
  "Plots",
  "Calculator",
  "About",
  "Contact",
  "Site Visit",
  "Booking",
];

export const paths = [
  "/",
  "/ventures",
  "/plots",
  "/calculator",
  "/about",
  "/contact",
  "/site-visit",
  "/booking",
];

// Validate media URLs

export const safeUrl = (x) =>
  typeof x === "string" &&
  /^(https:\/\/[^\s]+|\/images\/[^\s]+)$/.test(x)
    ? x
    : "";

// Default promotion details

export const blank = (type = "Offer") => ({
  id: crypto.randomUUID(),

  type,
  title: "",
  description: "",
  image: "",

  venture: "All Ventures",

  start: "",
  end: "",

  enabled: true,

  pages: ["Home"],

  button: "Enquire Now",
  link: "/contact",

  frequency: "session",
});

// Load website promotion configuration

export function config(raw = {}) {
  return {
    ...raw,

    items: Array.isArray(raw.items)
      ? raw.items
      : [],

    bar: {
      enabled: false,

      text: raw.Announcement || "",

      background: "#e8bd69",
      color: "#081c30",

      scroll: false,

      pages: [...pages],

      ...raw.bar,
    },

    display: {
      enabled: true,
      popups: true,

      ...raw.display,
    },
  };
}

// Calculate automatic promotion status
// Uses Indian Standard Time

export function status(x, now = new Date()) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const d = ["year", "month", "day"]
    .map((k) => day.find((p) => p.type === k).value)
    .join("-");

  return !x.enabled
    ? "Draft"
    : x.end && x.end < d
    ? "Expired"
    : x.start && x.start > d
    ? "Scheduled"
    : "Active";
}

// Check whether a promotion should appear
// on the current customer website page

export function matches(x, path) {
  return (x.pages || []).some((p) => {
    const base = paths[pages.indexOf(p)];

    return (
      base &&
      (
        path === base ||
        (
          base !== "/" &&
          path.startsWith(base + "/")
        )
      )
    );
  });
}

// Validate promotion action button links

export const safeLink = (x) =>
  paths.includes(x) ||
  /^\/ventures\/[a-zA-Z0-9-]+$/.test(x || "")
    ? x
    : "/contact";


export const defaults = {
  "Website name": "DREAM",
  "Logo URL": "",
  "Favicon URL": "",
  "Tagline": "INFRA DEVELOPERS",

  "Theme color": "#071b2e",
  "Secondary color": "#041525",
  "Accent color": "#f5d58b",

  "Custom theme": false,

  "Maintenance mode": false,
  "Maintenance message": "We will be back shortly.",

  "Booking enabled": true,
  "Registration enabled": true,

  "SEO title": "",
  "SEO description": "",
  "SEO keywords": "",

  "Privacy policy": "",
  "Terms": ""
};

export const enabled = (v, fallback = false) =>
  v == null || v === ""
    ? fallback
    : /^(true|yes|on|enabled|1)$/i.test(
        String(v).trim()
      );

export const color = (v, fallback) =>
  /^#[0-9a-f]{6}$/i.test(v || "")
    ? v
    : fallback;

export const safeUrl = (v) =>
  typeof v === "string" &&
  /^(https:\/\/[^\s]+|\/images\/[^\s]+)$/.test(v)
    ? v
    : "";

export function config(raw = {}) {
  const d = {
    ...defaults,
    ...raw
  };

  for (const k of [
    "Custom theme",
    "Maintenance mode",
    "Booking enabled",
    "Registration enabled"
  ]) {
    d[k] = enabled(d[k], defaults[k]);
  }

  for (const k of [
    "Theme color",
    "Secondary color",
    "Accent color"
  ]) {
    d[k] = color(d[k], defaults[k]);
  }

  return d;
}

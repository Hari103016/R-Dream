
export const defaults = {
  "Primary mobile": "",
  "Alternate mobile": "",
  "WhatsApp": "",
  "Email": "",
  "Company name": "R Dream Infra Developers",
  "Office address": "Andhra Pradesh, India",
  "PIN code": "",
  "Map URL": "",
  "Map embed URL": "",
  "Working hours": "",
  "Opening time": "",
  "Closing time": "",

  days: [],

  Facebook: "",
  Instagram: "",
  YouTube: "",
  LinkedIn: "",

  formEnabled: true,
  callEnabled: true,
  whatsappEnabled: true,
  mapEnabled: true,

  instructions: "",
};

// Load contact configuration
export const contactConfig = (data) => ({
  ...defaults,
  ...(data || {}),
});

// Validate website URLs
export const webUrl = (x) =>
  typeof x === "string" &&
  /^https:\/\/[^\s]+$/.test(x)
    ? x
    : "";

// Format Indian mobile numbers
export const phone = (x) => {
  const n = String(x || "").replace(/\D/g, "");

  return /^[6-9]\d{9}$/.test(n)
    ? "91" + n
    : /^91[6-9]\d{9}$/.test(n)
    ? n
    : "";
};

// Validate Google Maps embed URL
export const mapEmbed = (x) => {
  try {
    const u = new URL(x);

    return u.protocol === "https:" &&
      u.hostname === "www.google.com" &&
      u.pathname === "/maps/embed"
      ? u.href
      : "";
  } catch {
    return "";
  }
};

// Format business hours
export const hours = (c) =>
  c["Opening time"] && c["Closing time"]
    ? `${(c.days || []).join(", ")} ${
        c["Opening time"]
      } – ${c["Closing time"]}`
    : c["Working hours"] ||
      "Contact our team for timings";

// Get configured social media platforms
export const socials = (c) =>
  [
    "Facebook",
    "Instagram",
    "YouTube",
    "LinkedIn",
  ].filter((k) => webUrl(c[k]));

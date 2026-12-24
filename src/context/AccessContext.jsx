import { createContext, useContext } from "react";

export const AccessContext = createContext(null);
// Keep disabled until server-side authorization tests pass.
export const EMPLOYEE_LOGIN_ENABLED = false;
export function useAccess() { return useContext(AccessContext); }
const modules = {
  "/dashboard": "dashboard", "/leads": "leads", "/customers": "customers",
  "/plots": "plots", "/layout-map": "layout_map", "/bookings": "bookings",
  "/booking-requests": "booking_requests", "/payments": "payments",
  "/site-visits": "site_visits", "/follow-ups": "follow_ups",
  "/documents": "documents", "/registration-completed": "registration",
  "/reports": "reports"
};
// Only these modules are candidates for the initial employee rollout.
const initialModules = new Set(["leads", "follow_ups", "site_visits"]);
export function canOpen(access, path) {
  if (access?.authorized !== true || access.status !== "Active") return false;
  if (access.is_owner === true) return true;
  if (!EMPLOYEE_LOGIN_ENABLED) return false;
  const module = modules[path];
  return initialModules.has(module) && access.permissions?.[module]?.view === true;
}
export function homePath(access) {
  return ["/dashboard", ...Object.keys(modules)].find(path => canOpen(access, path)) || "/access-denied";
}

// ==========================================
// R DREAM INFRA DEVELOPERS
// STAFF ROLES AND PERMISSIONS
// ==========================================

export const employeeRoles = [
  "General Manager",
  "Sales Manager",
  "Sales Executive",
  "Accountant",
  "Finance Manager",
  "Booking Manager",
  "Site Visit Coordinator",
  "Plot Manager",
  "Customer Support",
  "Document Executive",
  "Marketing Executive",
  "Receptionist",
  "Data Entry Operator",
  "Custom Role",
];

export const permissionActions = [
  "view",
  "create",
  "edit",
  "delete",
  "export",
];

export const permissionModules = [
  { key: "dashboard", name: "Dashboard" },
  { key: "leads", name: "Leads" },
  { key: "customers", name: "Customers" },
  { key: "plots", name: "Plots" },
  { key: "layout_map", name: "Layout Map" },
  { key: "ventures", name: "Ventures" },
  { key: "bookings", name: "Bookings" },
  { key: "booking_requests", name: "Booking Requests" },
  { key: "reservations", name: "Plot Reservations" },
  { key: "payments", name: "Payments" },
  { key: "installments", name: "Installments" },
  { key: "receipts", name: "Receipts" },
  { key: "site_visits", name: "Site Visits" },
  { key: "follow_ups", name: "Follow Ups" },
  { key: "enquiries", name: "Enquiries" },
  { key: "documents", name: "Documents" },
  { key: "registration", name: "Registration" },
  { key: "reports", name: "Reports & Analytics" },
  { key: "notifications", name: "Notifications" },
  {
    key: "website",
    name: "Website Management",
    ownerOnly: true,
  },
  {
    key: "staff",
    name: "Staff Management",
    ownerOnly: true,
  },
  {
    key: "backup",
    name: "Backup & Export",
    ownerOnly: true,
  },
  {
    key: "recycle_bin",
    name: "Recycle Bin",
    ownerOnly: true,
  },
  {
    key: "settings",
    name: "Settings",
    ownerOnly: true,
  },
];

// ==========================================
// EMPTY PERMISSIONS
// ==========================================

export const createPermissions = () => {
  return Object.fromEntries(
    permissionModules.map((module) => [
      module.key,
      {
        view: false,
        create: false,
        edit: false,
        delete: false,
        export: false,
      },
    ])
  );
};

// ==========================================
// PERMISSION SHORTCUTS
// ==========================================

const V = ["view"];
const VC = ["view", "create"];
const VCE = ["view", "create", "edit"];
const VE = ["view", "export"];
const VCEE = ["view", "create", "edit", "export"];

// ==========================================
// ROLE PRESETS
// ==========================================

const rolePresets = {
  "General Manager": {
    dashboard: V,
    leads: VCEE,
    customers: VCEE,
    plots: VCE,
    layout_map: V,
    ventures: V,
    bookings: VCE,
    booking_requests: VCE,
    reservations: VCE,
    payments: V,
    installments: V,
    receipts: V,
    site_visits: VCE,
    follow_ups: VCE,
    enquiries: VCE,
    documents: VCE,
    registration: VCE,
    reports: VE,
    notifications: V,
  },

  "Sales Manager": {
    dashboard: V,
    leads: VCEE,
    customers: VCE,
    plots: V,
    layout_map: V,
    ventures: V,
    bookings: VCE,
    booking_requests: VCE,
    reservations: VCE,
    site_visits: VCE,
    follow_ups: VCE,
    enquiries: VCE,
    reports: VE,
    notifications: V,
  },

  "Sales Executive": {
    dashboard: V,
    leads: VCE,
    customers: VCE,
    plots: V,
    layout_map: V,
    ventures: V,
    bookings: VC,
    booking_requests: V,
    site_visits: VCE,
    follow_ups: VCE,
    enquiries: VCE,
    notifications: V,
  },

  "Accountant": {
    dashboard: V,
    customers: V,
    plots: V,
    bookings: V,
    payments: VC,
    installments: VCE,
    receipts: VC,
    reports: VE,
    notifications: V,
  },

  "Finance Manager": {
    dashboard: V,
    customers: V,
    bookings: V,
    payments: VCEE,
    installments: VCEE,
    receipts: VCEE,
    reports: VE,
    notifications: V,
  },

  "Booking Manager": {
    dashboard: V,
    customers: VCE,
    plots: V,
    layout_map: V,
    ventures: V,
    bookings: VCE,
    booking_requests: VCE,
    reservations: VCE,
    notifications: V,
  },

  "Site Visit Coordinator": {
    dashboard: V,
    leads: V,
    customers: V,
    plots: V,
    layout_map: V,
    ventures: V,
    site_visits: VCE,
    follow_ups: VCE,
    notifications: V,
  },

  "Plot Manager": {
    dashboard: V,
    plots: VCE,
    layout_map: VCE,
    ventures: VCE,
    bookings: V,
    reservations: V,
    reports: VE,
  },

  "Customer Support": {
    dashboard: V,
    customers: V,
    leads: V,
    enquiries: VCE,
    follow_ups: VCE,
    site_visits: VC,
    notifications: V,
  },

  "Document Executive": {
    dashboard: V,
    customers: V,
    bookings: V,
    documents: VCE,
    registration: VCE,
    notifications: V,
  },

  "Marketing Executive": {
    dashboard: V,
    leads: VCE,
    enquiries: VCE,
    follow_ups: VCE,
    plots: V,
    ventures: V,
    reports: V,
  },

  "Receptionist": {
    dashboard: V,
    leads: VC,
    enquiries: VC,
    site_visits: VC,
    follow_ups: VC,
    notifications: V,
  },

  "Data Entry Operator": {
    dashboard: V,
    leads: VC,
    customers: VC,
    enquiries: VC,
    documents: VC,
  },

  "Custom Role": {},
};

// ==========================================
// AVAILABLE PERMISSIONS
// ==========================================

export const isPermissionAllowed = (
  role,
  module,
  action
) => {
  if (!employeeRoles.includes(role)) return false;

  if (!permissionActions.includes(action)) {
    return false;
  }

  if (module.ownerOnly) return false;

  // Deletion remains administrator only.
  if (action === "delete") return false;

  if (
    ["dashboard", "notifications"].includes(module.key)
    && action !== "view"
  ) {
    return false;
  }

  if (
    module.key === "reports" &&
    !["view", "export"].includes(action)
  ) {
    return false;
  }

  if (role === "Custom Role") {
    return ["view", "create", "edit", "export"]
      .includes(action);
  }

  return (
    rolePresets[role]?.[module.key] || []
  ).includes(action);
};

// ==========================================
// GET ROLE PRESET
// ==========================================

export const getRolePermissions = (role) => {
  const permissions = createPermissions();

  Object.entries(rolePresets[role] || {}).forEach(
    ([key, actions]) => {
      if (!permissions[key]) return;

      actions.forEach((action) => {
        permissions[key][action] = true;
      });
    }
  );

  return permissions;
};

// ==========================================
// SANITIZE PERMISSIONS
// ==========================================

export const sanitizePermissions = (
  role,
  selectedPermissions
) => {
  const permissions = createPermissions();

  permissionModules.forEach((module) => {
    permissionActions.forEach((action) => {
      permissions[module.key][action] =
        isPermissionAllowed(role, module, action) &&
        selectedPermissions?.[module.key]?.[action]
          === true;
    });

    if (!permissions[module.key].view) {
      permissionActions.forEach((action) => {
        permissions[module.key][action] = false;
      });
    }
  });

  return permissions;
};

// ==========================================
// ROLE DESCRIPTIONS
// ==========================================

export const roleDescriptions = {
  "General Manager": "Overall business operations",
  "Sales Manager": "Sales, customers and bookings",
  "Sales Executive": "Leads and customer follow-ups",
  "Accountant": "Payments, receipts and installments",
  "Finance Manager": "Financial operations and reports",
  "Booking Manager": "Bookings and plot reservations",
  "Site Visit Coordinator": "Site visits and scheduling",
  "Plot Manager": "Plots, ventures and layout maps",
  "Customer Support": "Customer enquiries and support",
  "Document Executive": "Documents and registration",
  "Marketing Executive": "Marketing and lead generation",
  "Receptionist": "Enquiries and appointments",
  "Data Entry Operator": "Business data entry",
  "Custom Role": "Individually configured permissions",
};
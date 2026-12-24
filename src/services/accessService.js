import { supabase } from "./supabase";

// ==========================================
// GET CURRENT USER ACCESS
// ==========================================

export const getMyAccess = async () => {
  const { data, error } = await supabase.rpc(
    "rd_get_my_access"
  );

  if (error) throw error;

  return data;
};

// ==========================================
// ADMINISTRATOR CHECK
// ==========================================

export const isAdministrator = (access) => {
  return (
    access?.authorized === true &&
    access?.is_owner === true
  );
};

// ==========================================
// MODULE PERMISSION CHECK
// ==========================================

export const hasPermission = (
  access,
  module,
  action = "view"
) => {
  if (!access?.authorized) {
    return false;
  }

  if (isAdministrator(access)) {
    return true;
  }

  const ownerOnlyModules = [
    "staff",
    "settings",
    "backup",
    "recycle_bin",
    "website",
  ];

  if (ownerOnlyModules.includes(module)) {
    return false;
  }

  if (action === "delete") {
    return false;
  }

  const permissions = access.permissions?.[module];

  return (
    permissions?.view === true &&
    permissions?.[action] === true
  );
};

// ==========================================
// BACKEND PERMISSION CHECK
// ==========================================

export const checkServerPermission = async (
  module,
  action = "view"
) => {
  const { data, error } = await supabase.rpc(
    "rd_has_permission",
    {
      p_module: module,
      p_action: action,
    }
  );

  if (error) throw error;

  return data === true;
};
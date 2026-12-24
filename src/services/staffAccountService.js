import { supabase } from "./supabase";

// ==========================================
// ADMINISTRATOR VERIFICATION
// ==========================================

const verifyAdministrator = async () => {
  const { data, error } = await supabase.rpc(
    "rd_get_user_role"
  );

  if (error) throw error;

  if (data !== "Administrator") {
    throw new Error("Administrator access required.");
  }
};

// ==========================================
// SECURE ACCOUNT ACTIONS
// ==========================================

const executeAccountAction = async (
  action,
  employeeId
) => {
  await verifyAdministrator();

  if (!employeeId) {
    throw new Error("Employee ID is required.");
  }

  const { data, error } =
    await supabase.functions.invoke(
      "manage-staff-account",
      {
        body: {
          action,
          employee_id: employeeId,
        },
      }
    );

  if (error) throw error;

  if (!data?.success) {
    throw new Error(
      data?.error || "Account operation failed."
    );
  }

  return data;
};

// ==========================================
// CREATE EMPLOYEE LOGIN
// ==========================================

export const createEmployeeLogin = (employeeId) =>
  executeAccountAction("create_login", employeeId);

// ==========================================
// ACTIVATE EMPLOYEE
// ==========================================

export const activateEmployee = (employeeId) =>
  executeAccountAction("activate", employeeId);

// ==========================================
// DEACTIVATE EMPLOYEE
// ==========================================

export const deactivateEmployee = (employeeId) =>
  executeAccountAction("deactivate", employeeId);

// ==========================================
// RESET EMPLOYEE PASSWORD
// ==========================================

export const resetEmployeePassword = (employeeId) =>
  executeAccountAction("reset_password", employeeId);

// ==========================================
// FORCE LOGOUT
// ==========================================

export const forceEmployeeLogout = (employeeId) =>
  executeAccountAction("force_logout", employeeId);

// ==========================================
// EMPLOYEE ACTIVITY
// ==========================================

export const getEmployeeActivity = async (employeeId) => {
  const result = await executeAccountAction(
    "get_activity",
    employeeId
  );

  return result.activities || [];
};
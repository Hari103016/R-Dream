import { useEffect, useState } from "react";

import {
  Users,
  User,
  Mail,
  Phone,
  X,
  ShieldCheck,
  Layers,
  KeyRound,
  BarChart3,
  Target,
  Map,
  CalendarDays,
  CreditCard,
  MapPin,
  Globe,
  Settings,
  Plus,
  Info,
  LayoutDashboard,
  FileText,
  Bell,
  Database,
  Trash2,
  Building2,
  Bookmark,
  Wallet,
  Receipt,
  MessageSquare,
  Save,
  Lock,
} from "lucide-react";

import { supabase } from "../services/supabase";

import {
  employeeRoles,
  permissionModules,
  permissionActions,
  createPermissions,
  getRolePermissions,
  isPermissionAllowed,
  sanitizePermissions,
  roleDescriptions,
} from "../services/staffPermissions";

import "./AddEmployeeModal.css";

// ==========================================
// MODULE ICONS
// ==========================================

const moduleIcons = {
  dashboard: LayoutDashboard,
  leads: Target,
  customers: Users,
  plots: Map,
  layout_map: Map,
  ventures: Building2,
  bookings: CalendarDays,
  booking_requests: CalendarDays,
  reservations: Bookmark,
  payments: CreditCard,
  installments: Wallet,
  receipts: Receipt,
  site_visits: MapPin,
  follow_ups: Bell,
  enquiries: MessageSquare,
  documents: FileText,
  registration: FileText,
  reports: BarChart3,
  notifications: Bell,
  website: Globe,
  staff: Users,
  backup: Database,
  recycle_bin: Trash2,
  settings: Settings,
};

// ==========================================
// ADD / EDIT EMPLOYEE MODAL
// ==========================================

export default function AddEmployeeModal({
  employee = null,
  onClose,
  onSuccess,
}) {
  const isEditing = Boolean(employee);

  const lockedRole = Boolean(
    employee?.auth_user_id ||
    employee?.status === "Active"
  );

  const [form, setForm] = useState({
    full_name: employee?.full_name || "",
    email: employee?.email || "",
    phone: employee?.phone || "",
    role: employee?.role || "",
  });

  const [permissions, setPermissions] = useState(() =>
    employee
      ? sanitizePermissions(
          employee.role,
          employee.permissions
        )
      : createPermissions()
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // ==========================================
  // ESCAPE KEY
  // ==========================================

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape" && !saving) {
        onClose?.();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () =>
      window.removeEventListener(
        "keydown",
        handleEscape
      );
  }, [saving, onClose]);

  // ==========================================
  // HANDLE INPUT
  // ==========================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    if (name === "role" && lockedRole) return;

    setForm((previous) => ({
      ...previous,
      [name]:
        name === "phone"
          ? value.replace(/\D/g, "").slice(0, 10)
          : value,
    }));

    if (name === "role") {
      setPermissions(getRolePermissions(value));
    }
  };

  // ==========================================
  // PERMISSION CHECK
  // ==========================================

  const isAllowed = (module, action) =>
    isPermissionAllowed(
      form.role,
      module,
      action
    );

  // ==========================================
  // TOGGLE PERMISSION
  // ==========================================

  const togglePermission = (module, action) => {
    if (!isAllowed(module, action)) return;

    setPermissions((previous) => {
      const updated = {
        ...previous[module.key],
        [action]: !previous[module.key][action],
      };

      if (action !== "view" && updated[action]) {
        updated.view = true;
      }

      if (action === "view" && !updated.view) {
        permissionActions.forEach((key) => {
          updated[key] = false;
        });
      }

      return {
        ...previous,
        [module.key]: updated,
      };
    });
  };

  // ==========================================
  // SELECT ALL ALLOWED PERMISSIONS
  // ==========================================

  const selectAllPermissions = () => {
    const updated = createPermissions();

    permissionModules.forEach((module) => {
      permissionActions.forEach((action) => {
        updated[module.key][action] =
          isAllowed(module, action);
      });
    });

    setPermissions(
      sanitizePermissions(form.role, updated)
    );
  };

  // ==========================================
  // PERMISSION COUNT
  // ==========================================

  const permissionCount = Object.values(
    permissions
  ).filter((permission) => permission.view).length;

  // ==========================================
  // SAVE EMPLOYEE
  // ==========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) return;

    setError("");

    const fullName = form.full_name.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim();

    if (!fullName) {
      setError("Please enter employee name.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }

    if (!employeeRoles.includes(form.role)) {
      setError("Please select an employee role.");
      return;
    }

    if (employee?.role === "Administrator") {
      setError("Administrator account is protected.");
      return;
    }

    if (lockedRole && form.role !== employee.role) {
      setError("Role changes require account security setup.");
      return;
    }

    try {
      setSaving(true);

      // VERIFY ADMINISTRATOR

      const {
        data: currentRole,
        error: roleError,
      } = await supabase.rpc("rd_get_user_role");

      if (roleError) throw roleError;

      if (currentRole !== "Administrator") {
        throw new Error(
          "Administrator access required."
        );
      }

      // CHECK DUPLICATE EMAIL

      let duplicateQuery = supabase
        .from("crm_users")
        .select("id")
        .ilike("email", email.replace(/[\\%_]/g, "\\$&"));

      if (isEditing) {
        duplicateQuery = duplicateQuery.neq(
          "id",
          employee.id
        );
      }

      const {
        data: existing,
        error: duplicateError,
      } = await duplicateQuery.limit(1);

      if (duplicateError) throw duplicateError;

      if (existing?.length) {
        throw new Error(
          "An employee with this email already exists."
        );
      }

      const safePermissions = sanitizePermissions(
        form.role,
        permissions
      );

      const employeeData = {
        full_name: fullName,
        email,
        phone,
        role: form.role,
        permissions: safePermissions,
      };

      // UPDATE EXISTING EMPLOYEE

      if (isEditing) {
        const { error: updateError } = await supabase
          .from("crm_users")
          .update(employeeData)
          .eq("id", employee.id)
          .neq("role", "Administrator")
          .select("id")
          .single();

        if (updateError) throw updateError;

      } else {

        // CREATE INACTIVE EMPLOYEE PROFILE

        const { error: insertError } = await supabase
          .from("crm_users")
          .insert({
            ...employeeData,
            status: "Inactive",
            auth_user_id: null,
          });

        if (insertError) throw insertError;
      }

      onSuccess?.(isEditing);
      onClose?.();

    } catch (err) {
      console.error("Employee save error:", err);

      setError(
        err.message || "Unable to save employee."
      );

    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div
      className="rd-add-employee-overlay"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !saving
        ) {
          onClose?.();
        }
      }}
    >
      <div
        className="rd-add-employee-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rd-add-title"
      >

        {/* HEADER */}

        <header className="rd-add-employee-header">

          <div className="rd-add-header-icon">
            <Users size={30} />
          </div>

          <div className="rd-add-header-text">

            <h2 id="rd-add-title">
              {isEditing
                ? "Manage Employee"
                : "Add Employee"}
            </h2>

            <p>
              {isEditing
                ? "Update employee details and permission preferences"
                : "Create a new employee profile and set their access"}
            </p>

          </div>

          <button
            type="button"
            className="rd-add-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close employee modal"
          >
            <X size={24} />
          </button>

        </header>

        <form onSubmit={handleSubmit}>

          <div className="rd-add-employee-body">

            {/* LEFT PANEL */}

            <aside className="rd-add-info-panel">

              <div className="rd-add-avatar">
                <Users size={75} strokeWidth={1.4} />
              </div>

              <h3>
                {form.full_name || "New Employee"}
              </h3>

              <p>
                {roleDescriptions[form.role] ||
                  "Add a team member to manage your business operations."}
              </p>

              <div className="rd-add-features">

                <div>
                  <ShieldCheck />
                  <span>Role Based Access</span>
                </div>

                <div>
                  <Layers />
                  <span>Module Permissions</span>
                </div>

                <div>
                  <KeyRound />
                  <span>Login Account Management</span>
                </div>

                <div>
                  <BarChart3 />
                  <span>Activity Tracking — Planned</span>
                </div>

              </div>

              <div className="rd-add-access-count">

                <strong>{permissionCount}</strong>

                <span>
                  of {permissionModules.length} Modules Selected
                </span>

              </div>

            </aside>

            {/* RIGHT PANEL */}

            <section className="rd-add-form-panel">

              {error && (
                <div
                  className="rd-add-error"
                  role="alert"
                >
                  {error}
                </div>
              )}

              <h3>Employee Details</h3>

              <div className="rd-add-form-grid">

                {/* FULL NAME */}

                <div className="rd-add-field">

                  <label htmlFor="new-employee-name">
                    Full Name <b>*</b>
                  </label>

                  <div className="rd-add-input">

                    <User size={18} />

                    <input
                      id="new-employee-name"
                      name="full_name"
                      placeholder="Enter full name"
                      value={form.full_name}
                      onChange={handleChange}
                      disabled={saving}
                      autoFocus
                      required
                    />

                  </div>

                </div>

                {/* EMAIL */}

                <div className="rd-add-field">

                  <label htmlFor="new-employee-email">
                    Email Address <b>*</b>
                  </label>

                  <div className="rd-add-input">

                    <Mail size={18} />

                    <input
                      id="new-employee-email"
                      type="email"
                      name="email"
                      placeholder="employee@rdream.in"
                      value={form.email}
                      onChange={handleChange}
                      disabled={saving || isEditing}
                      required
                    />

                  </div>

                </div>

                {/* MOBILE NUMBER */}

                <div className="rd-add-field">

                  <label htmlFor="new-employee-phone">
                    Mobile Number <b>*</b>
                  </label>

                  <div className="rd-add-input">

                    <Phone size={18} />

                    <input
                      id="new-employee-phone"
                      type="tel"
                      name="phone"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="Enter 10-digit mobile number"
                      value={form.phone}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />

                  </div>

                </div>

                {/* EMPLOYEE ROLE */}

                <div className="rd-add-field">

                  <label htmlFor="new-employee-role">
                    Employee Role <b>*</b>
                  </label>

                  <div className="rd-add-input">

                    <Users size={18} />

                    <select
                      id="new-employee-role"
                      name="role"
                      value={form.role}
                      onChange={handleChange}
                      disabled={saving || lockedRole}
                      required
                    >

                      <option value="">
                        Select employee role
                      </option>

                      {employeeRoles.map((role) => (
                        <option
                          key={role}
                          value={role}
                        >
                          {role}
                        </option>
                      ))}

                    </select>

                  </div>

                </div>

              </div>

              {/* PERMISSION HEADER */}

              <div className="rd-add-permissions-heading">

                <div>

                  <h3>Module Permissions</h3>

                  <p>
                    Configure employee access preferences.
                  </p>

                </div>

                <div className="rd-add-permission-tools">

                  <button
                    type="button"
                    disabled={!form.role || saving}
                    onClick={selectAllPermissions}
                  >
                    Select All Allowed
                  </button>

                  <button
                    type="button"
                    disabled={!form.role || saving}
                    onClick={() =>
                      setPermissions(
                        getRolePermissions(form.role)
                      )
                    }
                  >
                    Role Preset
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setPermissions(createPermissions())
                    }
                  >
                    Clear All
                  </button>

                </div>

              </div>

              {/* PERMISSION TABLE */}

              <div className="rd-add-permission-wrapper">

                <table className="rd-add-permission-table">

                  <thead>

                    <tr>

                      <th>Module</th>

                      {permissionActions.map((action) => (
                        <th key={action}>
                          {action}
                        </th>
                      ))}

                    </tr>

                  </thead>

                  <tbody>

                    {permissionModules.map((module) => {

                      const Icon =
                        moduleIcons[module.key] || Layers;

                      return (
                        <tr key={module.key}>

                          <td>

                            <div className="rd-add-module-name">

                              <Icon size={17} />

                              <span>{module.name}</span>

                              {module.ownerOnly && (
                                <Lock
                                  size={12}
                                  color="#d6b46b"
                                />
                              )}

                            </div>

                          </td>

                          {permissionActions.map((action) => (
                            <td key={action}>

                              <input
                                type="checkbox"
                                aria-label={
                                  `${module.name} ${action}`
                                }
                                checked={
                                  permissions[module.key][action]
                                }
                                disabled={
                                  saving ||
                                  !form.role ||
                                  !isAllowed(module, action)
                                }
                                onChange={() =>
                                  togglePermission(
                                    module,
                                    action
                                  )
                                }
                              />

                            </td>
                          ))}

                        </tr>
                      );
                    })}

                  </tbody>

                </table>

              </div>

            </section>

          </div>

          {/* FOOTER */}

          <footer className="rd-add-employee-footer">

            <div className="rd-add-security-notice">

              <Info size={27} />

              <span>
                {isEditing
                  ? "Permission preferences will be saved. Backend enforcement is pending."
                  : "Employee profiles are created as inactive. Login access will be enabled after security setup."}
              </span>

            </div>

            <div className="rd-add-footer-actions">

              <button
                type="button"
                className="rd-add-cancel"
                onClick={onClose}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="rd-add-submit"
                disabled={saving}
              >

                {isEditing
                  ? <Save size={19} />
                  : <Plus size={19} />}

                {saving
                  ? "Saving..."
                  : isEditing
                  ? "Save Changes"
                  : "Create Employee"}

              </button>

            </div>

          </footer>

        </form>

      </div>

    </div>
  );
}
import { useEffect, useState } from "react";

import {
  Users,
  Plus,
  RefreshCw,
  UserX,
  ShieldCheck,
  BriefcaseBusiness,
  CheckCircle2,
  KeyRound,
  Settings,
  History,
  X,
  Lock,
  UserCheck,
} from "lucide-react";

import { getStaff } from "../services/staffService";
import { supabase } from "../services/supabase";

import {
  employeeRoles,
  permissionModules,
} from "../services/staffPermissions";

import AddEmployeeModal from "../components/AddEmployeeModal";

import "./StaffManagement.css";

// ==========================================
// STAFF MANAGEMENT
// ==========================================

export default function StaffManagement() {

  const [staff, setStaff] = useState([]);

  const [loading, setLoading] = useState(true);
  const [deactivating, setDeactivating] = useState(null);
  const [activityEmployee, setActivityEmployee] = useState(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] =
    useState(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  // ==========================================
  // LOAD STAFF
  // ==========================================

  const loadStaff = async () => {
    try {
      setLoading(true);
      setLoadError("");

      const data = await getStaff();

      setStaff(data || []);

    } catch (err) {
      console.error("Staff loading error:", err);

      setLoadError(
        err.message || "Unable to load employees."
      );

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStaff();
  }, []);

  // ==========================================
  // AUTO HIDE MESSAGE
  // ==========================================

  useEffect(() => {
    if (!message) return;

    const timer = setTimeout(() => {
      setMessage("");
    }, 4000);

    return () => clearTimeout(timer);

  }, [message]);

  // ==========================================
  // ADD EMPLOYEE
  // ==========================================

  const openAddModal = () => {
    setSelectedEmployee(null);
    setError("");
    setMessage("");
    setShowModal(true);
  };

  // ==========================================
  // MANAGE EMPLOYEE
  // ==========================================

  const openManageModal = (employee) => {
    if (employee.role === "Administrator") return;

    setSelectedEmployee(employee);
    setError("");
    setMessage("");
    setShowModal(true);
  };

  // ==========================================
  // CLOSE MODAL
  // ==========================================

  const closeModal = () => {
    setShowModal(false);
    setSelectedEmployee(null);
  };

  // ==========================================
  // SAVE SUCCESS
  // ==========================================

  const handleSuccess = async (isEditing) => {

    closeModal();

    setMessage(
      isEditing
        ? "Employee updated successfully."
        : "Employee created successfully."
    );

    await loadStaff();
  };

  // ==========================================
  // DEACTIVATE EMPLOYEE
  // ==========================================

  const accountAction = async (employee, action) => {

    if (
      employee.role === "Administrator" ||
      deactivating !== null
    ) {
      return;
    }

    const confirmed = window.confirm(
      `${({create_login: "Send invitation to", activate: "Activate", deactivate: "Deactivate", reset_password: "Send password reset to"})[action]} ${employee.full_name}?`
    );

    if (!confirmed) return;

    try {
      setDeactivating(employee.id);
      setError("");
      setMessage("");

      const { data, error: actionError } = await supabase.functions.invoke(
        "manage-staff-account",
        { body: { action, employee_id: employee.id } }
      );
      if (actionError) {
        let detail;
        try { detail = await actionError.context?.json(); } catch { /* fallback */ }
        throw new Error(detail?.error || actionError.message);
      }
      if (!data?.success) throw new Error(data?.error || "Account operation failed.");

      setMessage(
        data.message || "Account updated."
      );

      await loadStaff();

    } catch (err) {
      setError(
        err.message || "Unable to update employee account."
      );
      await loadStaff();

    } finally {
      setDeactivating(null);
    }
  };

  // ==========================================
  // SEARCH AND FILTER
  // ==========================================

  const filteredStaff = staff.filter((employee) => {

    const keyword = search.trim().toLowerCase();

    const matchesSearch = [
      employee.full_name,
      employee.email,
      employee.phone,
      employee.role,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(keyword)
    );

    const matchesRole =
      roleFilter === "All" ||
      employee.role === roleFilter;

    const matchesStatus =
      statusFilter === "All" ||
      employee.status === statusFilter;

    return (
      matchesSearch &&
      matchesRole &&
      matchesStatus
    );
  });

  // ==========================================
  // STATISTICS
  // ==========================================

  const totalEmployees = staff.length;

  const activeEmployees = staff.filter(
    (employee) => employee.status === "Active"
  ).length;

  const inactiveEmployees = staff.filter(
    (employee) => employee.status === "Inactive"
  ).length;

  const salesEmployees = staff.filter(
    (employee) =>
      ["Sales Executive", "Sales Manager"]
        .includes(employee.role)
  ).length;

  const stats = [
    {
      title: "Total Employees",
      value: totalEmployees,
      icon: Users,
      color: "#315efb",
    },
    {
      title: "Active Employees",
      value: activeEmployees,
      icon: UserCheck,
      color: "#10b981",
    },
    {
      title: "Inactive Employees",
      value: inactiveEmployees,
      icon: UserX,
      color: "#ef4444",
    },
    {
      title: "Sales Team",
      value: salesEmployees,
      icon: BriefcaseBusiness,
      color: "#d6a32b",
    },
  ];

  // ==========================================
  // EMPLOYEE INITIALS
  // ==========================================

  const getInitials = (name) => {
    return (
      (name || "")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join("")
        .toUpperCase() || "?"
    );
  };

  // ==========================================
  // PERMISSION COUNT
  // ==========================================

  const getPermissionCount = (employee) => {
    return permissionModules.filter(
      (module) =>
        !module.ownerOnly &&
        employee.permissions?.[module.key]?.view === true
    ).length;
  };

  // ==========================================
  // ROLE COLORS
  // ==========================================

  const getRoleStyle = (role) => {

    if (
      ["Administrator", "General Manager"]
        .includes(role)
    ) {
      return {
        background: "#493710",
        color: "#ffce64",
      };
    }

    if (
      ["Accountant", "Finance Manager"]
        .includes(role)
    ) {
      return {
        background: "#153c30",
        color: "#6ee7b7",
      };
    }

    if (role === "Custom Role") {
      return {
        background: "#39275b",
        color: "#c4b5fd",
      };
    }

    if (
      ["Booking Manager", "Plot Manager"]
        .includes(role)
    ) {
      return {
        background: "#40311a",
        color: "#fcd34d",
      };
    }

    return {
      background: "#142f58",
      color: "#93c5fd",
    };
  };

  // ==========================================
  // PAGE UI
  // ==========================================

  return (
    <div className="rd-staff-page">

      {/* PAGE HEADER */}

      <div className="rd-staff-header">

        <div>

          <div
            style={{
              color: "#ffce64",
              fontSize: "10px",
              fontWeight: 800,
              letterSpacing: "2px",
              marginBottom: "8px",
            }}
          >
            EMPLOYEE ADMINISTRATION
          </div>

          <h1>Staff Management</h1>

          <p>
            Manage your employees, roles and account
            permissions in one place.
          </p>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "22px",
              marginTop: "16px",
              fontSize: "11px",
              color: "#d7e0ef",
              fontWeight: 600,
            }}
          >

            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: "7px",
              }}
            >
              <ShieldCheck size={16} color="#ffce64" />
              Administrator Control
            </span>

            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: "7px",
              }}
            >
              <Users size={16} color="#ffce64" />
              Employee Management
            </span>

            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: "7px",
              }}
            >
              <BriefcaseBusiness
                size={16}
                color="#ffce64"
              />
              Role Permissions
            </span>

            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: "7px",
              }}
            >
              <KeyRound size={16} color="#ffce64" />
              Account Management
            </span>

          </div>

        </div>

      </div>

      {/* SUCCESS MESSAGE */}

      {message && (
        <div
          className="rd-staff-success"
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "9px",
          }}
        >
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {/* ERROR MESSAGE */}

      {(error || loadError) && (
        <div
          className="rd-staff-error"
          role="alert"
        >
          {loadError || error}
        </div>
      )}

      {/* STATISTICS */}

      <div className="rd-staff-stats">

        {stats.map((stat) => {

          const Icon = stat.icon;

          return (
            <div
              className="rd-staff-card"
              key={stat.title}
            >

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "13px",
                }}
              >

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "44px",
                    height: "44px",
                    flexShrink: 0,
                    background: stat.color,
                    color: "#ffffff",
                    borderRadius: "9px",
                  }}
                >
                  <Icon size={22} />
                </div>

                <div>

                  <p>{stat.title}</p>

                  <h2>
                    {loading || loadError
                      ? "—"
                      : stat.value}
                  </h2>

                </div>

              </div>

            </div>
          );
        })}

      </div>

      {/* STAFF PANEL */}

      <div className="rd-staff-panel">

        {/* FILTERS */}

        <div className="rd-staff-filters">

          <input
            type="search"
            aria-label="Search employees"
            placeholder="Search by name, email, phone..."
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(event) =>
              setRoleFilter(event.target.value)
            }
          >

            <option value="All">All Roles</option>

            <option value="Administrator">
              Administrator
            </option>

            {employeeRoles.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}

          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>

          {/* REFRESH */}

          <button
            type="button"
            className="rd-staff-cancel"
            onClick={loadStaff}
            disabled={loading}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              minHeight: "44px",
              whiteSpace: "nowrap",
            }}
          >
            <RefreshCw size={16} />
            {loading ? "Loading..." : "Refresh"}
          </button>

          {/* ADD EMPLOYEE */}

          <button
            type="button"
            className="rd-staff-primary"
            onClick={openAddModal}
            disabled={loading || Boolean(loadError)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <Plus size={18} />
            Add Employee
          </button>

        </div>

        {/* DIRECTORY HEADER */}

        <div className="rd-staff-directory-header">

          <div className="rd-staff-directory-title">

            <div className="rd-staff-directory-icon">
              <Users size={23} />
            </div>

            <div>

              <h2>Employee Directory</h2>

              <p>
                {loading
                  ? "Loading employees..."
                  : loadError
                  ? "Unable to load employees"
                  : `Showing ${filteredStaff.length} of ${staff.length} employees`}
              </p>

            </div>

          </div>

          {!loading && !loadError && (
            <div className="rd-staff-db-status">
              Employees Loaded
            </div>
          )}

        </div>

        {/* EMPLOYEE TABLE */}

        <div className="rd-staff-table-wrapper">

          <table className="rd-staff-table">

            <thead>

              <tr>
                <th>#</th>
                <th>Employee</th>
                <th>Email</th>
                <th>Mobile</th>
                <th>Role</th>
                <th>Permissions</th>
                <th>Status</th>
                <th>Login Account</th>
                <th>Actions</th>
              </tr>

            </thead>

            <tbody>

              {loading ? (

                <tr>
                  <td colSpan="9">
                    Loading employees...
                  </td>
                </tr>

              ) : loadError ? (

                <tr>
                  <td colSpan="9">
                    Unable to load employees.
                    Please click Refresh.
                  </td>
                </tr>

              ) : filteredStaff.length === 0 ? (

                <tr>

                  <td colSpan="9">

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: "10px",
                        padding: "25px",
                      }}
                    >

                      <Users
                        size={38}
                        color="#607b98"
                        strokeWidth={1.5}
                      />

                      <strong
                        style={{
                          color: "#cbd5e1",
                          fontSize: "14px",
                        }}
                      >
                        No employees found
                      </strong>

                      <span
                        style={{
                          color: "#8196ae",
                          fontSize: "12px",
                        }}
                      >
                        {staff.length === 0
                          ? "Click Add Employee to create your first employee."
                          : "Try changing your search or filters."}
                      </span>

                    </div>

                  </td>

                </tr>

              ) : (

                filteredStaff.map((employee, index) => (

                  <tr key={employee.id}>

                    {/* SERIAL NUMBER */}

                    <td>{index + 1}</td>

                    {/* EMPLOYEE */}

                    <td>

                      <div className="rd-staff-person">

                        <div className="rd-staff-avatar">
                          {getInitials(employee.full_name)}
                        </div>

                        <div>

                          <strong>
                            {employee.full_name}
                          </strong>

                          {employee.created_at && (

                            <div
                              style={{
                                color: "#8196ae",
                                fontSize: "10px",
                                marginTop: "4px",
                              }}
                            >
                              Joined{" "}
                              {new Date(
                                employee.created_at
                              ).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                }
                              )}
                            </div>

                          )}

                        </div>

                      </div>

                    </td>

                    {/* EMAIL */}

                    <td>{employee.email || "—"}</td>

                    {/* PHONE */}

                    <td>{employee.phone || "—"}</td>

                    {/* ROLE */}

                    <td>

                      <span
                        style={{
                          display: "inline-flex",
                          padding: "5px 9px",
                          borderRadius: "5px",
                          fontSize: "11px",
                          fontWeight: 600,
                          ...getRoleStyle(employee.role),
                        }}
                      >
                        {employee.role}
                      </span>

                    </td>

                    {/* PERMISSIONS */}

                    <td>

                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "5px 9px",
                          background: "#102a40",
                          border: "1px solid #294156",
                          borderRadius: "5px",
                          color: "#93c5fd",
                          fontSize: "11px",
                          fontWeight: 600,
                        }}
                      >

                        <ShieldCheck size={13} />

                        {employee.role === "Administrator"
                          ? "Full Access"
                          : `${getPermissionCount(employee)} Modules Selected`}

                      </span>

                    </td>

                    {/* STATUS */}

                    <td>

                      <span
                        className={`rd-staff-badge ${
                          employee.status === "Active"
                            ? "active"
                            : "inactive"
                        }`}
                      >
                        {employee.status || "Inactive"}
                      </span>

                    </td>

                    {/* LOGIN ACCOUNT */}

                    <td>

                      {employee.auth_user_id ? (

                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            color: "#34d399",
                            fontSize: "11px",
                            fontWeight: 600,
                          }}
                        >
                          <CheckCircle2 size={14} />
                          Linked
                        </span>

                      ) : (

                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            color: "#fbbf24",
                            fontSize: "11px",
                            fontWeight: 600,
                          }}
                        >
                          <KeyRound size={14} />
                          Not Created
                        </span>

                      )}

                    </td>

                    {/* ACTIONS */}

                    <td>

                      {employee.role === "Administrator" ? (

                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            color: "#ffce64",
                            fontSize: "11px",
                            fontWeight: 600,
                          }}
                        >
                          <Lock size={14} />
                          Protected
                        </span>

                      ) : (

                        <div className="rd-staff-actions rd-account-actions">
                          {!employee.auth_user_id ? (
                            <button type="button" className="rd-account-gold" disabled={deactivating !== null || employee.status !== "Inactive"}
                              onClick={() => accountAction(employee, "create_login")}>
                              <KeyRound size={14} /> Create Login
                            </button>
                          ) : employee.status !== "Active" ? (
                            <button type="button" className="rd-account-gold" disabled={deactivating !== null}
                              onClick={() => accountAction(employee, "activate")}>
                              <UserCheck size={14} /> Activate
                            </button>
                          ) : null}
                          <button type="button" className="rd-staff-edit"
                            onClick={() => openManageModal(employee)}>
                            <Settings size={14} /> Permissions
                          </button>
                          <button type="button" className="rd-account-secondary"
                            onClick={() => setActivityEmployee(employee)}>
                            <History size={14} /> Activity
                          </button>
                          <button type="button" className="rd-account-secondary" disabled={deactivating !== null || !employee.auth_user_id}
                            onClick={() => accountAction(employee, "reset_password")}>
                            <KeyRound size={14} /> Reset
                          </button>
                          {employee.status === "Active" && (
                            <button type="button" className="rd-staff-deactivate"
                              disabled={deactivating !== null}
                              onClick={() => accountAction(employee, "deactivate")}>
                              <UserX size={14} />
                              {deactivating === employee.id ? "Updating..." : "Deactivate"}
                            </button>
                          )}
                        </div>

                      )}

                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>

      </div>

      {activityEmployee && (
        <StaffActivityModal key={activityEmployee.id} employee={activityEmployee}
          onClose={() => setActivityEmployee(null)} />
      )}

      {/* ADD / MANAGE EMPLOYEE MODAL */}

      {showModal && (

        <AddEmployeeModal
          key={selectedEmployee?.id || "new"}
          employee={selectedEmployee}
          onClose={closeModal}
          onSuccess={handleSuccess}
        />

      )}

    </div>
  );
}
function StaffActivityModal({ employee, onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { data, error } = await supabase.rpc("rd_get_staff_activity", {
          p_employee_id: employee.id,
        });
        if (error) throw error;
        if (!cancelled) setRows(data || []);
      } catch (err) {
        if (!cancelled) setError(err.message || "Unable to load activity.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [employee.id]);
  useEffect(() => {
    const handler = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  return (
    <div className="rd-staff-overlay">
      <section className="rd-staff-modal rd-activity-modal" role="dialog"
        aria-modal="true" aria-labelledby="rd-activity-title">
        <div className="rd-staff-modal-header">
          <div><h2 id="rd-activity-title">Employee Activity</h2><p>{employee.full_name}</p></div>
          <button type="button" autoFocus aria-label="Close activity" onClick={onClose}><X size={22} /></button>
        </div>
        {loading ? <p>Loading activity...</p> : error ? (
          <div className="rd-staff-error" role="alert">{error}</div>
        ) : rows.length === 0 ? (
          <p>No activity recorded yet. Automatic event recording is not connected.</p>
        ) : (
          <div className="rd-activity-list">
            {rows.map((row) => (
              <article key={row.id}>
                <strong>{row.action}</strong>
                <p>{row.description || row.module || "Account activity"}</p>
                <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString("en-IN")}</time>
              </article>
            ))}
          </div>
        )}
        <div className="rd-staff-modal-actions"><button type="button" className="rd-staff-cancel" onClick={onClose}>Close</button></div>
      </section>
    </div>
  );
}

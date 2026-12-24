import { useState } from "react";

import {
  KeyRound,
  ShieldCheck,
  History,
  RefreshCw,
  UserCheck,
  UserX,
  LogOut,
  MoreVertical,
  Lock,
} from "lucide-react";

import {
  createEmployeeLogin,
  activateEmployee,
  deactivateEmployee,
  resetEmployeePassword,
  forceEmployeeLogout,
} from "../services/staffAccountService";

import "./StaffAccountActions.css";

export default function StaffAccountActions({
  employee,
  onManage,
  onActivity,
  onRefresh,
}) {
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState("");

  const linked = Boolean(employee.auth_user_id);
  const active = employee.status === "Active";

  const runAction = async (action, message) => {
    if (busy) return;

    if (!window.confirm(message)) return;

    try {
      setBusy(true);
      setError("");
      setMenuOpen(false);

      await action(employee.id);
      await onRefresh?.();

    } catch (err) {
      setError(err.message || "Account action failed.");
    } finally {
      setBusy(false);
    }
  };

  if (employee.role === "Administrator") {
    return (
      <span className="rd-account-protected">
        <Lock size={14} />
        Protected
      </span>
    );
  }

  return (
    <div className="rd-account-container">

      <div className="rd-account-actions">

        {!linked ? (
          <button
            className="rd-account-btn green"
            disabled={busy}
            onClick={() =>
              runAction(
                createEmployeeLogin,
                `Create login for ${employee.full_name}?`
              )
            }
          >
            <KeyRound size={14} />
            Create Login
          </button>
        ) : (
          <button
            className="rd-account-btn gold"
            disabled={busy}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <KeyRound size={14} />
            Account
          </button>
        )}

        <button
          className="rd-account-btn"
          disabled={busy}
          onClick={() => onManage?.(employee)}
        >
          <ShieldCheck size={14} />
          Permissions
        </button>

        <button
          className="rd-account-btn"
          disabled={!linked || busy || !onActivity}
          onClick={() => onActivity?.(employee)}
        >
          <History size={14} />
          Activity
        </button>

        <button
          className="rd-account-btn"
          disabled={!linked || busy}
          onClick={() =>
            runAction(
              resetEmployeePassword,
              `Send password reset email to ${employee.email}?`
            )
          }
        >
          <RefreshCw size={14} />
          Reset
        </button>

        <div className="rd-account-more">

          <button
            className="rd-account-btn icon-only"
            disabled={busy}
            aria-label="Account options"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <MoreVertical size={17} />
          </button>

          {menuOpen && (
            <div className="rd-account-dropdown">

              {active ? (
                <button
                  className="danger"
                  onClick={() =>
                    runAction(
                      deactivateEmployee,
                      `Deactivate ${employee.full_name}?`
                    )
                  }
                >
                  <UserX size={16} />
                  Deactivate Account
                </button>
              ) : (
                <button
                  className="success"
                  disabled={!linked}
                  onClick={() =>
                    runAction(
                      activateEmployee,
                      `Activate ${employee.full_name}?`
                    )
                  }
                >
                  <UserCheck size={16} />
                  Activate Account
                </button>
              )}

              <button
                disabled={!linked}
                onClick={() =>
                  runAction(
                    forceEmployeeLogout,
                    `Revoke sessions for ${employee.full_name}?`
                  )
                }
              >
                <LogOut size={16} />
                Force Logout
              </button>

              <button
                onClick={() => {
                  setMenuOpen(false);
                  onManage?.(employee);
                }}
              >
                <ShieldCheck size={16} />
                Manage Employee
              </button>

            </div>
          )}

        </div>

      </div>

      {busy && (
        <small className="rd-account-loading">
          Processing...
        </small>
      )}

      {error && (
        <small className="rd-account-error" role="alert">
          {error}
        </small>
      )}

    </div>
  );
}
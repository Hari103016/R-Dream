import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  Bell,
  CheckCheck,
  Trash2,
  Search,
  User,
  Settings,
  LogOut,
  ChevronDown,
  RefreshCw,
  X,
} from "lucide-react";

import { supabase } from "../services/supabase";

import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllRead,
  deleteNotification,
  clearNotifications,
  getNotificationClearPreview,
} from "../services/notificationService";

import { searchCustomers } from "../services/searchService";
import { useSuccessPopup } from "../context/SuccessPopupContext";

import "./Topbar.css";
import { useAccess, homePath } from "../context/AccessContext";

const NOTIFICATION_REFRESH_INTERVAL = 20000;
let notificationChannelSequence = 0;

function DeleteNotificationDialog({ target, busy, onClose, onConfirm }) {
  const dialogRef = useRef(null);
  const clearAll = target.kind === "all";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="rd-topbar-notice-dialog"
      role="alertdialog"
      aria-labelledby="rd-topbar-notice-title"
      aria-describedby="rd-topbar-notice-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <button type="button"
        className="rd-topbar-notice-close"
        aria-label="Close confirmation"
        disabled={busy}
        onClick={onClose}>
        <X size={20} />
      </button>

      <div className="rd-topbar-notice-emblem" aria-hidden="true">
        <Trash2 size={43} strokeWidth={1.7} />
      </div>

      <h2 id="rd-topbar-notice-title">
        {clearAll ? "Clear All Notifications?" : "Delete Notification?"}
      </h2>

      <p id="rd-topbar-notice-description">
        {clearAll
          ? `Permanently delete the ${target.count.toLocaleString("en-IN")} existing notifications (read and unread)? Newer notification IDs will be kept.`
          : `Permanently delete "${target.title || "this notification"}"?`}
        {" "}This cannot be undone.
      </p>

      <div className="rd-topbar-notice-dialog-actions">
        <button type="button" autoFocus disabled={busy}
          className="rd-topbar-notice-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="button" disabled={busy}
          className="rd-topbar-notice-confirm" onClick={onConfirm}>
          <Trash2 size={16} />
          {busy ? "Deleting..." : clearAll ? "Clear All" : "Delete Notification"}
        </button>
      </div>
    </dialog>
  );
}

export default function Topbar() {
  const access = useAccess();
  const owner = access?.is_owner === true;
  const navigate = useNavigate();
  const showSuccess = useSuccessPopup();
  const topbarRef = useRef(null);
  const searchRequest = useRef(0);

  /* ADMIN PROFILE */

  const [admin, setAdmin] = useState({
    full_name: "",
    role: "",
    avatar_url: "",
  });

  const [showProfile, setShowProfile] = useState(false);

  /* NOTIFICATIONS */

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showDropdown, setShowDropdown] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(true);
  const [notificationRefreshing, setNotificationRefreshing] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const notificationMounted = useRef(false);
  const notificationVersion = useRef(0);
  const notificationFetching = useRef(false);
  const notificationMutation = useRef(false);

  /* GLOBAL SEARCH */

  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const [searching, setSearching] = useState(false);

  /* INITIAL LOAD */

  useEffect(() => {
    if (owner) void loadAdmin();
  }, [owner]);

  /* CLOSE DROPDOWNS */

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        topbarRef.current &&
        !topbarRef.current.contains(event.target)
      ) {
        closeDropdowns();
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape" &&
          !document.querySelector(".rd-topbar-notice-dialog[open]")) {
        closeDropdowns();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  function closeDropdowns() {
    setShowProfile(false);
    setShowDropdown(false);
    setShowSearch(false);
  }

  /* LOAD ADMIN */

  async function loadAdmin() {
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) return;

      const { data, error } = await supabase
        .from("admin_profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (error) throw error;

      if (data) {
        setAdmin(data);
      }
    } catch (error) {
      console.error("Admin Load Error:", error);
    }
  }

  /* LOGOUT */

  async function logout() {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      navigate("/", {
        replace: true,
      });
    } catch (error) {
      console.error("Logout Error:", error);
      window.alert("Unable to logout. Please try again.");
    }
  }

  /* LOAD NOTIFICATIONS — global topbar inbox and exact unread count */

  const loadNotifications = useCallback(async () => {
    if (!notificationMounted.current) return;
    const version = ++notificationVersion.current;
    notificationFetching.current = true;
    setNotificationRefreshing(true);

    try {
      const [data, count] = await Promise.all([
        getNotifications(20),
        getUnreadCount(),
      ]);

      if (!notificationMounted.current ||
          version !== notificationVersion.current) return;

      setNotifications(data || []);
      setUnreadCount(Number(count || 0));
      setNotificationError("");
    } catch (error) {
      if (!notificationMounted.current ||
          version !== notificationVersion.current) return;

      console.error("Notifications Error:", error);
      setNotificationError(error.message || "Unable to load notifications.");
    } finally {
      if (notificationMounted.current &&
          version === notificationVersion.current) {
        notificationFetching.current = false;
        setNotificationLoading(false);
        setNotificationRefreshing(false);
      }
    }
  }, []);

  /* Keep the bell updated on every admin page, even if Realtime disconnects. */

  useEffect(() => {
    if (!owner) return;
    let active = true;
    notificationMounted.current = true;
    let channel = null;
    let scheduled;

    const queueRefresh = () => {
      if (!active) return;
      window.clearTimeout(scheduled);
      scheduled = window.setTimeout(() => {
        if (active) void loadNotifications();
      }, 200);
    };

    void loadNotifications();

    try {
      channel = supabase
        .channel("rd-topbar-notifications-" + Date.now() + "-" + (++notificationChannelSequence))
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications" },
          queueRefresh
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "notifications" },
          queueRefresh
        )
        .on(
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "notifications" },
          queueRefresh
        )
        .subscribe((status) => {
          if (active && status === "SUBSCRIBED") queueRefresh();
        });
    } catch (error) {
      // The periodic refresh remains available without Realtime.
      console.warn("Notification Realtime unavailable:", error);
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") queueRefresh();
    };

    const interval = window.setInterval(() => {
      if (active && !notificationFetching.current &&
          document.visibilityState === "visible" && navigator.onLine) {
        void loadNotifications();
      }
    }, NOTIFICATION_REFRESH_INTERVAL);

    window.addEventListener("focus", onVisible);
    window.addEventListener("online", queueRefresh);
    window.addEventListener("rd-notifications-changed", queueRefresh);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      notificationMounted.current = false;
      notificationVersion.current++;
      notificationFetching.current = false;
      window.clearInterval(interval);
      window.clearTimeout(scheduled);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", queueRefresh);
      window.removeEventListener("rd-notifications-changed", queueRefresh);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [loadNotifications, owner]);

  /* MARK SINGLE / ALL NOTIFICATIONS */

  async function handleMarkRead(id) {
    if (notificationMutation.current || deleteTarget) return;
    notificationMutation.current = true;
    setNotificationBusy(true);

    try {
      await markAsRead(id);
      window.dispatchEvent(new Event("rd-notifications-changed"));
      await loadNotifications();
    } catch (error) {
      if (notificationMounted.current) {
        showSuccess(error.message || "Unable to mark notification as read.", "error");
      }
    } finally {
      notificationMutation.current = false;
      if (notificationMounted.current) setNotificationBusy(false);
    }
  }

  async function handleMarkAllRead() {
    if (notificationMutation.current || deleteTarget) return;
    notificationMutation.current = true;
    setNotificationBusy(true);

    try {
      await markAllRead();
      window.dispatchEvent(new Event("rd-notifications-changed"));
      await loadNotifications();
    } catch (error) {
      if (notificationMounted.current) {
        showSuccess(error.message || "Unable to mark all notifications as read.", "error");
      }
    } finally {
      notificationMutation.current = false;
      if (notificationMounted.current) setNotificationBusy(false);
    }
  }

  /* CUSTOM DELETE CONFIRMATION */

  function requestDelete(item) {
    if (notificationMutation.current || deleteTarget) return;
    setDeleteTarget({ kind: "one", id: item.id, title: item.title });
  }

  async function handleClearAll() {
    if (notificationMutation.current || deleteTarget) return;
    notificationMutation.current = true;
    setNotificationBusy(true);

    try {
      const preview = await getNotificationClearPreview();

      if (!notificationMounted.current) return;
      if (!preview.count) {
        await loadNotifications();
        return;
      }
      setDeleteTarget({
        kind: "all",
        throughId: preview.throughId,
        count: preview.count,
      });
    } catch (error) {
      if (notificationMounted.current) {
        showSuccess(error.message || "Unable to prepare deletion.", "error");
      }
    } finally {
      notificationMutation.current = false;
      if (notificationMounted.current) setNotificationBusy(false);
    }
  }

  function closeDeleteDialog() {
    if (!notificationMutation.current) setDeleteTarget(null);
  }

  async function confirmDelete() {
    if (!deleteTarget || notificationMutation.current) return;
    const target = deleteTarget;
    notificationMutation.current = true;
    setNotificationBusy(true);

    try {
      const count = target.kind === "all"
        ? await clearNotifications(target.throughId)
        : await deleteNotification(target.id);

      if (!count) {
        throw new Error("No notifications were deleted. They may already have been removed.");
      }

      window.dispatchEvent(new Event("rd-notifications-changed"));

      if (!notificationMounted.current) return;

      setDeleteTarget(null);
      showSuccess(
        target.kind === "all"
          ? `${count} Notification${count === 1 ? "" : "s"} Deleted Successfully!`
          : "Notification Deleted Successfully!",
        "delete"
      );
      await loadNotifications();
    } catch (error) {
      if (notificationMounted.current) {
        setDeleteTarget(null);
        showSuccess(error.message || "Unable to delete notifications.", "error");
        void loadNotifications();
      }
    } finally {
      notificationMutation.current = false;
      if (notificationMounted.current) setNotificationBusy(false);
    }
  }

  /* GLOBAL SEARCH */

  async function handleSearch(value) {
    setSearch(value);
    setShowProfile(false);
    setShowDropdown(false);

    const requestId = ++searchRequest.current;

    if (!value.trim()) {
      setResults([]);
      setShowSearch(false);
      setSearching(false);
      return;
    }

    setShowSearch(true);
    setSearching(true);

    try {
      const data = await searchCustomers(value);

      if (requestId === searchRequest.current) {
        setResults(data || []);
      }
    } catch (error) {
      console.error("Global Search Error:", error);

      if (requestId === searchRequest.current) {
        setResults([]);
      }
    } finally {
      if (requestId === searchRequest.current) {
        setSearching(false);
      }
    }
  }

  /* OPEN SEARCH RESULT */

  function openSearchResult(item) {
    searchRequest.current++;

    setSearch("");
    setResults([]);
    setSearching(false);
    closeDropdowns();

    if (!item) return;

    if (item.result_type === "customer") {
      navigate(`/customer/${item.id}`);
      return;
    }

    if (item.result_type === "plot") {
      navigate("/plots", {
        state: {
          searchPlot: item.plot_no,
        },
      });
      return;
    }

    if (item.result_type === "payment") {
      if (item.customer_id) {
        navigate(`/customer/${item.customer_id}`);
      } else {
        navigate("/payments");
      }
      return;
    }

    if (item.result_type === "venture") {
      navigate("/dashboard", {
        state: {
          ventureId: item.id,
        },
      });
      return;
    }

    navigate("/dashboard");
  }

  function getResultTypeLabel(type) {
    const labels = {
      customer: "Customer",
      plot: "Plot",
      payment: "Payment",
      venture: "Venture",
    };

    return labels[type] || "Result";
  }

  /* ADMIN INITIALS */

  const profile = owner ? admin : { full_name: access?.full_name || "Employee", role: access?.role || "Employee", avatar_url: "" };
  const initials = (profile.full_name || (owner ? "Admin" : "Employee"))
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name.charAt(0).toUpperCase())
    .join("");

  return (
    <div className="topbar" ref={topbarRef}>

      {/* COMPANY LOGO AND BRAND */}

      <div className="topbar-left">
        <Link
          to={homePath(access)}
          className="rd-topbar-brand"
          aria-label="R Dream Infra Developers"
          onClick={closeDropdowns}
        >
          <img
            src="/images/rdream-logo.png"
            alt="R Dream Logo"
            className="rd-brand-logo"
          />

          <div className="rd-brand-divider" aria-hidden="true" />
          <div className="rd-brand-text">
            <strong className="rd-brand-name">DREAM</strong>
            <div className="rd-brand-subtitle">
              <span>INFRA DEVELOPERS</span>
            </div>
            <div className="rd-brand-shine" aria-hidden="true" />
          </div>
        </Link>
      </div>

      <div className="topbar-right">

        {/* GLOBAL SEARCH */}

        {owner && <div className="search-box">
          <Search size={19} />

          <input
            type="text"
            aria-label="Global search"
            placeholder="Search customers, plots, payments, ventures..."
            value={search}
            autoComplete="off"
            onChange={(event) =>
              handleSearch(event.target.value)
            }
            onFocus={() => {
              setShowProfile(false);
              setShowDropdown(false);

              if (search.trim()) {
                setShowSearch(true);
              }
            }}
          />

          {showSearch && (
            <div className="search-dropdown">

              {searching ? (
                <div className="search-empty">
                  Searching...
                </div>
              ) : results.length === 0 ? (
                <div className="search-empty">
                  No Results Found
                </div>
              ) : (
                results.map((item, index) => {
                  const type = item.result_type;

                  return (
                    <button
                      type="button"
                      key={`${type}-${item.id}-${index}`}
                      className="search-item"
                      onClick={() => openSearchResult(item)}
                    >

                      {/* CUSTOMER */}

                      {type === "customer" && (
                        <>
                          <div className="search-name">
                            {item.name || "Unknown Customer"}
                          </div>

                          <div className="search-info">
                            <span>
                              Plot: {item.plot_no || "-"}
                            </span>

                            <span>
                              Mobile: {item.mobile || "-"}
                            </span>
                          </div>
                        </>
                      )}

                      {/* PLOT */}

                      {type === "plot" && (
                        <>
                          <div className="search-name">
                            Plot {item.plot_no || "-"}
                          </div>

                          <div className="search-info">
                            <span>
                              {item.plot_size
                                ? `${item.plot_size} Sq.Yds`
                                : "Size -"}
                            </span>

                            <span>
                              Facing: {item.facing || "-"}
                            </span>
                          </div>
                        </>
                      )}

                      {/* PAYMENT */}

                      {type === "payment" && (
                        <>
                          <div className="search-name">
                            Payment
                          </div>

                          <div className="search-info">
                            <span>
                              ₹
                              {Number(
                                item.amount || 0
                              ).toLocaleString("en-IN")}
                            </span>

                            <span>
                              {item.payment_date
                                ? new Date(
                                    item.payment_date
                                  ).toLocaleDateString("en-IN")
                                : "-"}
                            </span>
                          </div>
                        </>
                      )}

                      {/* VENTURE */}

                      {type === "venture" && (
                        <>
                          <div className="search-name">
                            {item.venture_name || "Venture"}
                          </div>

                          <div className="search-info">
                            <span>
                              {item.village || "-"}
                            </span>

                            <span>
                              Phase: {item.phase_name || "-"}
                            </span>
                          </div>
                        </>
                      )}

                      <div className="search-status">
                        {getResultTypeLabel(type)}

                        {item.status
                          ? ` • ${item.status}`
                          : ""}
                      </div>

                    </button>
                  );
                })
              )}

            </div>
          )}
        </div>

        }
        {/* NOTIFICATIONS */}

        {owner && <div className="notification-wrapper">

          <button
            type="button"
            className="notification-btn"
            title="Notifications"
            aria-label="Notifications"
            aria-expanded={showDropdown}
            onClick={() => {
              if (!showDropdown) void loadNotifications();
              setShowDropdown(!showDropdown);
              setShowProfile(false);
              setShowSearch(false);
            }}
          >
            <Bell size={22} />

            {unreadCount > 0 && (
              <span className="notification-badge">
                {unreadCount}
              </span>
            )}
          </button>

          {showDropdown && (
            <div className="notification-dropdown">

              <div className="notification-header">
                <div>
                  <h3>Notifications</h3>
                  <span className="notification-unread-summary">
                    {unreadCount} unread
                  </span>
                </div>

                <div className="notification-actions">
                  <button
                    type="button"
                    onClick={loadNotifications}
                    disabled={notificationRefreshing}
                    title="Refresh notifications"
                    aria-label="Refresh notifications"
                  >
                    <RefreshCw size={17} className={notificationRefreshing ? "notification-refreshing" : ""} />
                  </button>

                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    disabled={notificationBusy || !!deleteTarget || unreadCount === 0}
                    title="Mark all as read"
                    aria-label="Mark all as read"
                  >
                    <CheckCheck size={17} />
                  </button>

                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="notification-clear-all"
                    disabled={notificationBusy || !!deleteTarget || notifications.length === 0}
                    title="Delete all notifications"
                    aria-label="Delete all notifications"
                  >
                    <Trash2 size={17} />
                  </button>

                </div>
              </div>

              {notificationError && (
                <p role="alert" className="notification-load-error">
                  {notificationError}
                </p>
              )}

              <div className="notification-list" aria-busy={notificationRefreshing}>
                {notificationLoading ? (
                  <div className="notification-empty">
                    <RefreshCw size={25} className="notification-refreshing" />
                    <span>Loading notifications...</span>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="notification-empty">
                    <Bell size={28} />
                    <span>{notificationError ? "Unable to load notifications" : "No Notifications"}</span>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <article
                      key={item.id}
                      className={`notification-item ${item.is_read === true ? "" : "unread"}`}
                    >
                      <button
                        type="button"
                        className="notification-item-content"
                        disabled={notificationBusy || !!deleteTarget}
                        onClick={() => {
                          if (item.is_read !== true) void handleMarkRead(item.id);
                        }}
                        title={item.is_read === true ? undefined : "Mark as read"}
                      >
                        <h4>{item.title}</h4>

                        <p>{item.message}</p>

                        <small>
                          {item.created_at && !Number.isNaN(new Date(item.created_at).getTime())
                            ? new Date(item.created_at).toLocaleString("en-IN", {
                                timeZone: "Asia/Kolkata",
                              })
                            : "Unknown time"}
                        </small>
                      </button>

                      <button
                        type="button"
                        className="notification-delete-one"
                        aria-label="Delete notification"
                        title="Delete notification"
                        disabled={notificationBusy || !!deleteTarget}
                        onClick={() => requestDelete(item)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </article>
                  ))
                )}
              </div>
            </div>
          )}

        </div>

        }
        {/* ADMIN PROFILE */}

        <div className="admin-wrapper">

          <button
            type="button"
            className="admin-profile"
            aria-label="Admin profile menu"
            aria-expanded={showProfile}
            onClick={() => {
              setShowProfile((previous) => !previous);
              setShowDropdown(false);
              setShowSearch(false);
            }}
          >

            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt="Admin"
                className="admin-avatar"
              />
            ) : (
              <span className="admin-avatar admin-initials">
                {initials}
              </span>
            )}

            <div className="admin-details">
              <h4>
                {profile.full_name || (owner ? "Administrator" : "Employee")}
              </h4>

              <span>
                {profile.role || (owner ? "Administrator" : "Employee")}
              </span>
            </div>

            <ChevronDown
              size={17}
              className={`admin-chevron ${
                showProfile ? "rotated" : ""
              }`}
            />

          </button>

          {showProfile && (
            <div className="admin-dropdown">

              <div className="admin-dropdown-heading">
                <strong>
                  {profile.full_name || (owner ? "Administrator" : "Employee")}
                </strong>

                <span>
                  {profile.role || (owner ? "Administrator" : "Employee")}
                </span>
              </div>

              {owner && <>
              <button
                type="button"
                className="dropdown-item"
                onClick={() => {
                  closeDropdowns();
                  navigate("/admin-profile");
                }}
              >
                <User size={18} />
                My Profile
              </button>

              <button
                type="button"
                className="dropdown-item"
                onClick={() => {
                  closeDropdowns();
                  navigate("/settings");
                }}
              >
                <Settings size={18} />
                Settings
              </button>

              <div className="admin-dropdown-divider" />
              </>}

              <button
                type="button"
                className="dropdown-item logout-item"
                onClick={logout}
              >
                <LogOut size={18} />
                Logout
              </button>

            </div>
          )}

        </div>

      </div>

      {owner && deleteTarget && (
        <DeleteNotificationDialog
          target={deleteTarget}
          busy={notificationBusy}
          onClose={closeDeleteDialog}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}

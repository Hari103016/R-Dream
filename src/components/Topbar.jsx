import { useEffect, useRef, useState } from "react";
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
} from "lucide-react";

import { supabase } from "../services/supabase";

import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllRead,
  clearNotifications,
} from "../services/notificationService";

import { searchCustomers } from "../services/searchService";

import "./Topbar.css";

export default function Topbar() {
  const navigate = useNavigate();
  const topbarRef = useRef(null);
  const searchRequest = useRef(0);

  /* ADMIN PROFILE */

  const [admin, setAdmin] = useState({
    full_name: "",
    role: "Administrator",
    avatar_url: "",
  });

  const [showProfile, setShowProfile] = useState(false);

  /* NOTIFICATIONS */

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showDropdown, setShowDropdown] = useState(false);

  /* GLOBAL SEARCH */

  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const [searching, setSearching] = useState(false);

  /* INITIAL LOAD */

  useEffect(() => {
    loadAdmin();
    loadNotifications();
  }, []);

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
      if (event.key === "Escape") {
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

  /* LOAD NOTIFICATIONS */

  async function loadNotifications() {
    try {
      const data = await getNotifications();
      const count = await getUnreadCount();

      setNotifications(data || []);
      setUnreadCount(Number(count || 0));
    } catch (error) {
      console.error("Notifications Error:", error);
    }
  }

  /* MARK ONE NOTIFICATION */

  async function handleMarkRead(id) {
    try {
      await markAsRead(id);
      await loadNotifications();
    } catch (error) {
      console.error("Mark Notification Error:", error);
    }
  }

  /* MARK ALL NOTIFICATIONS */

  async function handleMarkAllRead() {
    try {
      await markAllRead();
      await loadNotifications();
    } catch (error) {
      console.error("Mark All Notifications Error:", error);
    }
  }

  /* CLEAR NOTIFICATIONS */

  async function handleClearAll() {
    if (!window.confirm("Delete all notifications?")) {
      return;
    }

    try {
      await clearNotifications();
      await loadNotifications();
    } catch (error) {
      console.error("Clear Notifications Error:", error);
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

  const initials = (admin.full_name || "Admin")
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
          to="/dashboard"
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

        <div className="search-box">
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

        {/* NOTIFICATIONS */}

        <div className="notification-wrapper">

          <button
            type="button"
            className="notification-btn"
            title="Notifications"
            aria-label="Notifications"
            aria-expanded={showDropdown}
            onClick={() => {
              setShowDropdown((previous) => !previous);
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
                <h3>Notifications</h3>

                <div className="notification-actions">

                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    title="Mark all as read"
                    aria-label="Mark all as read"
                  >
                    <CheckCheck size={17} />
                  </button>

                  <button
                    type="button"
                    onClick={handleClearAll}
                    title="Delete all notifications"
                    aria-label="Delete all notifications"
                  >
                    <Trash2 size={17} />
                  </button>

                </div>
              </div>

              <div className="notification-list">

                {notifications.length === 0 ? (
                  <div className="notification-empty">
                    <Bell size={28} />
                    <span>No Notifications</span>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className={`notification-item ${
                        item.is_read ? "" : "unread"
                      }`}
                      onClick={() =>
                        handleMarkRead(item.id)
                      }
                    >
                      <h4>{item.title}</h4>

                      <p>{item.message}</p>

                      <small>
                        {item.created_at
                          ? new Date(
                              item.created_at
                            ).toLocaleString("en-IN")
                          : "Unknown time"}
                      </small>
                    </button>
                  ))
                )}

              </div>
            </div>
          )}

        </div>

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

            {admin.avatar_url ? (
              <img
                src={admin.avatar_url}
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
                {admin.full_name || "Administrator"}
              </h4>

              <span>
                {admin.role || "Administrator"}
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
                  {admin.full_name || "Administrator"}
                </strong>

                <span>
                  {admin.role || "Administrator"}
                </span>
              </div>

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
    </div>
  );
}
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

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


function Topbar() {
  const navigate = useNavigate();
  const location = useLocation();


  /* =========================================================
     PAGE TITLE
     ========================================================= */

  function getPageTitle(pathname) {
    const path = pathname.replace(/\/+$/, "") || "/";

    /* Dashboard */
    if (path === "/" || path === "/dashboard") {
      return "Dashboard";
    }

    /* Customers */
    if (path === "/customers") {
      return "Customers";
    }

    /* Customer Details */
    if (path.startsWith("/customer/")) {
      return "Customer Details";
    }

    /* Plots */
    if (path === "/plots") {
      return "Plots";
    }

    /* Layout Map */
    if (
      path === "/layout-map" ||
      path === "/layoutmap" ||
      path === "/map"
    ) {
      return "Layout Map";
    }

    /* Bookings */
    if (path === "/bookings") {
      return "Bookings";
    }

    /* Book Plot */
    if (path.startsWith("/book/")) {
      return "Book Plot";
    }

    /* Payments */
    if (path === "/payments") {
      return "Payments";
    }

    /* Add Payment */
    if (path.startsWith("/add-payment/")) {
      return "Add Payment";
    }

    /* Receipt */
    if (path === "/receipt") {
      return "Receipt";
    }

    /* Site Visits */
    if (path === "/site-visits") {
      return "Site Visits";
    }

    /* Follow-ups */
    if (path === "/follow-ups") {
      return "Follow-ups";
    }

    /* Documents */
    if (path === "/documents") {
      return "Documents";
    }

    /* Backup & Export */
    if (path === "/backup-export") {
      return "Backup & Export";
    }

    /* Reports */
    if (path === "/reports") {
      return "Reports";
    }

    /* Admin Profile */
    if (
      path === "/admin-profile" ||
      path === "/profile"
    ) {
      return "Admin Profile";
    }

    /* Settings */
    if (path === "/settings") {
      return "Settings";
    }

    return "Dashboard";
  }


  const pageTitle = getPageTitle(location.pathname);


  /* =========================================================
     ADMIN PROFILE
     ========================================================= */

  const [admin, setAdmin] = useState({
    full_name: "",
    role: "Administrator",
    avatar_url: "",
  });

  const [showProfile, setShowProfile] = useState(false);


  /* =========================================================
     NOTIFICATIONS
     ========================================================= */

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showDropdown, setShowDropdown] = useState(false);


  /* =========================================================
     GLOBAL SEARCH
     ========================================================= */

  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);


  /* =========================================================
     INITIAL LOAD
     ========================================================= */

  useEffect(() => {
    loadNotifications();
    loadAdmin();
  }, []);


  /* =========================================================
     LOAD ADMIN
     ========================================================= */

  async function loadAdmin() {
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        console.error(
          "Admin Auth Error:",
          userError
        );

        return;
      }

      if (!user) {
        return;
      }

      const {
        data,
        error,
      } = await supabase
        .from("admin_profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (error) {
        console.error(
          "Admin Profile Error:",
          error
        );

        return;
      }

      if (data) {
        setAdmin(data);
      }
    } catch (error) {
      console.error(
        "Admin Load Error:",
        error
      );
    }
  }


  /* =========================================================
     LOGOUT
     ========================================================= */

  async function logout() {
    try {
      await supabase.auth.signOut();

      navigate("/", {
        replace: true,
      });
    } catch (error) {
      console.error(
        "Logout Error:",
        error
      );
    }
  }


  /* =========================================================
     NOTIFICATIONS
     ========================================================= */

  async function loadNotifications() {
    try {
      const data = await getNotifications();

      const count = await getUnreadCount();

      setNotifications(data || []);

      setUnreadCount(
        Number(count || 0)
      );
    } catch (error) {
      console.error(
        "Notifications Error:",
        error
      );
    }
  }


  /* =========================================================
     MARK ONE NOTIFICATION AS READ
     ========================================================= */

  async function handleMarkRead(id) {
    try {
      await markAsRead(id);

      await loadNotifications();
    } catch (error) {
      console.error(
        "Mark Notification Error:",
        error
      );
    }
  }


  /* =========================================================
     MARK ALL NOTIFICATIONS AS READ
     ========================================================= */

  async function handleMarkAllRead() {
    try {
      await markAllRead();

      await loadNotifications();
    } catch (error) {
      console.error(
        "Mark All Notifications Error:",
        error
      );
    }
  }


  /* =========================================================
     CLEAR ALL NOTIFICATIONS
     ========================================================= */

  async function handleClearAll() {
    if (
      !window.confirm(
        "Delete all notifications?"
      )
    ) {
      return;
    }

    try {
      await clearNotifications();

      await loadNotifications();
    } catch (error) {
      console.error(
        "Clear Notifications Error:",
        error
      );
    }
  }


  /* =========================================================
     GLOBAL SEARCH
     ========================================================= */

  async function handleSearch(value) {
    setSearch(value);

    if (value.trim() === "") {
      setResults([]);
      setShowSearch(false);
      return;
    }

    try {
      const data = await searchCustomers(
        value
      );

      setResults(data || []);

      /*
       * Keep the dropdown open even when
       * there are no results.
       */

      setShowSearch(true);
    } catch (error) {
      console.error(
        "Global Search Error:",
        error
      );

      setResults([]);
      setShowSearch(true);
    }
  }


  /* =========================================================
     OPEN SEARCH RESULT
     ========================================================= */

  function openSearchResult(item) {
    setSearch("");
    setResults([]);
    setShowSearch(false);

    if (!item) {
      return;
    }


    /* CUSTOMER */

    if (item.result_type === "customer") {
      navigate(
        `/customer/${item.id}`
      );

      return;
    }


    /* PLOT */

    if (item.result_type === "plot") {
      navigate("/plots", {
        state: {
          searchPlot: item.plot_no,
        },
      });

      return;
    }


    /* PAYMENT */

    if (item.result_type === "payment") {
      if (item.customer_id) {
        navigate(
          `/customer/${item.customer_id}`
        );
      } else {
        navigate("/payments");
      }

      return;
    }


    /* VENTURE */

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


  /* =========================================================
     RESULT TYPE LABEL
     ========================================================= */

  function getResultTypeLabel(type) {
    if (type === "customer") {
      return "Customer";
    }

    if (type === "plot") {
      return "Plot";
    }

    if (type === "payment") {
      return "Payment";
    }

    if (type === "venture") {
      return "Venture";
    }

    return "Result";
  }


  /* =========================================================
     RENDER
     ========================================================= */

  return (
    <div className="topbar">

      {/* =====================================================
          LEFT
          ===================================================== */}

      <div className="topbar-left">
        <h2>{pageTitle}</h2>
      </div>


      {/* =====================================================
          RIGHT
          ===================================================== */}

      <div className="topbar-right">


        {/* ===================================================
            GLOBAL SEARCH
            =================================================== */}

        <div className="search-box">

          <Search size={18} />

          <input
            type="text"
            placeholder="Search customers, plots, payments, ventures..."
            value={search}
            autoComplete="off"
            onChange={(event) =>
              handleSearch(
                event.target.value
              )
            }
            onFocus={() => {
              if (
                search.trim() !== ""
              ) {
                setShowSearch(true);
              }
            }}
          />


          {/* SEARCH DROPDOWN */}

          {showSearch && (
            <div className="search-dropdown">

              {results.length === 0 ? (

                <div className="search-empty">
                  No Results Found
                </div>

              ) : (

                results.map(
                  (item, index) => {

                    const type =
                      item.result_type;

                    return (
                      <div
                        key={`${type}-${item.id}-${index}`}
                        className="search-item"
                        onClick={() =>
                          openSearchResult(
                            item
                          )
                        }
                      >

                        {/* =================================
                            CUSTOMER RESULT
                            ================================= */}

                        {type === "customer" && (
                          <>
                            <div className="search-name">
                              {item.name ||
                                "Unknown Customer"}
                            </div>

                            <div className="search-info">

                              <span>
                                🏡 Plot :{" "}
                                <strong>
                                  {item.plot_no ||
                                    "-"}
                                </strong>
                              </span>

                              <span>
                                📞{" "}
                                {item.mobile ||
                                  "-"}
                              </span>

                            </div>

                            <div className="search-status">
                              {getResultTypeLabel(
                                type
                              )}

                              {item.status
                                ? ` • ${item.status}`
                                : ""}
                            </div>
                          </>
                        )}


                        {/* =================================
                            PLOT RESULT
                            ================================= */}

                        {type === "plot" && (
                          <>
                            <div className="search-name">
                              Plot{" "}
                              {item.plot_no ||
                                "-"}
                            </div>

                            <div className="search-info">

                              <span>
                                📐{" "}
                                {item.plot_size
                                  ? `${item.plot_size} Sq.Yds`
                                  : "Size -"}
                              </span>

                              <span>
                                🧭{" "}
                                {item.facing ||
                                  "-"}
                              </span>

                            </div>

                            <div className="search-status">
                              {getResultTypeLabel(
                                type
                              )}

                              {item.status
                                ? ` • ${item.status}`
                                : ""}
                            </div>
                          </>
                        )}


                        {/* =================================
                            PAYMENT RESULT
                            ================================= */}

                        {type === "payment" && (
                          <>
                            <div className="search-name">
                              Payment
                            </div>

                            <div className="search-info">

                              <span>
                                💰 ₹
                                {Number(
                                  item.amount ||
                                    0
                                ).toLocaleString(
                                  "en-IN"
                                )}
                              </span>

                              <span>
                                📅{" "}
                                {item.payment_date
                                  ? new Date(
                                      item.payment_date
                                    ).toLocaleDateString(
                                      "en-IN"
                                    )
                                  : "-"}
                              </span>

                            </div>

                            <div className="search-status">
                              Payment
                            </div>
                          </>
                        )}


                        {/* =================================
                            VENTURE RESULT
                            ================================= */}

                        {type === "venture" && (
                          <>
                            <div className="search-name">
                              {item.venture_name ||
                                "Venture"}
                            </div>

                            <div className="search-info">

                              <span>
                                📍{" "}
                                {item.village ||
                                  "-"}
                              </span>

                              <span>
                                Phase:{" "}
                                {item.phase_name ||
                                  "-"}
                              </span>

                            </div>

                            <div className="search-status">
                              Venture
                            </div>
                          </>
                        )}

                      </div>
                    );
                  }
                )
              )}

            </div>
          )}

        </div>


        {/* ===================================================
            NOTIFICATIONS
            =================================================== */}

        <div className="notification-wrapper">

          <button
            type="button"
            className="notification-btn"
            onClick={() =>
              setShowDropdown(
                !showDropdown
              )
            }
            title="Notifications"
          >

            <Bell size={22} />

            {unreadCount > 0 && (
              <span className="notification-badge">
                {unreadCount}
              </span>
            )}

          </button>


          {/* NOTIFICATION DROPDOWN */}

          {showDropdown && (
            <div className="notification-dropdown">

              <div className="notification-header">

                <h3>
                  Notifications
                </h3>

                <div className="notification-actions">

                  <button
                    type="button"
                    onClick={
                      handleMarkAllRead
                    }
                    title="Mark all as read"
                  >
                    <CheckCheck
                      size={16}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={
                      handleClearAll
                    }
                    title="Delete all notifications"
                  >
                    <Trash2
                      size={16}
                    />
                  </button>

                </div>

              </div>


              <div className="notification-list">

                {notifications.length === 0 ? (

                  <div className="notification-empty">
                    No Notifications
                  </div>

                ) : (

                  notifications.map(
                    (item) => (

                      <div
                        key={item.id}
                        className={`notification-item ${
                          item.is_read
                            ? ""
                            : "unread"
                        }`}
                        onClick={() =>
                          handleMarkRead(
                            item.id
                          )
                        }
                      >

                        <h4>
                          {item.title}
                        </h4>

                        <p>
                          {item.message}
                        </p>

                        <small>
                          {item.created_at
                            ? new Date(
                                item.created_at
                              ).toLocaleString(
                                "en-IN"
                              )
                            : "Unknown time"}
                        </small>

                      </div>

                    )
                  )
                )}

              </div>

            </div>
          )}

        </div>


        {/* ===================================================
            ADMIN PROFILE
            =================================================== */}

        <div className="admin-wrapper">

          <div
            className="admin-profile"
            onClick={() =>
              setShowProfile(
                !showProfile
              )
            }
          >

            <img
              src={
                admin.avatar_url ||
                "https://ui-avatars.com/api/?name=Admin"
              }
              alt="Admin"
              className="admin-avatar"
            />

            <div className="admin-details">

              <h4>
                {admin.full_name ||
                  "Administrator"}
              </h4>

              <span>
                {admin.role ||
                  "Administrator"}
              </span>

            </div>

            <ChevronDown size={18} />

          </div>


          {/* ADMIN DROPDOWN */}

          {showProfile && (
            <div className="admin-dropdown">

              <div
                className="dropdown-item"
                onClick={() => {
                  setShowProfile(
                    false
                  );

                  navigate(
                    "/admin-profile"
                  );
                }}
              >
                <User size={18} />
                My Profile
              </div>


              <div
                className="dropdown-item"
                onClick={() => {
                  setShowProfile(
                    false
                  );

                  navigate(
                    "/settings"
                  );
                }}
              >
                <Settings
                  size={18}
                />
                Settings
              </div>


              <div
                className="dropdown-item logout-item"
                onClick={logout}
              >
                <LogOut size={18} />
                Logout
              </div>

            </div>
          )}

        </div>

      </div>

    </div>
  );
}


export default Topbar;
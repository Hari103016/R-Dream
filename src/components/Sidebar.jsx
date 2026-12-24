
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import {
  LayoutDashboard,
  Users,
  MapPinned,
  CalendarDays,
  CreditCard,
  MapPin,
  BellRing,
  FolderOpen,
  Download,
  CheckCircle2,
  Trash2,
  Target,
  ChevronDown,
  Menu,
  X,
  BarChart3,
  ClipboardList,
  Globe,
} from "lucide-react";

import { supabase } from "../services/supabase";
import { getPendingBookingRequestCount } from "../services/bookingRequestService";
import "./Sidebar.css";
import { useAccess, canOpen } from "../context/AccessContext";

/* MAIN NAVIGATION */

const menuItems = [
  {
    name: "Dashboard",
    icon: LayoutDashboard,
    path: "/dashboard",
  },
  {
    name: "Leads",
    icon: Target,
    path: "/leads",
  },
  {
    name: "Customers",
    icon: Users,
    path: "/customers",
  },
  {
    name: "Plots",
    icon: MapPinned,
    path: "/plots",
  },
  {
    name: "Layout Map",
    icon: MapPin,
    path: "/layout-map",
  },
  {
    name: "Bookings",
    icon: CalendarDays,
    path: "/bookings",
    dropdown: true,
  },
  {
    name: "Payments",
    icon: CreditCard,
    path: "/payments",
  },
  {
    name: "Site Visits",
    icon: MapPin,
    path: "/site-visits",
  },
];

/* BOOKING MANAGEMENT */

const bookingItems = [
  {
    name: "All Bookings",
    icon: CalendarDays,
    path: "/bookings",
  },
  {
    name: "Booking Requests",
    icon: ClipboardList,
    path: "/booking-requests",
  },
];

/* MANAGEMENT OPTIONS */

const moreItems = [
  { name: "Website Management", icon: Globe, path: "/website-management" },
  {
    name: "Registration Completed",
    icon: CheckCircle2,
    path: "/registration-completed",
  },
  {
    name: "Follow-ups",
    icon: BellRing,
    path: "/follow-ups",
  },
  {
    name: "Documents",
    icon: FolderOpen,
    path: "/documents",
  },
  {
    name: "Reports & Analytics",
    icon: BarChart3,
    path: "/reports",
  },
];

/* SYSTEM MANAGEMENT */

const systemItems = [
  {
    name: "Staff Management",
    icon: Users,
    path: "/staff-management",
  },
  {
    name: "Backup & Export",
    icon: Download,
    path: "/backup-export",
  },
  {
    name: "Recycle Bin",
    icon: Trash2,
    path: "/recycle-bin",
  },
];

export default function Sidebar() {
  const access = useAccess();
  const owner = access?.is_owner === true;
  const visibleBookingItems = bookingItems.filter(item => canOpen(access, item.path));
  const visibleMenuItems = menuItems.filter(item => item.dropdown ? visibleBookingItems.length > 0 : canOpen(access, item.path));
  const visibleMoreItems = moreItems.filter(item => canOpen(access, item.path));
  const visibleSystemItems = systemItems.filter(item => canOpen(access, item.path));
  const location = useLocation();
  const navigationRef = useRef(null);

  const [showMore, setShowMore] = useState(false);
  const [showBookings, setShowBookings] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingSiteVisits, setPendingSiteVisits] = useState(null);
  const [pendingBookings, setPendingBookings] = useState(null);

  /* PENDING SITE VISIT REQUEST COUNT */
  useEffect(() => {
    if (!owner) return;
    let disposed = false;
    let sequence = 0;

    async function refreshSiteVisitCount() {
      const current = ++sequence;
      try {
        const { count, error } = await supabase
          .from("site_visit_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending");

        if (disposed || current !== sequence) return;
        if (error) throw error;
        setPendingSiteVisits(count ?? 0);
      } catch (error) {
        if (!disposed && current === sequence) {
          console.warn("Site visit counter:", error.message);
        }
      }
    }

    function refreshIfVisible() {
      if (document.visibilityState === "visible") {
        void refreshSiteVisitCount();
      }
    }

    void refreshSiteVisitCount();

    const channel = supabase
      .channel("rd-site-visits-badge-" + crypto.randomUUID())
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "type=eq.site_visit",
      }, refreshIfVisible)
      .subscribe(status => {
        if (status === "SUBSCRIBED") refreshIfVisible();
      });

    // Covers changes from other browsers and missed realtime messages.
    const timer = window.setInterval(refreshIfVisible, 15000);
    window.addEventListener("rd-site-visits-changed", refreshSiteVisitCount);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("rd-site-visits-changed", refreshSiteVisitCount);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      void supabase.removeChannel(channel);
    };
  }, [owner]);

  /* PENDING BOOKING REQUEST COUNT */
  useEffect(() => {
    if (!owner) return;
    let disposed = false;
    let sequence = 0;

    async function refreshBookingCount() {
      const current = ++sequence;
      try {
        const count = await getPendingBookingRequestCount();
        if (!disposed && current === sequence) setPendingBookings(count);
      } catch (error) {
        if (!disposed && current === sequence) {
          console.warn("Booking request counter:", error.message);
        }
      }
    }

    function refreshIfVisible() {
      if (document.visibilityState === "visible") void refreshBookingCount();
    }

    void refreshBookingCount();

    const channel = supabase
      .channel("rd-booking-requests-badge-" + crypto.randomUUID())
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "type=eq.booking",
      }, refreshIfVisible)
      .subscribe(status => {
        if (status === "SUBSCRIBED") refreshIfVisible();
      });

    const timer = window.setInterval(refreshIfVisible, 15000);
    window.addEventListener("rd-booking-requests-changed", refreshBookingCount);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("rd-booking-requests-changed", refreshBookingCount);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      void supabase.removeChannel(channel);
    };
  }, [owner]);

  /* CLOSE ALL MENUS */

  function closeMenus() {
    setShowMore(false);
    setShowBookings(false);
    setMobileOpen(false);
  }

  /* CLOSE MENU ON PAGE CHANGE */

  useEffect(() => {
    closeMenus();
  }, [location.pathname]);

  /* CLOSE ON OUTSIDE CLICK */

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape") {
        closeMenus();
      }
    }

    function handleOutsideClick(event) {
      if (
        navigationRef.current &&
        !navigationRef.current.contains(event.target)
      ) {
        closeMenus();
      }
    }

    document.addEventListener(
      "keydown",
      handleEscape
    );

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleEscape
      );

      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );
    };
  }, []);

  /* ACTIVE PAGE */

  function isActive(path) {
    return (
      location.pathname === path ||
      location.pathname.startsWith(`${path}/`) ||
      (
        path === "/customers" &&
        (
          location.pathname.startsWith("/customer/") ||
          location.pathname.startsWith("/edit-customer/")
        )
      ) ||
      (
        path === "/bookings" &&
        location.pathname.startsWith("/book/")
      ) ||
      (
        path === "/payments" &&
        (
          location.pathname.startsWith("/add-payment/") ||
          location.pathname === "/receipt"
        )
      )
    );
  }

  const bookingActive = visibleBookingItems.some(
    (item) => isActive(item.path)
  );

  const dropdownItems = [
    ...visibleMoreItems,
    ...visibleSystemItems,
  ];

  const allItems = [
    ...visibleBookingItems,
    ...visibleMenuItems.filter(
      (item) => !item.dropdown
    ),
    ...dropdownItems,
  ];

  const currentPage = allItems.find(
    (item) => isActive(item.path)
  );

  const currentPageName =
    currentPage?.name ||
    (
      location.pathname === "/admin-profile"
        ? "Admin Profile"
        : location.pathname === "/settings"
        ? "Settings"
        : "Admin Workspace"
    );

  function renderBookingBadge() {
    if (!owner || !(pendingBookings > 0)) return null;
    return (
      <span
        aria-label={`${pendingBookings} pending booking requests`}
        title={`${pendingBookings} pending booking requests`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          minWidth: 21,
          height: 21,
          padding: "0 6px",
          borderRadius: 999,
          background: "#dc2626",
          color: "#fff",
          fontSize: 11,
          fontWeight: 800,
          lineHeight: 1,
          fontVariantNumeric: "tabular-nums",
          boxSizing: "border-box",
        }}
      >
        {pendingBookings}
      </span>
    );
  }

  /* RENDER NAVIGATION LINK */

  function renderLink(item) {
    const Icon = item.icon;
    const active = isActive(item.path);

    return (
      <Link
        key={item.path}
        to={item.path}
        className={`rd-admin-nav-link ${
          active ? "active" : ""
        }`}
        aria-current={active ? "page" : undefined}
        onClick={closeMenus}
      >
        <Icon size={18} strokeWidth={1.9} />

        <span>{item.name}</span>
        {item.path === "/booking-requests" && renderBookingBadge()}
        {item.path === "/site-visits" && owner && pendingSiteVisits > 0 && (
          <span
            aria-label={`${pendingSiteVisits} pending site visit requests`}
            title={`${pendingSiteVisits} pending site visit requests`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              minWidth: 21,
              height: 21,
              padding: "0 6px",
              borderRadius: 999,
              background: "#dc2626",
              color: "#fff",
              fontSize: 11,
              fontWeight: 800,
              lineHeight: 1,
              fontVariantNumeric: "tabular-nums",
              boxSizing: "border-box",
            }}
          >
            {pendingSiteVisits}
          </span>
        )}
      </Link>
    );
  }

  /* DESKTOP BOOKING DROPDOWN */

  function renderBookingDropdown() {
    return (
      <div
        className="rd-admin-booking-wrapper"
        key="booking-dropdown"
      >
        <button
          type="button"
          className={`rd-admin-nav-link rd-admin-booking-btn ${
            bookingActive ? "active" : ""
          }`}
          aria-expanded={showBookings}
          aria-controls="rd-booking-menu"
          onClick={() => {
            setShowMore(false);

            setShowBookings(
              (previous) => !previous
            );
          }}
        >
          <CalendarDays
            size={18}
            strokeWidth={1.9}
          />

          <span>Bookings</span>
          {renderBookingBadge()}

          <ChevronDown
            size={13}
            className={
              showBookings
                ? "rd-booking-chevron rotated"
                : "rd-booking-chevron"
            }
          />
        </button>

        {showBookings && (
          <div
            className="rd-admin-booking-dropdown"
            id="rd-booking-menu"
          >
            <div className="rd-admin-dropdown-label">
              BOOKING MANAGEMENT
            </div>

            {visibleBookingItems.map(renderLink)}
          </div>
        )}
      </div>
    );
  }

  return (
    <header
      className="rd-admin-navigation"
      ref={navigationRef}
    >
      <div className="rd-admin-nav-inner">

        {/* DESKTOP NAVIGATION */}

        <nav
          className="rd-admin-desktop-nav"
          aria-label="Main navigation"
        >
          {visibleMenuItems.map((item) =>
            item.dropdown
              ? renderBookingDropdown()
              : renderLink(item)
          )}

          {/* MORE MENU */}

          {dropdownItems.length > 0 && <div className="rd-admin-more-wrapper">
            <button
              type="button"
              className={`rd-admin-nav-link rd-admin-more-btn ${
                dropdownItems.some(
                  (item) => isActive(item.path)
                )
                  ? "active"
                  : ""
              }`}
              aria-expanded={showMore}
              aria-controls="rd-more-menu"
              onClick={() => {
                setShowBookings(false);

                setShowMore(
                  (previous) => !previous
                );
              }}
            >
              <span>More</span>

              <ChevronDown
                size={16}
                className={
                  showMore ? "rotated" : ""
                }
              />
            </button>

            {showMore && (
              <div
                className="rd-admin-more-dropdown"
                id="rd-more-menu"
              >
                <div className="rd-admin-dropdown-label">
                  MANAGEMENT
                </div>

                {visibleMoreItems.map(renderLink)}

                <div className="rd-admin-dropdown-divider" />

                <div className="rd-admin-dropdown-label">
                  SYSTEM MANAGEMENT
                </div>

                {visibleSystemItems.map(renderLink)}
              </div>
            )}
          </div>}
        </nav>

        {/* MOBILE CURRENT PAGE */}

        <div className="rd-admin-mobile-title">
          {currentPageName}
        </div>

        {/* MOBILE MENU BUTTON */}

        <button
          type="button"
          className="rd-admin-mobile-toggle"
          aria-label={
            mobileOpen
              ? "Close navigation"
              : "Open navigation"
          }
          aria-expanded={mobileOpen}
          aria-controls="rd-mobile-menu"
          onClick={() => {
            setShowMore(false);
            setShowBookings(false);

            setMobileOpen(
              (previous) => !previous
            );
          }}
        >
          {mobileOpen ? (
            <X size={20} />
          ) : (
            <Menu size={20} />
          )}

          <span>
            {mobileOpen ? "Close" : "Menu"}
          </span>
        </button>
      </div>

      {/* MOBILE NAVIGATION */}

      {mobileOpen && (
        <nav
          id="rd-mobile-menu"
          className="rd-admin-mobile-nav"
          aria-label="Mobile navigation"
        >
          <div className="rd-admin-mobile-section">
            MAIN NAVIGATION
          </div>

          {visibleMenuItems
            .filter((item) => !item.dropdown)
            .map(renderLink)}

          <div className="rd-admin-mobile-section">
            BOOKING MANAGEMENT
          </div>

          {visibleBookingItems.map(renderLink)}

          <div className="rd-admin-mobile-section">
            MANAGEMENT
          </div>

          {visibleMoreItems.map(renderLink)}

          <div className="rd-admin-mobile-section">
            SYSTEM MANAGEMENT
          </div>

          {visibleSystemItems.map(renderLink)}
        </nav>
      )}
    </header>
  );
}

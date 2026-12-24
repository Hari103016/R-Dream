import { useEffect, useState } from "react";

import {
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { supabase } from "./services/supabase";

// Components
import Topbar from "./components/Topbar";
import Sidebar from "./components/Sidebar";
import PublishPopup from "./components/PublishPopup";

// Main pages
import Login, { ResetPassword } from "./pages/Login";
import { AccessContext, canOpen, homePath } from "./context/AccessContext";
import Dashboard from "./pages/Dashboard";
import LeadManagement from "./pages/LeadManagement";
import Customers from "./pages/Customers";
import CustomerDetails from "./pages/CustomerDetails";
import EditCustomer from "./pages/EditCustomer";
import AddPayment from "./pages/AddPayment";
import ReceiptPage from "./pages/ReceiptPage";
import Plots from "./pages/Plots";
import LayoutMap from "./pages/LayoutMap";
import BookPlot from "./pages/BookPlot";
import Bookings from "./pages/Bookings";
import BookingRequests from "./pages/BookingRequests";
import Payments from "./pages/Payments";
import SiteVisits from "./pages/SiteVisits";
import RegistrationCompleted from "./pages/RegistrationCompleted";
import FollowUps from "./pages/FollowUps";
import Documents from "./pages/Documents";
import ReportsAnalytics from "./pages/ReportsAnalytics";
import Reports from "./pages/Reports";
import BackupExport from "./pages/BackupExport";
import RecycleBin from "./pages/RecycleBin";
import AdminProfile from "./pages/AdminProfile";
import Settings from "./pages/Settings";
import StaffManagement from "./pages/StaffManagement";

// Website Management pages
import WebsiteManagement from "./pages/website/WebsiteManagement";
import HomePageManager from "./pages/website/HomePageManager";
import VenturesManager from "./pages/website/VenturesManager";
import SiteVisitSettings from "./pages/website/SiteVisitSettings";
import MediaGalleryManager from "./pages/website/MediaGalleryManager";
import ContactManager from "./pages/website/ContactManager";
import AboutUsManager from "./pages/website/AboutUsManager";
import OffersManager from "./pages/website/OffersManager";
import NavigationManager from "./pages/website/NavigationManager";
import GeneralSettings from "./pages/website/GeneralSettings";

// =============================================
// ALLOWED NOTIFICATION ROUTES
// =============================================

const notificationRoutes = [
  "/dashboard",
  "/booking-requests",
  "/site-visits",
  "/website-management/contact",
];

// =============================================
// WEBSITE MANAGEMENT LAYOUT
// =============================================

function WebsiteLayout() {
  return (
    <>
      <Topbar />
      <Sidebar />

      <div className="main-content">
        <Outlet />
      </div>
    </>
  );
}

// =============================================
// MAIN APPLICATION
// =============================================

function StaffLayout() {
  const [allowed, setAllowed] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    supabase.rpc("rd_get_user_role").then(({ data, error }) => {
      if (!mounted) return;
      setAllowed(!error && data === "Administrator");
      if (error) setError(error.message);
    }).catch((error) => {
      if (!mounted) return;
      setAllowed(false);
      setError(error.message);
    });
    return () => { mounted = false; };
  }, []);

  if (allowed === null) return <div style={{ padding: 24, color: "#f5d58b" }}>Checking permissions...</div>;
  if (!allowed) return <div style={{ padding: 24, color: "#f5d58b" }}>{error || "Administrator access required."} <a href="/dashboard">Back to dashboard</a></div>;

  return (
    <>
      <Topbar />
      <Sidebar />
      <div className="main-content">
        <StaffManagement />
      </div>
    </>
  );
}

function App() {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [verified, setVerified] = useState(null);
  const token = session?.access_token;
  const access = verified?.token === token ? verified?.access : null;
  useEffect(() => {
    if (!token) return;
    let disposed = false;
    let running = false;
    async function verify() {
      if (running) return;
      running = true;
      try {
        const { data, error } = await supabase.rpc("rd_get_my_access");
        if (!disposed) setVerified({ token, access: error ? null : data });
      } catch {
        if (!disposed) setVerified({ token, access: null });
      } finally { running = false; }
    }
    void verify();
    const timer = window.setInterval(verify, 15000);
    window.addEventListener("focus", verify);
    return () => { disposed = true; clearInterval(timer); window.removeEventListener("focus", verify); };
  }, [token]);

  const location = useLocation();
  const navigate = useNavigate();

  // =============================================
  // LOGIN REDIRECTION
  // =============================================

  const nextPath = new URLSearchParams(
    location.search
  ).get("next");

  const redirectPath =
    notificationRoutes.includes(nextPath)
      ? nextPath
      : "/dashboard";

  // =============================================
  // PUSH NOTIFICATION CLICK NAVIGATION
  // =============================================

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    const handleNotificationClick = (event) => {
      const message = event.data;

      if (!message) return;

      let target;

      // Custom R Dream notification click

      if (
        message.type === "RD_NOTIFICATION_CLICK"
      ) {
        target = message.path;
      }

      // Firebase notification click fallback

      else if (
        message.isFirebaseMessaging &&
        message.messageType ===
          "notification-clicked"
      ) {
        target =
          message.fcmOptions?.link ||
          message.notification?.click_action;
      }

      if (typeof target !== "string") {
        return;
      }

      try {
        const url = new URL(
          target,
          window.location.origin
        );

        // Prevent external redirects

        if (
          url.origin !== window.location.origin
        ) {
          return;
        }

        // Allow only valid destinations

        if (
          !notificationRoutes.includes(
            url.pathname
          )
        ) {
          return;
        }

        navigate(url.pathname);

        event.ports?.[0]?.postMessage("ok");

      } catch (error) {
        console.error(
          "Notification navigation failed:",
          error
        );
      }
    };

    navigator.serviceWorker.addEventListener(
      "message",
      handleNotificationClick
    );

    return () => {
      navigator.serviceWorker.removeEventListener(
        "message",
        handleNotificationClick
      );
    };
  }, [navigate]);

  // =============================================
  // AUTHENTICATION
  // =============================================

  useEffect(() => {
    let mounted = true;
    let changed = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, s) => {
        if (mounted) {
          changed = true;

          setSession(s);
          setLoading(false);
        }
      }
    );

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) throw error;

        if (mounted && !changed) {
          setSession(data.session);
        }
      })
      .catch((error) => {
        console.error(error);

        if (mounted && !changed) {
          setSession(null);
        }
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    return () => {
      mounted = false;

      subscription.unsubscribe();
    };
  }, []);

  // =============================================
  // PROTECTED ROUTES
  // =============================================

  const protectedPage = (page) => {
    if (session) {
      return canOpen(access, location.pathname) ? page : <Navigate to="/access-denied" replace />;
    }

    if (
      notificationRoutes.includes(
        location.pathname
      )
    ) {
      return (
        <Navigate
          to={`/?next=${encodeURIComponent(
            location.pathname
          )}`}
          replace
        />
      );
    }

    return <Navigate to="/" replace />;
  };

  // =============================================
  // AUTHENTICATION LOADING
  // =============================================

  if (loading || (token && verified?.token !== token && location.pathname !== "/reset-password")) {
    return (
      <div
        style={{
          color: "white",
          textAlign: "center",
          marginTop: 50,
          fontSize: 24,
        }}
      >
        Loading...
      </div>
    );
  }

  // =============================================
  // APPLICATION ROUTES
  // =============================================

  const allowed = canOpen(access, homePath(access));
  const denied = <div style={{padding: 32, color: "#f5d58b"}}>
    <h2>Access unavailable</h2><p>This account or page is not authorized.</p>
    {allowed && <button onClick={() => navigate(homePath(access), {replace:true})}>Back to workspace</button>}{" "}
    <button onClick={async () => { const {error} = await supabase.auth.signOut({scope:"local"}); if (!error) navigate("/", {replace:true}); else window.alert("Unable to sign out."); }}>Sign out</button>
  </div>;
  return (
    <AccessContext.Provider value={access}>
      {/* Global animated publish success popup */}

      {access?.is_owner === true && allowed && <PublishPopup />}

      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/access-denied" element={session ? denied : <Navigate to="/" replace />} />

        {/* LOGIN */}

        <Route
          path="/"
          element={
            session ? (
              <Navigate
                to={canOpen(access, redirectPath) ? redirectPath : homePath(access)}
                replace
              />
            ) : (
              <Login />
            )
          }
        />

        {/* DASHBOARD */}

        <Route
          path="/dashboard"
          element={protectedPage(
            <Dashboard />
          )}
        />

        {/* LEADS */}

        <Route
          path="/leads"
          element={protectedPage(
            <LeadManagement />
          )}
        />

        {/* CUSTOMERS */}

        <Route
          path="/customers"
          element={protectedPage(
            <Customers />
          )}
        />

        <Route
          path="/customer/:id"
          element={protectedPage(
            <CustomerDetails />
          )}
        />

        <Route
          path="/edit-customer/:id"
          element={protectedPage(
            <EditCustomer />
          )}
        />

        {/* ADD PAYMENT */}

        <Route
          path="/add-payment/:id"
          element={protectedPage(
            <AddPayment />
          )}
        />

        {/* PAYMENT RECEIPT */}

        <Route
          path="/receipt"
          element={protectedPage(
            <ReceiptPage />
          )}
        />

        {/* PLOTS */}

        <Route
          path="/plots"
          element={protectedPage(
            <Plots />
          )}
        />

        {/* LAYOUT MAP */}

        <Route
          path="/layout-map"
          element={protectedPage(
            <LayoutMap />
          )}
        />

        {/* BOOK PLOT */}

        <Route
          path="/book/:id"
          element={protectedPage(
            <BookPlot />
          )}
        />

        {/* BOOKINGS */}

        <Route
          path="/bookings"
          element={protectedPage(
            <Bookings />
          )}
        />

        {/* BOOKING REQUESTS */}

        <Route
          path="/booking-requests"
          element={protectedPage(
            <BookingRequests />
          )}
        />

        {/* PAYMENTS */}

        <Route
          path="/payments"
          element={protectedPage(
            <Payments />
          )}
        />

        {/* SITE VISITS */}

        <Route
          path="/site-visits"
          element={protectedPage(
            <SiteVisits />
          )}
        />

        {/* REGISTRATION COMPLETED */}

        <Route
          path="/registration-completed"
          element={protectedPage(
            <RegistrationCompleted />
          )}
        />

        {/* FOLLOW UPS */}

        <Route
          path="/follow-ups"
          element={protectedPage(
            <FollowUps />
          )}
        />

        {/* DOCUMENTS */}

        <Route
          path="/documents"
          element={protectedPage(
            <Documents />
          )}
        />

        {/* ==================================
            REPORTS & VENTURE PERFORMANCE
        ================================== */}

        <Route
          path="/reports"
          element={protectedPage(
            new URLSearchParams(
              location.search
            ).get("view") === "ventures"
              ? <Reports />
              : <ReportsAnalytics />
          )}
        />

        {/* BACKUP AND EXPORT */}

        <Route
          path="/backup-export"
          element={protectedPage(
            <BackupExport />
          )}
        />

        {/* RECYCLE BIN */}

        <Route
          path="/recycle-bin"
          element={protectedPage(
            <RecycleBin />
          )}
        />

        {/* ADMIN PROFILE */}

        <Route
          path="/admin-profile"
          element={protectedPage(
            <AdminProfile />
          )}
        />

        {/* STAFF MANAGEMENT */}

        <Route
          path="/staff-management"
          element={protectedPage(<StaffLayout key={session?.user?.id} />)}
        />

        {/* SETTINGS */}

        <Route
          path="/settings"
          element={protectedPage(
            <Settings />
          )}
        />

        {/* ==================================
            WEBSITE MANAGEMENT
        ================================== */}

        <Route
          path="/website-management"
          element={protectedPage(
            <WebsiteLayout />
          )}
        >

          <Route
            index
            element={<WebsiteManagement />}
          />

          <Route
            path="home"
            element={<HomePageManager />}
          />

          <Route
            path="ventures"
            element={<VenturesManager />}
          />

          <Route
            path="site-visits"
            element={<SiteVisitSettings />}
          />

          <Route
            path="gallery"
            element={<MediaGalleryManager />}
          />

          <Route
            path="contact"
            element={<ContactManager />}
          />

          <Route
            path="about"
            element={<AboutUsManager />}
          />

          <Route
            path="offers"
            element={<OffersManager />}
          />

          <Route
            path="navigation"
            element={<NavigationManager />}
          />

          <Route
            path="settings"
            element={<GeneralSettings />}
          />

        </Route>

        {/* INVALID URL REDIRECT */}

        <Route
          path="*"
          element={
            <Navigate
              to={
                session
                  ? homePath(access)
                  : "/"
              }
              replace
            />
          }
        />

      </Routes>
    </AccessContext.Provider>
  );
}

export default App;
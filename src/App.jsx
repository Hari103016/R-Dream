
import { useEffect, useState } from "react";

import {
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";

import { supabase } from "./services/supabase";

// Components
import Topbar from "./components/Topbar";
import Sidebar from "./components/Sidebar";
import PublishPopup from "./components/PublishPopup";

// Main pages
import Login from "./pages/Login";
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
import BackupExport from "./pages/BackupExport";
import RecycleBin from "./pages/RecycleBin";
import AdminProfile from "./pages/AdminProfile";
import Settings from "./pages/Settings";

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

// Website Management common layout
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

// Main application
function App() {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);

  // Authentication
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

  // Protected routes
  const protectedPage = (page) =>
    session ? page : <Navigate to="/" replace />;

  // Authentication loading
  if (loading) {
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

  return (
    <>
      {/* Global animated publish success popup */}
      {session && <PublishPopup />}

      <Routes>
        {/* Login */}
        <Route
          path="/"
          element={
            session ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Login />
            )
          }
        />

        {/* Dashboard */}
        <Route
          path="/dashboard"
          element={protectedPage(<Dashboard />)}
        />

        {/* Leads */}
        <Route
          path="/leads"
          element={protectedPage(<LeadManagement />)}
        />

        {/* Customers */}
        <Route
          path="/customers"
          element={protectedPage(<Customers />)}
        />

        <Route
          path="/customer/:id"
          element={protectedPage(<CustomerDetails />)}
        />

        <Route
          path="/edit-customer/:id"
          element={protectedPage(<EditCustomer />)}
        />

        {/* Payments */}
        <Route
          path="/add-payment/:id"
          element={protectedPage(<AddPayment />)}
        />

        <Route
          path="/receipt"
          element={protectedPage(<ReceiptPage />)}
        />

        {/* Plots */}
        <Route
          path="/plots"
          element={protectedPage(<Plots />)}
        />

        <Route
          path="/layout-map"
          element={protectedPage(<LayoutMap />)}
        />

        <Route
          path="/book/:id"
          element={protectedPage(<BookPlot />)}
        />

        {/* Bookings */}
        <Route
          path="/bookings"
          element={protectedPage(<Bookings />)}
        />

        <Route
          path="/booking-requests"
          element={protectedPage(<BookingRequests />)}
        />

        <Route
          path="/payments"
          element={protectedPage(<Payments />)}
        />

        {/* Site Visits */}
        <Route
          path="/site-visits"
          element={protectedPage(<SiteVisits />)}
        />

        {/* Registration */}
        <Route
          path="/registration-completed"
          element={protectedPage(
            <RegistrationCompleted />
          )}
        />

        {/* Follow Ups */}
        <Route
          path="/follow-ups"
          element={protectedPage(<FollowUps />)}
        />

        {/* Documents */}
        <Route
          path="/documents"
          element={protectedPage(<Documents />)}
        />

        {/* Reports */}
        <Route
          path="/reports"
          element={protectedPage(<ReportsAnalytics />)}
        />

        {/* Backup and Export */}
        <Route
          path="/backup-export"
          element={protectedPage(<BackupExport />)}
        />

        {/* Recycle Bin */}
        <Route
          path="/recycle-bin"
          element={protectedPage(<RecycleBin />)}
        />

        {/* Admin Profile */}
        <Route
          path="/admin-profile"
          element={protectedPage(<AdminProfile />)}
        />

        {/* Settings */}
        <Route
          path="/settings"
          element={protectedPage(<Settings />)}
        />

        {/* Website Management */}
        <Route
          path="/website-management"
          element={protectedPage(<WebsiteLayout />)}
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

        {/* Invalid URL redirect */}
        <Route
          path="*"
          element={
            <Navigate
              to={session ? "/dashboard" : "/"}
              replace
            />
          }
        />
      </Routes>
    </>
  );
}

export default App;

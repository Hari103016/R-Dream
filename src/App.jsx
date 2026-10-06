import { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import { supabase } from "./services/supabase";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Customers from "./pages/Customers";
import CustomerDetails from "./pages/CustomerDetails";
import EditCustomer from "./pages/EditCustomer";
import AddPayment from "./pages/AddPayment";
import ReceiptPage from "./pages/ReceiptPage";
import Plots from "./pages/Plots";
import BookPlot from "./pages/BookPlot";
import Bookings from "./pages/Bookings";
import Payments from "./pages/Payments";
import SiteVisits from "./pages/SiteVisits";
import FollowUps from "./pages/FollowUps";
import BackupExport from "./pages/BackupExport";
import Documents from "./pages/Documents";
import Settings from "./pages/Settings";
import AdminProfile from "./pages/AdminProfile";
import RecycleBin from "./pages/RecycleBin";
import RegistrationCompleted from "./pages/RegistrationCompleted";
import LayoutMap from "./pages/LayoutMap";
import LeadManagement from "./pages/LeadManagement";

function App() {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);

  // ==========================================
  // CHECK LOGIN SESSION
  // ==========================================

  useEffect(() => {
    async function checkSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      setSession(session);
      setLoading(false);
    }

    checkSession();

    // ==========================================
    // AUTH STATE LISTENER
    // ==========================================

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <div
        style={{
          color: "white",
          textAlign: "center",
          marginTop: "50px",
          fontSize: "24px",
        }}
      >
        Loading...
      </div>
    );
  }

  return (
    <Routes>
      {/* ==========================================
          LOGIN
      ========================================== */}

      <Route
        path="/"
        element={
          session ? (
            <Navigate
              to="/dashboard"
              replace
            />
          ) : (
            <Login />
          )
        }
      />

      {/* ==========================================
          DASHBOARD
      ========================================== */}

      <Route
        path="/dashboard"
        element={
          session ? (
            <Dashboard />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          LEAD MANAGEMENT
      ========================================== */}

      <Route
        path="/leads"
        element={
          session ? (
            <LeadManagement />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          CUSTOMERS
      ========================================== */}

      <Route
        path="/customers"
        element={
          session ? (
            <Customers />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          CUSTOMER DETAILS
      ========================================== */}

      <Route
        path="/customer/:id"
        element={
          session ? (
            <CustomerDetails />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          EDIT CUSTOMER
      ========================================== */}

      <Route
        path="/edit-customer/:id"
        element={
          session ? (
            <EditCustomer />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          ADD PAYMENT
      ========================================== */}

      <Route
        path="/add-payment/:id"
        element={
          session ? (
            <AddPayment />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          RECEIPT
      ========================================== */}

      <Route
        path="/receipt"
        element={
          session ? (
            <ReceiptPage />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          PLOTS
      ========================================== */}

      <Route
        path="/plots"
        element={
          session ? (
            <Plots />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          LAYOUT MAP
      ========================================== */}

      <Route
        path="/layout-map"
        element={
          session ? (
            <LayoutMap />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          BOOK PLOT
      ========================================== */}

      <Route
        path="/book/:id"
        element={
          session ? (
            <BookPlot />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          BOOKINGS
      ========================================== */}

      <Route
        path="/bookings"
        element={
          session ? (
            <Bookings />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          PAYMENTS
      ========================================== */}

      <Route
        path="/payments"
        element={
          session ? (
            <Payments />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          REGISTRATION COMPLETED
      ========================================== */}

      <Route
        path="/registration-completed"
        element={
          session ? (
            <RegistrationCompleted />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          SITE VISITS
      ========================================== */}

      <Route
        path="/site-visits"
        element={
          session ? (
            <SiteVisits />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          FOLLOW-UPS
      ========================================== */}

      <Route
        path="/follow-ups"
        element={
          session ? (
            <FollowUps />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          DOCUMENTS
      ========================================== */}

      <Route
        path="/documents"
        element={
          session ? (
            <Documents />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          SETTINGS
      ========================================== */}

      <Route
        path="/settings"
        element={
          session ? (
            <Settings />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          ADMIN PROFILE
      ========================================== */}

      <Route
        path="/admin-profile"
        element={
          session ? (
            <AdminProfile />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          BACKUP & EXPORT
      ========================================== */}

      <Route
        path="/backup-export"
        element={
          session ? (
            <BackupExport />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          RECYCLE BIN
      ========================================== */}

      <Route
        path="/recycle-bin"
        element={
          session ? (
            <RecycleBin />
          ) : (
            <Navigate
              to="/"
              replace
            />
          )
        }
      />

      {/* ==========================================
          UNKNOWN ROUTE
      ========================================== */}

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
  );
}

export default App;
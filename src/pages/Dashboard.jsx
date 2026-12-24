import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  UserPlus,
  MapPinned,
  CalendarCheck,
  CreditCard,
  MapPin,
  BellRing,
  FolderOpen,
  Settings2,
  CalendarDays,
  Zap,
  IndianRupee,
  PieChart,
  Bookmark,
  ArrowUpRight,
  RefreshCw
} from "lucide-react";

import { supabase } from "../services/supabase";
import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";
import DashboardCards from "../components/DashboardCards";
import RevenueChart from "../components/RevenueChart";
import RecentActivity from "../components/RecentActivity";
import DailyBusinessSummary from "../components/DailyBusinessSummary";

import "./Dashboard.css";
import "./VenturePerformance.css";

const money = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });

const actions = [
  ["Add Customer", "/customers", UserPlus, "#38bdf8"],
  ["Manage Plots", "/plots", MapPinned, "#34d399"],
  ["Bookings", "/bookings", CalendarCheck, "#fbbf24"],
  ["Payments", "/payments", CreditCard, "#c084fc"],
  ["Site Visits", "/site-visits", MapPin, "#22d3ee"],
  ["Follow-ups", "/follow-ups", BellRing, "#facc15"],
  ["Documents", "/documents", FolderOpen, "#2dd4bf"],
  ["Settings", "/settings", Settings2, "#fb7185"]
];

const sections = [
  ["revenue", "Revenue Collection Trend"],
  ["plots", "Plot Status Overview"],
  ["payments", "Payment Summary"],
  ["actions", "Quick Actions"],
  ["bookings", "Recent Bookings"],
  ["operations", "Daily Operations"],
  ["activity", "Recent Activities"]
];

const defaults = {
  density: "compact",
  sticky: true,
  visible: sections.map(([id]) => id)
};

function readPreferences() {
  try {
    const saved = JSON.parse(
      localStorage.getItem("rd-dashboard-preferences")
    );

    return {
      ...defaults,
      ...saved,
      visible: Array.isArray(saved?.visible)
        ? saved.visible
        : defaults.visible
    };
  } catch {
    return defaults;
  }
}

/* =========================================
   COMMON PANEL
========================================= */

function Panel({ title, icon: Icon, link, children }) {
  return (
    <section className="rd-panel cc-panel">

      <h2>
        <Icon size={19} />
        <span>{title}</span>

        {link && (
          <Link className="cc-view" to={link}>
            View all <ArrowUpRight size={13} />
          </Link>
        )}
      </h2>

      {children}

    </section>
  );
}

/* =========================================
   RESPONSIVE WIDGET
========================================= */

function Widget({ id, title, children }) {

  const [mobile, setMobile] = useState(() =>
    window.matchMedia("(max-width: 700px)").matches
  );

  useEffect(() => {

    const media = window.matchMedia(
      "(max-width: 700px)"
    );

    const change = (event) =>
      setMobile(event.matches);

    media.addEventListener("change", change);

    return () =>
      media.removeEventListener("change", change);

  }, []);

  // Desktop: grid wrapper without details

  if (!mobile) {
    return (
      <div className={`cc-widget cc-widget-${id}`}>
        {children}
      </div>
    );
  }

  // Mobile: collapsible section

  return (
    <div className={`cc-widget cc-widget-${id}`}>
      <details
        className="cc-mobile-widget"
        open={id === "actions"}
      >
        <summary>{title}</summary>
        {children}
      </details>
    </div>
  );
}

/* =========================================
   PLOT STATUS OVERVIEW
========================================= */

function PlotStatus({ stats: s }) {

  const rows = [
    ["Available", s.available, "#22c995"],
    ["Booked", s.booked, "#fbbf24"],
    ["Sold", s.sold, "#f87171"]
  ];

  const total = s.totalPlots;

  const pct = (n) =>
    total ? (100 * n) / total : 0;

  const a = pct(s.available);
  const b = a + pct(s.booked);
  const c = Math.min(100, b + pct(s.sold));

  return (
    <Panel
      title="Plot Status Overview"
      icon={PieChart}
      link="/plots"
    >

      <div className="cc-plot">

        <div
          className="cc-donut"
          style={{
            background: total
              ? `conic-gradient(
                  #22c995 0% ${a}%,
                  #fbbf24 ${a}% ${b}%,
                  #f87171 ${b}% ${c}%,
                  #263a50 ${c}% 100%
                )`
              : "#263a50"
          }}
        >
          <div>
            <strong>{total}</strong>
            <small>Total plots</small>
          </div>
        </div>

        <div className="cc-legend">

          {rows.map(([label, n, color]) => (

            <div key={label}>

              <i style={{ background: color }} />

              <span>{label}</span>

              <strong>{n}</strong>

              <small>
                {pct(n).toFixed(1)}%
              </small>

            </div>

          ))}

        </div>

      </div>

    </Panel>
  );
}

/* =========================================
   PAYMENT SUMMARY
========================================= */

function PaymentSummary({ stats: s }) {

  const ratio = s.revenue > 0
    ? Math.min(
        100,
        Math.max(0, (100 * s.collected) / s.revenue)
      )
    : 0;

  return (

    <Panel
      title="Payment Summary"
      icon={CreditCard}
      link="/payments"
    >

      <div className="cc-payments">

        {[
          ["Collected", s.collected, "#34d399"],
          ["Pending", s.pending, "#fbbf24"],
          ["Total Revenue", s.revenue, "#c084fc"]
        ].map(([label, n, color]) => (

          <div
            key={label}
            style={{ "--tone": color }}
          >
            <span>{label}</span>
            <strong>{money(n)}</strong>
          </div>

        ))}

      </div>

      <div className="cc-progress">
        <i style={{ width: `${ratio}%` }} />
      </div>

      <small className="cc-muted">
        {ratio.toFixed(1)}% of sales value collected
      </small>

    </Panel>

  );
}

/* =========================================
   RECENT BOOKINGS
========================================= */

function RecentBookings({
  ventureId = "all",
  customerIds = [],
  ventureLabel = "All ventures"
}) {

  const [rows, setRows] = useState([]);
  const [state, setState] = useState("loading");
  const [refresh, setRefresh] = useState(0);

  const customerKey = JSON.stringify(customerIds);

  useEffect(() => {

    let active = true;

    setState("loading");

    async function load() {

      try {

        const ids = JSON.parse(customerKey);

        if (ventureId !== "all" && !ids.length) {

          if (active) {
            setRows([]);
            setState("ready");
          }

          return;
        }

        let query = supabase
          .from("customers")
          .select(
            "id,name,plot_no,booking_date,total_amount,status"
          )
          .not("booking_date", "is", null)
          .order("booking_date", {
            ascending: false
          })
          .limit(4);

        if (ventureId !== "all") {
          query = query.in("id", ids);
        }

        const { data, error } = await query;

        if (error) throw error;

        if (active) {
          setRows(data || []);
          setState("ready");
        }

      } catch (error) {

        console.error("Bookings error:", error);

        if (active) setState("error");

      }

    }

    load();

    return () => {
      active = false;
    };

  }, [refresh, ventureId, customerKey]);

  return (

    <Panel
      title="Recent Bookings"
      icon={Bookmark}
      link="/bookings"
    >

      <div className="cc-subline">

        {ventureLabel}

        <button
          onClick={() => setRefresh(x => x + 1)}
          aria-label="Refresh bookings"
        >
          <RefreshCw size={14} />
        </button>

      </div>

      {state === "loading" ? (

        <p className="cc-muted">
          Loading bookings...
        </p>

      ) : state === "error" ? (

        <p className="cc-muted" role="alert">
          Unable to load bookings. Please refresh.
        </p>

      ) : !rows.length ? (

        <p className="cc-muted">
          No bookings yet.
        </p>

      ) : (

        <div className="cc-table-wrap">

          <table>

            <thead>
              <tr>
                <th>Customer / Plot</th>
                <th>Date</th>
                <th>Sales value</th>
              </tr>
            </thead>

            <tbody>

              {rows.map(r => (

                <tr key={r.id}>

                  <td>

                    <Link to={`/customer/${r.id}`}>
                      {r.name || "Customer"}
                    </Link>

                    <small>
                      Plot {r.plot_no || "—"} ·{" "}
                      {r.status || "Status unavailable"}
                    </small>

                  </td>

                  <td>
                    {new Date(r.booking_date)
                      .toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short"
                      })}
                  </td>

                  <td>
                    {money(r.total_amount)}
                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      )}

    </Panel>

  );
}

/* =========================================
   QUICK ACTIONS
========================================= */

function QuickActions() {

  return (

    <Panel title="Quick Actions" icon={Zap}>

      <div className="rd-actions">

        {actions.map(([label, path, Icon, color]) => (

          <Link
            key={path}
            to={path}
            style={{ "--action-color": color }}
          >

            <Icon size={21} />

            <span>{label}</span>

          </Link>

        ))}

      </div>

    </Panel>

  );

}

/* =========================================
   DAILY OPERATIONS
========================================= */

function Operations({ stats }) {

  const items = [
    [
      "Follow-ups",
      "Review customer follow-ups",
      "/follow-ups",
      BellRing
    ],
    [
      "Site Visits",
      "Manage scheduled visits",
      "/site-visits",
      CalendarDays
    ],
    [
      "Pending Payments",
      `${money(stats.pending)} outstanding`,
      "/payments",
      IndianRupee
    ]
  ];

  return (

    <Panel
      title="Daily Operations"
      icon={BellRing}
      link="/follow-ups"
    >

      <div className="cc-operations">

        {items.map(([label, desc, path, Icon]) => (

          <Link key={path} to={path}>

            <Icon size={19} />

            <div>
              <strong>{label}</strong>
              <small>{desc}</small>
            </div>

            <ArrowUpRight size={14} />

          </Link>

        ))}

      </div>

    </Panel>

  );

}

/* =========================================
   MAIN DASHBOARD
========================================= */

export default function Dashboard() {

  const [name, setName] = useState("Admin");
  const [prefs, setPrefs] = useState(readPreferences);
  const [customize, setCustomize] = useState(false);
  const [refresh, setRefresh] = useState(0);

  /* Save dashboard preferences */

  useEffect(() => {

    try {

      localStorage.setItem(
        "rd-dashboard-preferences",
        JSON.stringify(prefs)
      );

    } catch (error) {
      console.warn("Unable to save preferences", error);
    }

  }, [prefs]);

  /* Fetch admin name */

  useEffect(() => {

    let active = true;

    async function load() {

      try {

        const {
          data: { user }
        } = await supabase.auth.getUser();

        if (!user) return;

        const { data } = await supabase
          .from("admin_profiles")
          .select("full_name")
          .eq("id", user.id)
          .single();

        if (active && data?.full_name) {
          setName(data.full_name.split(" ")[0]);
        }

      } catch (error) {
        console.error(error);
      }

    }

    load();

    return () => {
      active = false;
    };

  }, []);

  /* Dashboard header */

  const header = () => (

    <>

      <header className="rd-welcome cc-hero">

        <div>

          <p>Welcome back, {name}</p>

          <h1>
            Real Estate <em>Command Center</em>
          </h1>

        </div>

        <div className="rd-date">

          <CalendarDays size={17} />

          <strong>
            {new Date().toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric"
            })}
          </strong>

        </div>

      </header>

      <div className="cc-toolbar">

        <Link to="/reports?view=ventures" className="rdvp-dashboard-link">
          <PieChart size={16}/> Venture Performance
        </Link>

        <button onClick={() => setRefresh(x => x + 1)}>
          <RefreshCw size={15} />
          Refresh
        </button>

        <button
          aria-expanded={customize}
          onClick={() => setCustomize(x => !x)}
        >
          <Settings2 size={15} />
          Customize
        </button>

      </div>

      {customize && (

        <section className="rd-panel cc-preferences">

          <h2>Dashboard preferences</h2>

          <label>

            Display density

            <select
              value={prefs.density}
              onChange={e =>
                setPrefs(p => ({
                  ...p,
                  density: e.target.value
                }))
              }
            >

              <option value="compact">
                Compact
              </option>

              <option value="comfortable">
                Comfortable
              </option>

            </select>

          </label>

          <label>

            <input
              type="checkbox"
              checked={prefs.sticky}
              onChange={e =>
                setPrefs(p => ({
                  ...p,
                  sticky: e.target.checked
                }))
              }
            />

            Sticky navigation

          </label>

          <div className="cc-preference-grid">

            {sections.map(([id, label]) => (

              <label key={id}>

                <input
                  type="checkbox"
                  checked={prefs.visible.includes(id)}
                  onChange={e =>
                    setPrefs(p => ({
                      ...p,
                      visible: e.target.checked
                        ? [...p.visible, id]
                        : p.visible.filter(x => x !== id)
                    }))
                  }
                />

                {label}

              </label>

            ))}

          </div>

          <button onClick={() => setPrefs(defaults)}>
            Reset defaults
          </button>

          <button onClick={() => setCustomize(false)}>
            Done
          </button>

        </section>

      )}

    </>

  );

  return (

    <div
      className={
        `dashboard rd-luxury rd-command-center cc-${prefs.density}`
      }
    >

      <div
        className={
          prefs.sticky
            ? "cc-sticky-header"
            : "cc-header"
        }
      >

        <Topbar setSidebarOpen={() => {}} />

        <Sidebar />

      </div>

      <main className="main-content rd-dashboard-body">

        <section className="dashboard-command rd-preserved-stats">

          <DashboardCards

            key={refresh}

            renderHeader={header}

            renderOverview={({
              stats,
              errorMessage,
              selectedVentureId,
              customerIds,
              paymentCustomerIds,
              ventureLabel
            }) => {

              const nodes = {

                revenue: (
                  <RevenueChart
                    ventureId={selectedVentureId}
                    customerIds={paymentCustomerIds}
                    ventureLabel={ventureLabel}
                  />
                ),

                plots: <PlotStatus stats={stats} />,

                payments: <PaymentSummary stats={stats} />,

                actions: <QuickActions />,

                bookings: (
                  <RecentBookings
                    ventureId={selectedVentureId}
                    customerIds={customerIds}
                    ventureLabel={ventureLabel}
                  />
                ),

                operations: <Operations stats={stats} />,

                activity: <RecentActivity />

              };

              return (

                <>

                  {errorMessage && (
                    <p className="cc-muted" role="alert">
                      Overview uses the last available totals.
                    </p>
                  )}

                  <DailyBusinessSummary />

                  <div className="cc-grid">

                    {sections
                      .filter(([id]) =>
                        prefs.visible.includes(id)
                      )
                      .map(([id, title]) => (

                        <Widget
                          key={id}
                          id={id}
                          title={title}
                        >
                          {nodes[id]}
                        </Widget>

                      ))}

                  </div>

                </>

              );

            }}

          />

        </section>

      </main>

    </div>

  );

}

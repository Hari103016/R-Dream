import { Link } from "react-router-dom";

import {
  BarChart3,
  CreditCard,
  CalendarDays,
  MapPinned,
  Users,
  MapPin,
  Download,
  ArrowUpRight,
} from "lucide-react";

import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";

import "./ReportsAnalytics.css";

const reportItems = [
  {
    title: "Sales & Booking Reports",
    description: "Review plot bookings and sales records.",
    icon: CalendarDays,
    path: "/bookings",
  },
  {
    title: "Revenue & Payment Reports",
    description: "Review collections and pending payments.",
    icon: CreditCard,
    path: "/payments",
  },
  {
    title: "Plot Inventory Reports",
    description: "Review available, booked and sold plots.",
    icon: MapPinned,
    path: "/plots",
  },
  {
    title: "Customer Reports",
    description: "Review customer records and purchase details.",
    icon: Users,
    path: "/customers",
  },
  {
    title: "Site Visit Reports",
    description: "Review scheduled and completed visits.",
    icon: MapPin,
    path: "/site-visits",
  },
  {
    title: "Export & Backup",
    description: "Access your existing data export tools.",
    icon: Download,
    path: "/backup-export",
  },
];

export default function ReportsAnalytics() {
  return (
    <div className="rd-reports-page">

      <Topbar />
      <Sidebar />

      <main className="rd-reports-body">

        <section className="rd-reports-heading">
          <div className="rd-reports-heading-icon">
            <BarChart3 size={28} />
          </div>

          <div>
            <span>BUSINESS INTELLIGENCE</span>

            <h1>Reports & Analytics</h1>

            <p>
              Access your real estate business records
              and reporting modules.
            </p>
          </div>
        </section>

        <div className="rd-reports-notice">
          Dedicated analytical reports will be
          available after database integration.
          You can currently access the existing
          management records below.
        </div>

        <section className="rd-reports-grid">

          {reportItems.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.path}
                to={item.path}
                className="rd-report-card"
              >
                <div className="rd-report-card-top">

                  <div className="rd-report-icon">
                    <Icon size={24} />
                  </div>

                  <ArrowUpRight
                    size={19}
                    className="rd-report-arrow"
                  />

                </div>

                <h3>{item.title}</h3>

                <p>{item.description}</p>

                <span className="rd-report-link">
                  View Records
                </span>

              </Link>
            );
          })}

        </section>

      </main>
    </div>
  );
}
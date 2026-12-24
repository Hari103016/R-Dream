import { useEffect, useState } from "react";
import {
  CalendarDays,
  CalendarCheck,
  ClipboardList,
  MessageSquare,
  MapPin,
  IndianRupee,
  Wallet,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import { indiaDate } from "../services/venturePerformanceService";
import { getDailySummary } from "../services/dailySummaryService";
import "./DailyBusinessSummary.css";

const metrics = [
  { key: "newBookings", label: "New Customer Bookings", icon: CalendarCheck, tone: "blue" },
  { key: "bookingRequests", label: "Booking Requests", icon: ClipboardList, tone: "gold" },
  { key: "enquiries", label: "New Enquiries", icon: MessageSquare, tone: "purple" },
  { key: "siteVisitRequests", label: "Site Visit Requests", icon: MapPin, tone: "cyan" },
  { key: "collections", label: "Net Payment Collections", icon: IndianRupee, tone: "green", currency: true },
  { key: "payments", label: "Payments Recorded", icon: Wallet, tone: "rose" },
];

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);

export default function DailyBusinessSummary() {
  const [date, setDate] = useState(() => indiaDate());
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");
    setReport(null);
    setUpdatedAt(null);

    getDailySummary(date)
      .then((data) => {
        if (active) {
          setReport(data);
          setUpdatedAt(new Date());
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load daily business summary.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [date, refresh]);

  const visibleReport = report?.date === date ? report : null;
  const issues = Object.keys(visibleReport?.errors || {}).length;
  const ready = !loading && !!visibleReport;

  return (
    <section
      className="rdds-panel"
      aria-labelledby="rdds-title"
      aria-busy={loading}
    >
      <header className="rdds-header">
        <div className="rdds-heading">
          <span className="rdds-heading-icon"><CalendarDays size={23} /></span>
          <div>
            <h2 id="rdds-title">Daily Business Summary</h2>
            <p>All ventures · Indian Standard Time</p>
          </div>
        </div>

        <div className="rdds-controls">
          <label className="rdds-date">
            <span>Report date</span>
            <input
              type="date"
              value={date}
              max={indiaDate()}
              onChange={(e) => {
                if (e.target.value && e.target.value !== date) {
                  setLoading(true);
                  setDate(e.target.value);
                }
              }}
            />
          </label>
          <button
            type="button"
            className="rdds-button"
            onClick={() => {
              if (date !== indiaDate()) {
                setLoading(true);
                setDate(indiaDate());
              }
            }}
          >
            Today
          </button>
          <button
            type="button"
            className="rdds-button"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setRefresh((n) => n + 1);
            }}
          >
            <RefreshCw size={16} className={loading ? "rdds-spin" : ""} />
            Refresh
          </button>
        </div>
      </header>

      <div className="rdds-metrics">
        {metrics.map(({ key, label, icon: Icon, tone, currency }) => {
          const value = ready ? visibleReport[key] : null;
          return (
            <article className={"rdds-metric " + tone} key={key}>
              <span className="rdds-icon"><Icon size={22} /></span>
              <div className="rdds-copy">
                <span>{label}</span>
                <strong>{value == null ? "—" : currency ? money(value) : value.toLocaleString("en-IN")}</strong>
                {ready && visibleReport.errors[key] && <small className="rdds-unavailable">Unavailable</small>}
              </div>
            </article>
          );
        })}
      </div>

      {loading && <p className="rdds-footer" role="status">Loading daily activity…</p>}

      {error && (
        <div className="rdds-alert" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {ready && issues > 0 && (
        <div className="rdds-alert" role="alert">
          <AlertCircle size={18} />
          <div>
            <strong>Some figures could not be loaded.</strong>
            <ul>
              {metrics.map((metric) =>
                visibleReport.errors[metric.key] && (
                  <li key={metric.key}>
                    {metric.label}: {visibleReport.errors[metric.key]}
                  </li>
                )
              )}
            </ul>
          </div>
        </div>
      )}

      {ready && (
        <footer className="rdds-footer">
          <span>Bookings count customer records by booking date; requests count submissions. Collections include recorded reversals.</span>
          {updatedAt && <span>Updated {updatedAt.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST</span>}
        </footer>
      )}
    </section>
  );
}

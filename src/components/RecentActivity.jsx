import { useEffect, useState } from "react";
import {
  Activity,
  Bell,
  RefreshCw,
  MessageSquare,
  CalendarCheck,
  MapPin,
  IndianRupee,
} from "lucide-react";
import { getNotifications } from "../services/notificationService";

function getActivityStyle(item) {
  const type = String(item.type || "").toLowerCase();
  const title = String(item.title || "").toLowerCase();

  if (type === "enquiry" || type === "inquiry" || /enquiry|inquiry/.test(title)) {
    return { Icon: MessageSquare, tone: "enquiry" };
  }
  if (type === "site_visit" || /site[ _-]?visit/.test(title)) {
    return { Icon: CalendarCheck, tone: "visit" };
  }
  if (type === "booking" || /booking|plot booked/.test(title)) {
    return { Icon: MapPin, tone: "booking" };
  }
  if (type === "payment" || /payment/.test(title)) {
    return { Icon: IndianRupee, tone: "payment" };
  }
  return { Icon: Bell, tone: "default" };
}

function formatActivityTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const day = date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const time = date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).toUpperCase();

  return `${day} • ${time}`;
}

export default function RecentActivities() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await getNotifications();
        if (active) {
          setItems(
            (data || [])
              .slice()
              .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
              .slice(0, 4)
          );
          setError(false);
        }
      } catch {
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [refresh]);

  function handleRefresh() {
    setLoading(true);
    setRefresh((previous) => previous + 1);
  }

  return (
    <section className="rd-panel rd-activities" aria-busy={loading}>
      <h2 className="rd-activity-heading">
        <Activity size={21} aria-hidden="true" />
        <span>Recent Activities</span>
        <button
          type="button"
          className="rd-activity-refresh"
          onClick={handleRefresh}
          disabled={loading}
          aria-label="Refresh activities"
        >
          <RefreshCw size={16} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </h2>

      {loading ? (
        <p className="rd-activity-state" role="status">Loading activities…</p>
      ) : error ? (
        <p className="rd-activity-state" role="alert">Unable to load activities. Use Refresh to retry.</p>
      ) : !items.length ? (
        <p className="rd-activity-state" role="status">No recent notifications.</p>
      ) : (
        <div className="rd-activity-list">
          {items.map((item) => {
            const { Icon, tone } = getActivityStyle(item);
            const timestamp = formatActivityTime(item.created_at);

            return (
              <article className="rd-activity-row" key={item.id}>
                <div className={`rd-activity-icon rd-activity-${tone}`}>
                  <Icon size={21} aria-hidden="true" />
                </div>
                <div className="rd-activity-content">
                  <strong>{item.title || "Notification"}</strong>
                  {item.message && <p className="rd-activity-message">{item.message}</p>}
                </div>
                {timestamp && (
                  <time className="rd-activity-time" dateTime={item.created_at}>
                    {timestamp}
                  </time>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

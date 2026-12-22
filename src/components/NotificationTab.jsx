import { useCallback, useEffect, useRef, useState } from "react";

import {
  Bell,
  Save,
  CalendarCheck,
  MapPin,
  MessageSquare,
  CheckCheck,
  Check,
  RefreshCw,
} from "lucide-react";

import { toast } from "react-toastify";
import { supabase } from "../services/supabase";
import EnablePushNotifications from "../components/EnablePushNotifications";

import "./NotificationInbox.css";

const unreadFilter = "is_read.eq.false,is_read.is.null";

function notificationIcon(type) {
  switch (type) {
    case "booking":
      return MapPin;

    case "site_visit":
      return CalendarCheck;

    case "enquiry":
      return MessageSquare;

    default:
      return Bell;
  }
}

function formatTime(value) {
  if (!value) return "Time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Time unavailable";
  }

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

// ==========================================
// NOTIFICATION INBOX
// ==========================================

function NotificationInbox() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const [updating, setUpdating] = useState(false);

  const requestVersion = useRef(0);

  const loadNotifications = useCallback(async () => {
    const version = ++requestVersion.current;

    try {
      const [list, unread] = await Promise.all([
        supabase
          .from("notifications")
          .select("id,title,message,type,is_read,created_at")
          .order("created_at", {
            ascending: false,
            nullsFirst: false,
          })
          .order("id", { ascending: false })
          .limit(100),

        supabase
          .from("notifications")
          .select("id", {
            count: "exact",
            head: true,
          })
          .or(unreadFilter),
      ]);

      if (version !== requestVersion.current) return;

      if (list.error) throw list.error;
      if (unread.error) throw unread.error;

      setNotifications(list.data ?? []);
      setUnreadCount(unread.count ?? 0);
      setError("");
    } catch (err) {
      if (version !== requestVersion.current) return;

      setError(
        err.message || "Unable to load notifications."
      );
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    const channel = supabase
      .channel("rd-inbox-" + crypto.randomUUID())

      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
        },
        (payload) => {
          if (!active) return;

          toast.info(
            payload.new.title || "New notification"
          );

          void loadNotifications();
        }
      )

      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
        },
        () => {
          if (active) void loadNotifications();
        }
      )

      .subscribe((status) => {
        if (!active) return;

        setLive(status === "SUBSCRIBED");

        if (status === "SUBSCRIBED") {
          void loadNotifications();
        }
      });

    void loadNotifications();

    const onFocus = () => {
      if (active) void loadNotifications();
    };

    window.addEventListener("focus", onFocus);

    return () => {
      active = false;

      requestVersion.current++;

      window.removeEventListener("focus", onFocus);

      void supabase.removeChannel(channel);
    };
  }, [loadNotifications]);

  async function markAsRead(id) {
    if (updating) return;

    setUpdating(true);

    try {
      let query = supabase
        .from("notifications")
        .update({ is_read: true })
        .or(unreadFilter);

      if (id !== undefined) {
        query = query.eq("id", id);
      }

      const { error } = await query;

      if (error) throw error;

      await loadNotifications();
    } catch (err) {
      toast.error(
        err.message || "Could not update notifications."
      );
    } finally {
      setUpdating(false);
    }
  }

  return (
    <section className="settings-card rd-notice-card">
      <header className="rd-notice-heading">
        <div>
          <h2>
            <Bell size={22} />
            Notifications
          </h2>

          <span className="rd-notice-status">
            <span
              className={
                live
                  ? "rd-notice-dot live"
                  : "rd-notice-dot"
              }
            />

            {live
              ? "Live updates connected"
              : "Live updates disconnected"}
          </span>
        </div>

        <span className="rd-notice-count">
          {unreadCount} unread
        </span>
      </header>

      <div className="rd-notice-actions">
        <button
          type="button"
          onClick={loadNotifications}
        >
          <RefreshCw size={16} />
          Refresh
        </button>

        <button
          type="button"
          disabled={updating || unreadCount === 0}
          onClick={() => markAsRead()}
        >
          <CheckCheck size={16} />
          Mark all as read
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rd-notice-error"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="rd-notice-empty">
          Loading notifications…
        </p>
      ) : !error && notifications.length === 0 ? (
        <div className="rd-notice-empty">
          <Bell size={28} />

          <p>No notifications yet</p>
        </div>
      ) : (
        <div className="rd-notice-list">
          {notifications.map((notification) => {
            const Icon = notificationIcon(
              notification.type
            );

            const unread =
              notification.is_read !== true;

            return (
              <article
                key={notification.id}
                className={
                  "rd-notice-item" +
                  (unread ? " unread" : "")
                }
              >
                <div className="rd-notice-icon">
                  <Icon size={21} />
                </div>

                <div className="rd-notice-copy">
                  <strong>
                    {notification.title}
                  </strong>

                  <p>{notification.message}</p>

                  <time
                    dateTime={
                      notification.created_at ||
                      undefined
                    }
                  >
                    {formatTime(
                      notification.created_at
                    )}
                  </time>
                </div>

                {unread && (
                  <button
                    type="button"
                    className="rd-notice-read"
                    aria-label="Mark notification as read"
                    title="Mark as read"
                    disabled={updating}
                    onClick={() =>
                      markAsRead(notification.id)
                    }
                  >
                    <Check size={18} />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {notifications.length === 100 && (
        <p className="rd-notice-status">
          Showing the latest 100 notifications.
        </p>
      )}
    </section>
  );
}

// ==========================================
// NOTIFICATION SETTINGS
// ==========================================

function NotificationTab() {
  const [settingsId, setSettingsId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [settings, setSettings] = useState({
    booking_notifications: true,
    payment_notifications: true,
    customer_notifications: true,
    email_notifications: false,
  });

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      const { data, error } = await supabase
        .from("settings")
        .select("*")
        .limit(1)
        .single();

      if (!active) return;

      if (error) {
        console.error(error);

        toast.error(
          "Unable to load notification settings"
        );

        return;
      }

      setSettingsId(data.id);

      setSettings({
        booking_notifications:
          data.booking_notifications ?? true,

        payment_notifications:
          data.payment_notifications ?? true,

        customer_notifications:
          data.customer_notifications ?? true,

        email_notifications:
          data.email_notifications ?? false,
      });
    }

    void loadSettings();

    return () => {
      active = false;
    };
  }, []);

  function handleToggle(name) {
    setSettings((prev) => ({
      ...prev,
      [name]: !prev[name],
    }));
  }

  async function saveNotifications() {
    if (settingsId == null || saving) return;

    setSaving(true);

    try {
      const { error } = await supabase
        .from("settings")
        .update(settings)
        .eq("id", settingsId);

      if (error) throw error;

      toast.success(
        "Notification Settings Saved"
      );
    } catch (err) {
      toast.error(
        err.message ||
          "Unable to save notification settings"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rd-notice-layout">
      <div className="settings-card">
        <h2>
          <Bell size={22} />
          Notification Settings
        </h2>

        {[
          [
            "booking_notifications",
            "Booking Notifications",
          ],
          [
            "payment_notifications",
            "Payment Notifications",
          ],
          [
            "customer_notifications",
            "Customer Notifications",
          ],
          [
            "email_notifications",
            "Email Notifications",
          ],
        ].map(([name, label]) => (
          <label
            className="toggle-item"
            key={name}
          >
            <span>{label}</span>

            <input
              type="checkbox"
              checked={settings[name]}
              disabled={settingsId == null}
              onChange={() => handleToggle(name)}
            />
          </label>
        ))}

        <button
          type="button"
          className="save-settings-btn"
          onClick={saveNotifications}
          disabled={saving || settingsId == null}
        >
          <Save size={18} />

          {saving ? "Saving..." : "Save Settings"}
        </button>

        {/* NEW: DEVICE REGISTRATION BUTTON */}

        <EnablePushNotifications />

      </div>

      <NotificationInbox />
    </div>
  );
}

export default NotificationTab;
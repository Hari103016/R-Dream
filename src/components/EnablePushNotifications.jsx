import { useState } from "react";
import { BellRing, CheckCircle } from "lucide-react";
import { toast } from "react-toastify";

import {
  getMessaging,
  isSupported,
  register,
  onRegistered,
} from "firebase/messaging";

import { app } from "../services/firebase";
import { supabase } from "../services/supabase";

function getInstallationId(messaging, vapidKey) {
  return new Promise((resolve, reject) => {
    let unsubscribe = () => {};

    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error("Device registration timed out."));
    }, 30000);

    unsubscribe = onRegistered(messaging, (installationId) => {
      clearTimeout(timer);
      unsubscribe();
      resolve(installationId);
    });

    register(messaging, { vapidKey }).catch((error) => {
      clearTimeout(timer);
      unsubscribe();
      reject(error);
    });
  });
}

function EnablePushNotifications() {
  const [loading, setLoading] = useState(false);
  const [enabled, setEnabled] = useState(false);

  async function enableNotifications() {
    setLoading(true);

    try {
      if (!("Notification" in window) || !window.isSecureContext) {
        throw new Error("Push notifications are not supported.");
      }

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("Please allow notifications in browser settings.");
      }

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please login to your admin account.");
      }

      if (
        user.id !== "ed9511c6-1129-468e-9faa-5acc74a364fc"
      ) {
        throw new Error("Only authorized administrators can register.");
      }

      if (!(await isSupported())) {
        throw new Error("Firebase Messaging is not supported in this browser.");
      }

      const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;

      if (!vapidKey) {
        throw new Error("VAPID key is missing.");
      }

      const messaging = getMessaging(app);

      const installationId = await getInstallationId(
        messaging,
        vapidKey
      );

      const { error } = await supabase
        .from("admin_push_devices")
        .upsert(
          {
            installation_id: installationId,
            user_id: user.id,
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: "installation_id",
          }
        );

      if (error) throw error;

      setEnabled(true);

      toast.success("Device registered successfully!");

    } catch (error) {
      console.error("Push registration error:", error);
      toast.error(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      className="save-settings-btn"
      onClick={enableNotifications}
      disabled={loading || enabled}
    >
      {enabled ? (
        <CheckCircle size={18} />
      ) : (
        <BellRing size={18} />
      )}

      {loading
        ? "Enabling Notifications..."
        : enabled
        ? "Device Registered"
        : "Enable Push Notifications"}
    </button>
  );
}

export default EnablePushNotifications;
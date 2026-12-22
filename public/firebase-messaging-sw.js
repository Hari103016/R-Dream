// =============================================
// R DREAM - SERVICE WORKER UPDATE
// =============================================

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

// =============================================
// ALLOWED NOTIFICATION ROUTES
// =============================================

const allowedRoutes = [
  "/dashboard",
  "/booking-requests",
  "/site-visits",
  "/website-management/contact",
];

// =============================================
// GET NOTIFICATION DESTINATION
// =============================================

function getNotificationPath(notification) {
  const tag = notification.tag || "";

  // Plot booking requests
  if (tag.startsWith("rd-notification-booking-")) {
    return "/booking-requests";
  }

  // Site visit requests
  if (tag.startsWith("rd-notification-site_visit-")) {
    return "/site-visits";
  }

  // Customer enquiries
  if (tag.startsWith("rd-notification-enquiry-")) {
    return "/website-management/contact";
  }

  // Test notification
  if (tag.startsWith("rd-test-")) {
    return "/dashboard";
  }

  // Fallback for Firebase notification payload
  const payload = notification.data?.FCM_MSG;

  const link =
    payload?.fcmOptions?.link ||
    payload?.notification?.click_action;

  if (typeof link === "string") {
    try {
      const url = new URL(
        link,
        self.location.origin
      );

      if (
        url.origin === self.location.origin &&
        allowedRoutes.includes(url.pathname)
      ) {
        return url.pathname;
      }
    } catch {
      return null;
    }
  }

  return null;
}

// =============================================
// NOTIFICATION CLICK NAVIGATION
// =============================================

self.addEventListener("notificationclick", (event) => {
  const path = getNotificationPath(
    event.notification
  );

  if (!path) {
    return;
  }

  // Prevent duplicate Firebase click handling
  event.stopImmediatePropagation();

  // Close notification popup
  event.notification.close();

  const targetUrl = new URL(
    path,
    self.location.origin
  ).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      // Find existing admin browser tabs
      const adminWindows = windows.filter((client) => {
        return (
          new URL(client.url).origin ===
          self.location.origin
        );
      });

      // Prefer matching page, otherwise existing tab
      const existingWindow =
        adminWindows.find(
          (client) => client.url === targetUrl
        ) ||
        adminWindows.find(
          (client) => client.focused
        ) ||
        adminWindows[0];

      // =============================================
      // EXISTING ADMIN TAB
      // =============================================

      if (existingWindow) {
        try {
          // Bring existing admin tab into focus
          await existingWindow
            .focus()
            .catch(() => {});

          // Request React Router navigation
          const handled = await new Promise((resolve) => {
            const channel = new MessageChannel();

            const timeout = setTimeout(() => {
              channel.port1.close();
              resolve(false);
            }, 1500);

            channel.port1.onmessage = (event) => {
              clearTimeout(timeout);

              channel.port1.close();

              resolve(event.data === "ok");
            };

            try {
              existingWindow.postMessage(
                {
                  type: "RD_NOTIFICATION_CLICK",
                  path,
                },
                [channel.port2]
              );

            } catch {
              clearTimeout(timeout);

              channel.port1.close();

              resolve(false);
            }
          });

          // React Router handled navigation
          if (handled) {
            return;
          }

          // Fallback if React app is not ready
          const updatedWindow =
            await existingWindow.navigate(
              targetUrl
            );

          if (updatedWindow) {
            await updatedWindow
              .focus()
              .catch(() => {});

            return;
          }

        } catch (error) {
          console.warn(
            "Notification navigation failed:",
            error
          );
        }
      }

      // =============================================
      // NO EXISTING ADMIN TAB
      // =============================================

      // Open a new tab only when reuse is unavailable
      return self.clients.openWindow(targetUrl);

    })()
  );
});

// =============================================
// FIREBASE SDK
// =============================================

importScripts(
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js"
);

// =============================================
// FIREBASE CONFIGURATION
// =============================================

firebase.initializeApp({
  apiKey: "AIzaSyBy2NRkdckzp3NflLJjeo9mP5amUES4VKg",
  authDomain: "r-dream-notifications.firebaseapp.com",
  projectId: "r-dream-notifications",
  storageBucket: "r-dream-notifications.firebasestorage.app",
  messagingSenderId: "219195986682",
  appId: "1:219195986682:web:5c41b750174f415c482f43"
});

// =============================================
// INITIALIZE FIREBASE MESSAGING
// =============================================

const messaging = firebase.messaging();
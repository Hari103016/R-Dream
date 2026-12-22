import { supabase } from "./supabase";

const UNREAD_FILTER = "is_read.eq.false,is_read.is.null";

/* VALIDATE NOTIFICATION ID */

function safeNotificationId(value) {
  const id = Number(value);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid notification ID.");
  }

  return id;
}

/* VALIDATE DELETION RESPONSE */

function deletionCount(value) {
  const count = Number(value);

  if (
    value == null ||
    !Number.isSafeInteger(count) ||
    count < 0
  ) {
    throw new Error(
      "Unexpected notification deletion response."
    );
  }

  return count;
}

/* GET LATEST NOTIFICATIONS */

export async function getNotifications(limit = 20) {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .order("created_at", {
      ascending: false,
      nullsFirst: false,
    })
    .order("id", {
      ascending: false,
    })
    .limit(limit);

  if (error) throw error;

  return data || [];
}

/* ADD NOTIFICATION */

export async function addNotification({
  title,
  message,
  type,
  reference_id = null,
}) {
  const { data, error } = await supabase
    .from("notifications")
    .insert([
      {
        title,
        message,
        type,
        reference_id,
      },
    ])
    .select()
    .single();

  if (error) throw error;

  return data;
}

/* MARK INDIVIDUAL NOTIFICATION AS READ */

export async function markAsRead(id) {
  const { error } = await supabase
    .from("notifications")
    .update({
      is_read: true,
    })
    .eq("id", safeNotificationId(id));

  if (error) throw error;
}

/* MARK ALL NOTIFICATIONS AS READ */

export async function markAllRead() {
  const { error } = await supabase
    .from("notifications")
    .update({
      is_read: true,
    })
    .or(UNREAD_FILTER);

  if (error) throw error;
}

/* DELETE INDIVIDUAL NOTIFICATION */

export async function deleteNotification(id) {
  const { data, error } = await supabase.rpc(
    "rd_admin_delete_notification",
    {
      p_notification_id: safeNotificationId(id),
    }
  );

  if (error) throw error;

  return deletionCount(data);
}

/* PREPARE CLEAR ALL CONFIRMATION */

export async function getNotificationClearPreview() {
  const { data, count, error } = await supabase
    .from("notifications")
    .select("id", {
      count: "exact",
    })
    .order("id", {
      ascending: false,
    })
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  if (!data || !count) {
    return {
      count: 0,
      throughId: null,
    };
  }

  return {
    count,
    throughId: safeNotificationId(data.id),
  };
}

/* CLEAR ALL NOTIFICATIONS */

export async function clearNotifications(throughId) {
  if (throughId == null) {
    const preview =
      await getNotificationClearPreview();

    if (!preview.count) {
      return 0;
    }

    throughId = preview.throughId;
  }

  const { data, error } = await supabase.rpc(
    "rd_admin_clear_notifications",
    {
      p_through_id: safeNotificationId(throughId),
    }
  );

  if (error) throw error;

  return deletionCount(data);
}

/* GET TOTAL UNREAD NOTIFICATION COUNT */

export async function getUnreadCount() {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", {
      count: "exact",
      head: true,
    })
    .or(UNREAD_FILTER);

  if (error) throw error;

  return count ?? 0;
}
import { supabase } from "./supabase";

/* ==========================================
   EXECUTE SUPABASE RPC
========================================== */

async function call(name, params) {
  const { data, error } = await supabase.rpc(
    name,
    params
  );

  if (error) throw error;

  return data;
}

/* ==========================================
   GET PLOT RESERVATIONS
========================================== */

export function listPlotReservations(ventureId) {
  return call("rd_list_plot_reservations", {
    p_venture_id: String(ventureId),
  });
}

/* ==========================================
   RESERVE PLOT
========================================== */

export function reservePlot(
  plotId,
  { name, mobile, hours, notes }
) {
  return call("rd_reserve_plot", {
    p_plot_id: String(plotId),
    p_name: name.trim(),
    p_mobile: mobile.trim(),
    p_hours: Number(hours),
    p_notes: notes.trim(),
  });
}

/* ==========================================
   EXTEND RESERVATION
========================================== */

export function extendPlotReservation(
  reservationId,
  hours
) {
  return call("rd_extend_plot_reservation", {
    p_reservation_id: reservationId,
    p_hours: Number(hours),
  });
}

/* ==========================================
   CANCEL RESERVATION
========================================== */

export function cancelPlotReservation(
  reservationId
) {
  return call("rd_cancel_plot_reservation", {
    p_reservation_id: reservationId,
  });
}

/* ==========================================
   CONVERT RESERVATION TO BOOKING
========================================== */

export function bookPlotsWithReservation(
  p_data,
  reservationId = null
) {
  return call("rd_book_plots", {
    p_data,
    p_reservation_id: reservationId,
  });
}

/* ==========================================
   RESERVATION COUNTDOWN TIMER
========================================== */

export function reservationTimeLeft(
  expiresAt,
  now = Date.now()
) {
  const ms = Date.parse(expiresAt) - now;

  if (!Number.isFinite(ms)) {
    return "Expiry unavailable";
  }

  if (ms <= 0) {
    return "Awaiting expiry release";
  }

  const seconds = Math.ceil(ms / 1000);

  const days = Math.floor(seconds / 86400);

  const hours = Math.floor(
    (seconds % 86400) / 3600
  );

  const minutes = Math.floor(
    (seconds % 3600) / 60
  );

  const secs = seconds % 60;

  return (
    (days ? days + "d " : "") +
    String(hours).padStart(2, "0") +
    ":" +
    String(minutes).padStart(2, "0") +
    ":" +
    String(secs).padStart(2, "0")
  );
}
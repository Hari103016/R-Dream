import { supabase } from "./supabase";

/* VERIFY ADMIN ACCESS */

export async function verifyBookingAdmin() {
  const { data, error } = await supabase.rpc(
    "is_booking_admin"
  );

  if (error) {
    throw new Error(error.message);
  }

  if (data !== true) {
    throw new Error(
      "You do not have booking management access."
    );
  }

  return true;
}

/* FETCH BOOKING REQUESTS */

export async function getBookingRequests() {
  await verifyBookingAdmin();

  const { data: requests, error } = await supabase
    .from("booking_requests")
    .select("*")
    .order("created_at", {
      ascending: false,
    });

  if (error) {
    throw new Error(error.message);
  }

  if (!requests?.length) {
    return [];
  }

  const plotIds = [
    ...new Set(
      requests.map((item) => item.plot_id)
    ),
  ];

  const ventureIds = [
    ...new Set(
      requests.map((item) => item.venture_id)
    ),
  ];

  const [plotsResult, venturesResult] =
    await Promise.all([
      supabase
        .from("plots")
        .select(
          "id, plot_no, plot_size, facing, rate, price, status"
        )
        .in("id", plotIds),

      supabase
        .from("ventures")
        .select(
          "id, venture_name, phase_name, village"
        )
        .in("id", ventureIds),
    ]);

  if (plotsResult.error) {
    throw new Error(plotsResult.error.message);
  }

  if (venturesResult.error) {
    throw new Error(venturesResult.error.message);
  }

  const plotMap = new Map(
    (plotsResult.data || []).map((plot) => [
      String(plot.id),
      plot,
    ])
  );

  const ventureMap = new Map(
    (venturesResult.data || []).map((venture) => [
      String(venture.id),
      venture,
    ])
  );

  return requests.map((request) => ({
    ...request,

    plot:
      plotMap.get(String(request.plot_id)) ||
      null,

    venture:
      ventureMap.get(
        String(request.venture_id)
      ) || null,
  }));
}

/* GET PENDING BOOKING REQUEST COUNT */

export async function getPendingBookingRequestCount() {
  await verifyBookingAdmin();

  const { count, error } = await supabase
    .from("booking_requests")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("status", "Pending");

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}

/* APPROVE REQUEST */

export async function approveBookingRequest(
  requestId,
  remarks = ""
) {
  return reviewBookingRequest(
    requestId,
    "Approved",
    remarks
  );
}

/* REJECT REQUEST */

export async function rejectBookingRequest(
  requestId,
  remarks = ""
) {
  if (!remarks.trim()) {
    throw new Error(
      "Please enter a rejection reason."
    );
  }

  return reviewBookingRequest(
    requestId,
    "Rejected",
    remarks
  );
}

/* REVIEW REQUEST */

async function reviewBookingRequest(
  requestId,
  action,
  remarks
) {
  const { data, error } = await supabase.rpc(
    "review_booking_request",
    {
      p_request_id: requestId,
      p_action: action,
      p_remarks: remarks.trim() || null,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (data !== true) {
    throw new Error(
      "Unable to review booking request."
    );
  }

  return true;
}

/* DELETE BOOKING REQUEST */

export async function deleteBookingRequest(
  requestId
) {
  await verifyBookingAdmin();

  const id = String(requestId ?? "").trim();

  if (!id) {
    throw new Error(
      "Invalid booking request ID."
    );
  }

  const { data, error } = await supabase.rpc(
    "rd_admin_delete_booking_request",
    {
      p_request_id: id,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (data !== true) {
    throw new Error(
      "Request could not be deleted. It may already be approved or removed."
    );
  }

  return true;
}
import { supabase } from "./supabase";

/* =========================================
   VERIFY ADMIN ACCESS
========================================= */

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

/* =========================================
   LOAD ALL BOOKING REQUEST ROWS
========================================= */

async function loadRequestRows() {
  let lastId = null;

  const rows = [];

  while (true) {
    let query = supabase
      .from("booking_requests")
      .select("*")
      .order("id", {
        ascending: true,
      })
      .limit(200);

    if (lastId !== null) {
      query = query.gt("id", lastId);
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(error.message);
    }

    if (!data?.length) {
      break;
    }

    rows.push(...data);

    const next = data[data.length - 1].id;

    if (
      next == null ||
      String(next) === String(lastId)
    ) {
      throw new Error(
        "Unable to complete request loading."
      );
    }

    lastId = next;
  }

  return rows.sort(
    (a, b) =>
      (Date.parse(b.created_at) || 0) -
      (Date.parse(a.created_at) || 0)
  );
}

/* =========================================
   FETCH RELATED TABLE ROWS
========================================= */

async function getRelatedRows(
  table,
  fields,
  ids
) {
  const rows = [];

  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from(table)
      .select(fields)
      .in("id", ids.slice(i, i + 100));

    if (error) {
      throw new Error(error.message);
    }

    rows.push(...(data || []));
  }

  return rows;
}

/* =========================================
   FETCH BOOKING REQUESTS
========================================= */

export async function getBookingRequests() {
  await verifyBookingAdmin();

  const requests = await loadRequestRows();

  if (!requests.length) {
    return [];
  }

  const unique = (key) => [
    ...new Set(
      requests
        .map((item) => item[key])
        .filter(
          (value) =>
            value != null && value !== ""
        )
    ),
  ];

  const plotIds = unique("plot_id");

  const ventureIds = unique("venture_id");

  const [plots, ventures] = await Promise.all([
    getRelatedRows(
      "plots",
      "id, plot_no, plot_size, facing, rate, price, status",
      plotIds
    ),

    getRelatedRows(
      "ventures",
      "id, venture_name, phase_name, village",
      ventureIds
    ),
  ]);

  const plotMap = new Map(
    plots.map((plot) => [
      String(plot.id),
      plot,
    ])
  );

  const ventureMap = new Map(
    ventures.map((venture) => [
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

/* =========================================
   GET PENDING BOOKING REQUEST COUNT
========================================= */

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

/* =========================================
   APPROVE REQUEST
========================================= */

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

/* =========================================
   REJECT REQUEST
========================================= */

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

/* =========================================
   REVIEW REQUEST
========================================= */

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

/* =========================================
   DELETE BOOKING REQUEST
========================================= */

export async function deleteBookingRequest(
  requestId
) {
  await verifyBookingAdmin();

  const id = String(
    requestId ?? ""
  ).trim();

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
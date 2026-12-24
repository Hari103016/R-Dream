import { supabase } from "./supabase";
import { indiaDate } from "./venturePerformanceService";

/* ========================================
   DATE HELPERS
======================================== */

function dayOffset(date, days) {
  const d = new Date(date + "T00:00:00Z");

  d.setUTCDate(d.getUTCDate() + days);

  return d.toISOString().slice(0, 10);
}

export function getDayBounds(date) {
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    indiaDate(date) !== date
  ) {
    throw new Error("Select a valid date.");
  }

  return {
    start: new Date(
      date + "T00:00:00+05:30"
    ).toISOString(),

    end: new Date(
      dayOffset(date, 1) + "T00:00:00+05:30"
    ).toISOString(),

    from: dayOffset(date, -1),

    to: dayOffset(date, 2),
  };
}

/* ========================================
   COUNT CUSTOMER REQUESTS
======================================== */

async function countRequests(table, bounds) {
  const { count, error } = await supabase
    .from(table)
    .select("id", {
      count: "exact",
      head: true,
    })
    .gte("created_at", bounds.start)
    .lt("created_at", bounds.end);

  if (error) {
    throw error;
  }

  if (!Number.isSafeInteger(count)) {
    throw new Error(
      "Record count unavailable."
    );
  }

  return count;
}

/* ========================================
   COUNT DAILY ENQUIRIES
   ADMIN ONLY RPC - 403 ERROR FIX
======================================== */

async function countDailyEnquiries(date) {
  const { data, error } = await supabase.rpc(
    "rd_admin_daily_enquiry_count",
    {
      p_date: date,
    }
  );

  if (error) {
    throw error;
  }

  const count = Number(data);

  if (
    data == null ||
    !Number.isSafeInteger(count) ||
    count < 0
  ) {
    throw new Error(
      "Enquiry count unavailable."
    );
  }

  return count;
}

/* ========================================
   FETCH DAILY RECORDS
======================================== */

async function loadDayRows(
  table,
  column,
  extraFields,
  date,
  bounds
) {
  const result = [];

  let lastId = null;

  while (true) {
    let query = supabase
      .from(table)
      .select(
        ["id", column, ...extraFields].join(",")
      )
      .gte(column, bounds.from)
      .lt(column, bounds.to)
      .order("id", {
        ascending: true,
      })
      .limit(200);

    if (lastId !== null) {
      query = query.gt("id", lastId);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    if (!data?.length) {
      return result;
    }

    for (const row of data) {
      if (indiaDate(row[column]) === date) {
        result.push(row);
      }
    }

    const nextId = data[data.length - 1].id;

    if (
      nextId == null ||
      String(nextId) === String(lastId)
    ) {
      throw new Error(
        "Incomplete " + table + " data."
      );
    }

    lastId = nextId;
  }
}

/* ========================================
   CALCULATE DAILY PAYMENT COLLECTIONS
======================================== */

export function summarizePayments(rows) {
  let paise = 0;

  let invalidAmounts = 0;

  for (const row of rows) {
    const raw = row.amount;

    if (
      raw == null ||
      String(raw).trim() === "" ||
      !Number.isFinite(Number(raw))
    ) {
      invalidAmounts++;
      continue;
    }

    const amount = Math.round(
      Number(raw) * 100
    );

    if (
      !Number.isSafeInteger(amount) ||
      !Number.isSafeInteger(paise + amount)
    ) {
      invalidAmounts++;
      continue;
    }

    paise += amount;
  }

  return {
    payments: rows.length,

    collections: invalidAmounts
      ? null
      : paise / 100,

    invalidAmounts,
  };
}

/* ========================================
   GET DAILY BUSINESS SUMMARY
======================================== */

export async function getDailySummary(
  date = indiaDate()
) {
  const bounds = getDayBounds(date);

  /* FETCH ALL SUMMARY METRICS */

  const jobs = [
    /* NEW CUSTOMER BOOKINGS */

    [
      "newBookings",

      loadDayRows(
        "customers",
        "booking_date",
        [],
        date,
        bounds
      ).then((rows) => rows.length),
    ],

    /* CUSTOMER WEBSITE BOOKING REQUESTS */

    [
      "bookingRequests",

      countRequests(
        "booking_requests",
        bounds
      ),
    ],

    /* CUSTOMER ENQUIRIES - UPDATED RPC */

    [
      "enquiries",

      countDailyEnquiries(date),
    ],

    /* CUSTOMER SITE VISIT REQUESTS */

    [
      "siteVisitRequests",

      countRequests(
        "site_visit_requests",
        bounds
      ),
    ],

    /* PAYMENT DETAILS */

    [
      "paymentDetails",

      loadDayRows(
        "payments",
        "payment_date",
        ["amount"],
        date,
        bounds
      ).then(summarizePayments),
    ],
  ];

  /* EXECUTE ALL DATABASE REQUESTS */

  const results = await Promise.allSettled(
    jobs.map(([, promise]) => promise)
  );

  /* INITIAL SUMMARY */

  const summary = {
    date,

    newBookings: null,

    bookingRequests: null,

    enquiries: null,

    siteVisitRequests: null,

    collections: null,

    payments: null,

    errors: {},
  };

  /* PROCESS RESULTS */

  results.forEach((result, i) => {
    const [key] = jobs[i];

    /* HANDLE INDIVIDUAL QUERY ERRORS */

    if (result.status === "rejected") {
      const message =
        result.reason?.message ||
        String(
          result.reason ||
          "Unable to load records."
        );

      if (key === "paymentDetails") {
        summary.errors.collections = message;

        summary.errors.payments = message;
      } else {
        summary.errors[key] = message;
      }

      return;
    }

    /* PAYMENT DATA */

    if (key === "paymentDetails") {
      const {
        collections,
        payments,
        invalidAmounts,
      } = result.value;

      summary.collections = collections;

      summary.payments = payments;

      if (invalidAmounts) {
        summary.errors.collections =
          invalidAmounts +
          " invalid payment amount(s). Review payment records.";
      }
    } else {
      summary[key] = result.value;
    }
  });

  /* RETURN FINAL SUMMARY */

  return summary;
}
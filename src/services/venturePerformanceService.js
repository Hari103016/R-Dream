import { supabase } from "./supabase";

/* ========================================
   DATABASE FIELDS
======================================== */

const fields = {
  ventures:
    "id,venture_name,village,phase_name",

  plots:
    "id,venture_id,customer_id,status,price",

  customers:
    "id,venture_id,total_amount,amount_paid,balance,booking_date,registration_status",

  payments:
    "id,venture_id,customer_id,amount,payment_date",
};

/* ========================================
   FETCH ALL RECORDS
======================================== */

async function loadAll(table) {
  const result = [];
  let last = null;

  while (true) {
    let query = supabase
      .from(table)
      .select(fields[table])
      .order("id", { ascending: true })
      .limit(200);

    if (last !== null) {
      query = query.gt("id", last);
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(
        `${table}: ${error.message}`
      );
    }

    if (!data?.length) {
      return result;
    }

    result.push(...data);

    const next = data[data.length - 1].id;

    if (
      next == null ||
      String(next) === String(last)
    ) {
      throw new Error(
        `Incomplete ${table} report data.`
      );
    }

    last = next;
  }
}

/* ========================================
   FETCH VENTURE PERFORMANCE DATA
======================================== */

export async function getVenturePerformanceData() {
  const [
    ventures,
    plots,
    customers,
    payments,
  ] = await Promise.all([
    loadAll("ventures"),
    loadAll("plots"),
    loadAll("customers"),
    loadAll("payments"),
  ]);

  return {
    ventures,
    plots,
    customers,
    payments,
  };
}

/* ========================================
   HELPER FUNCTIONS
======================================== */

export const UNASSIGNED = "__unassigned__";

const key = (value) =>
  String(value ?? "").trim();

const norm = (value) =>
  key(value).toLowerCase();

const cents = (value) => {
  if (
    value === "" ||
    value == null ||
    !Number.isFinite(Number(value))
  ) {
    return null;
  }

  const amount = Math.round(
    Number(value) * 100
  );

  return Number.isSafeInteger(amount)
    ? amount
    : null;
};

/* ========================================
   INDIAN DATE FORMAT
======================================== */

export function indiaDate(value = new Date()) {
  if (value == null || value === "") {
    return "";
  }

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    const date = new Date(
      value + "T00:00:00Z"
    );

    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    )
      ? value
      : "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(date);

  const part = (type) =>
    parts.find((p) => p.type === type)?.value;

  return [
    part("year"),
    part("month"),
    part("day"),
  ].join("-");
}

/* ========================================
   DEFAULT REPORT PERIOD
======================================== */

export function initialPeriod() {
  const to = indiaDate();

  const [year, month] = to
    .split("-")
    .map(Number);

  const from = new Date(
    Date.UTC(year, month - 12, 1)
  )
    .toISOString()
    .slice(0, 10);

  return { from, to };
}

/* ========================================
   VENTURE NAME - UPDATED
   USE VILLAGE INSTEAD OF COMPANY NAME
======================================== */

export function ventureName(venture) {
  const name =
    key(venture?.village) ||
    key(venture?.venture_name) ||
    "Unnamed Venture";

  const phase = key(venture?.phase_name);

  return phase &&
    !norm(name).endsWith(norm(phase))
    ? `${name} — ${phase}`
    : name;
}

/* ========================================
   INITIAL PERFORMANCE ROW
======================================== */

function makeRow(id, label) {
  return {
    id,
    label,

    totalPlots: 0,
    available: 0,
    reserved: 0,
    booked: 0,
    sold: 0,
    other: 0,

    plotValue: 0,
    missingPrices: 0,

    customers: 0,
    agreed: 0,
    propertyPaid: 0,
    balance: 0,

    registrationPending: 0,
    registrationCompleted: 0,
    registrationOther: 0,

    financialIssues: 0,

    collections: 0,
    payments: 0,
    newBookings: 0,

    undatedPayments: 0,
    undatedBookings: 0,
    invalidPayments: 0,
    paymentConflicts: 0,
  };
}

/* ========================================
   BUILD VENTURE PERFORMANCE REPORT
======================================== */

export function buildVentureReport(
  data,
  {
    ventureId = "all",
    from = "",
    to = "",
  } = {}
) {
  const rows = new Map();

  /* CREATE VENTURE ROWS */

  for (const venture of data.ventures || []) {
    rows.set(
      key(venture.id),
      makeRow(
        key(venture.id),
        ventureName(venture)
      )
    );
  }

  const known = (value) =>
    rows.has(key(value)) &&
    key(value) !== UNASSIGNED;

  const getRow = (value) => {
    const rowId = known(value)
      ? key(value)
      : UNASSIGNED;

    if (!rows.has(rowId)) {
      rows.set(
        rowId,
        makeRow(
          rowId,
          "Unassigned / needs review"
        )
      );
    }

    return rows.get(rowId);
  };

  /* ========================================
     CALCULATE PLOT INVENTORY
  ======================================== */

  const plotVentures = new Map();

  for (const plot of data.plots || []) {
    const row = getRow(plot.venture_id);

    row.totalPlots++;

    const status = norm(plot.status);

    if (
      [
        "available",
        "reserved",
        "booked",
        "sold",
      ].includes(status)
    ) {
      row[status]++;
    } else {
      row.other++;
    }

    const price = cents(plot.price);

    if (price !== null && price >= 0) {
      row.plotValue += price;
    } else {
      row.missingPrices++;
    }

    const customerId = key(plot.customer_id);

    if (customerId) {
      if (!plotVentures.has(customerId)) {
        plotVentures.set(
          customerId,
          new Set()
        );
      }

      plotVentures.get(customerId).add(
        known(plot.venture_id)
          ? key(plot.venture_id)
          : UNASSIGNED
      );
    }
  }

  /* ========================================
     MONTHLY ACTIVITY
  ======================================== */

  const customerVentures = new Map();

  const monthly = new Map();

  const active = (row) =>
    ventureId === "all" ||
    row.id === ventureId;

  const inPeriod = (date) =>
    !!date &&
    (!from || date >= from) &&
    (!to || date <= to);

  const addMonth = (
    date,
    amount,
    bookings
  ) => {
    const month = date.slice(0, 7);

    if (!monthly.has(month)) {
      monthly.set(month, {
        month,
        collections: 0,
        newBookings: 0,
      });
    }

    const row = monthly.get(month);

    row.collections += amount;
    row.newBookings += bookings;
  };

  /* ========================================
     CUSTOMER FINANCIAL DETAILS
  ======================================== */

  for (
    const customer of data.customers || []
  ) {
    const candidates = new Set(
      plotVentures.get(key(customer.id)) ||
        []
    );

    if (key(customer.venture_id)) {
      candidates.add(
        known(customer.venture_id)
          ? key(customer.venture_id)
          : UNASSIGNED
      );
    }

    const resolved =
      candidates.size === 1
        ? [...candidates][0]
        : UNASSIGNED;

    const row = getRow(resolved);

    customerVentures.set(
      key(customer.id),
      row.id
    );

    row.customers++;

    const total = cents(
      customer.total_amount
    );

    const paid = cents(
      customer.amount_paid
    );

    const balance = cents(
      customer.balance
    );

    if (total !== null && total >= 0) {
      row.agreed += total;
    }

    if (paid !== null && paid >= 0) {
      row.propertyPaid += paid;
    }

    if (balance !== null && balance >= 0) {
      row.balance += balance;
    }

    /* VERIFY FINANCIAL RECORDS */

    if (
      total === null ||
      paid === null ||
      balance === null ||
      total < 0 ||
      paid < 0 ||
      balance < 0 ||
      paid > total ||
      Math.max(total - paid, 0) !== balance
    ) {
      row.financialIssues++;
    }

    /* REGISTRATION STATUS */

    const registration = norm(
      customer.registration_status
    );

    if (
      [
        "completed",
        "registered",
      ].includes(registration)
    ) {
      row.registrationCompleted++;
    } else if (registration === "pending") {
      row.registrationPending++;
    } else {
      row.registrationOther++;
    }

    /* NEW CUSTOMER BOOKINGS */

    const date = indiaDate(
      customer.booking_date
    );

    if (!date) {
      row.undatedBookings++;
    } else if (inPeriod(date)) {
      row.newBookings++;

      if (active(row)) {
        addMonth(date, 0, 1);
      }
    }
  }

  /* ========================================
     PAYMENT COLLECTIONS
  ======================================== */

  for (const payment of data.payments || []) {
    const related = customerVentures.get(
      key(payment.customer_id)
    );

    const explicit = key(
      payment.venture_id
    );

    const row = getRow(
      explicit ? explicit : related
    );

    if (
      explicit &&
      known(explicit) &&
      related &&
      related !== UNASSIGNED &&
      related !== explicit
    ) {
      row.paymentConflicts++;
    }

    const date = indiaDate(
      payment.payment_date
    );

    if (!date) {
      row.undatedPayments++;
      continue;
    }

    const amount = cents(payment.amount);

    if (amount === null) {
      row.invalidPayments++;
      continue;
    }

    if (!inPeriod(date)) {
      continue;
    }

    row.collections += amount;

    row.payments++;

    if (active(row)) {
      addMonth(date, amount, 0);
    }
  }

  /* ========================================
     FILTER SELECTED VENTURE
  ======================================== */

  const selected = [...rows.values()].filter(
    active
  );

  /* ========================================
     CALCULATE OVERALL TOTALS
  ======================================== */

  const totals = makeRow(
    "total",
    "Total"
  );

  for (const row of selected) {
    for (const prop of Object.keys(totals)) {
      if (typeof totals[prop] === "number") {
        totals[prop] += row[prop];
      }
    }
  }

  const actualVentures = selected.filter(
    (row) => row.id !== UNASSIGNED
  );

  /* ========================================
     RETURN FINAL REPORT
  ======================================== */

  return {
    rows: selected,

    totals,

    ventureCount: actualVentures.length,

    months: [...monthly.values()].sort(
      (a, b) =>
        a.month.localeCompare(b.month)
    ),

    unassigned:
      rows.get(UNASSIGNED) || null,
  };
}

/* ========================================
   CURRENCY FORMATTING
======================================== */

export const rupees = (paise) =>
  Number(paise || 0) / 100;

export const formatRupees = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rupees(paise));
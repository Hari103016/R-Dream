import { supabase } from "./supabase";
import "./DuplicateWarning.css";

/* NORMALIZE MOBILE NUMBER */

export function normalizeMobile(value) {
  let digits = String(value ?? "")
    .trim()
    .replace(/[^0-9]/g, "");

  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 13 && digits.startsWith("091")) {
    digits = digits.slice(3);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  return /^\d{10}$/.test(digits) ? digits : "";
}

/* NORMALIZE EMAIL */

export function normalizeEmail(value) {
  const email = String(value ?? "")
    .trim()
    .toLowerCase();

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : "";
}

const normal = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const id = (value) =>
  String(value ?? "").trim();

const phones = (row) =>
  [
    row.mobile,
    row.alternate_mobile,
    row.customers?.mobile,
  ]
    .map(normalizeMobile)
    .filter(Boolean);

/* CHECK SAME CONTACT */

export function sameContact(a, b) {
  const numbers = new Set(phones(a));
  const email = normalizeEmail(a.email);

  return (
    phones(b).some((phone) => numbers.has(phone)) ||
    (!!email && email === normalizeEmail(b.email))
  );
}

/* FIND MATCHING CONTACTS */

export function contactMatches(
  record,
  rows,
  excludeId = null
) {
  return (rows || []).filter(
    (row) =>
      (excludeId === null ||
        id(row.id) !== id(excludeId)) &&
      sameContact(record, row)
  );
}

/* FIND DUPLICATE BOOKING REQUESTS */

export function bookingMatches(record, rows) {
  if (
    normal(record.status) !== "pending" ||
    !id(record.plot_id) ||
    !id(record.venture_id)
  ) {
    return [];
  }

  return contactMatches(
    record,
    rows,
    record.id
  ).filter(
    (row) =>
      normal(row.status) === "pending" &&
      id(row.plot_id) === id(record.plot_id) &&
      id(row.venture_id) === id(record.venture_id)
  );
}

/* CHECK ACTIVE SITE VISIT */

export function isActiveVisit(row) {
  return [
    "pending",
    "confirmed",
    "scheduled",
    "rescheduled",
  ].includes(normal(row.status));
}

const timeKey = (value) =>
  /^\d{2}:\d{2}/.test(String(value || ""))
    ? String(value).slice(0, 5)
    : "";

/* FIND DUPLICATE SITE VISITS */

export function visitMatches(
  record,
  rows,
  {
    excludeId = null,
    excludeRequestId = null,
  } = {}
) {
  const venture = normal(
    record.venture_name || record.venture
  );

  const date = String(record.visit_date || "")
    .slice(0, 10);

  const time = timeKey(record.visit_time);

  if (
    !isActiveVisit(record) ||
    !venture ||
    !date ||
    !time
  ) {
    return [];
  }

  return (rows || []).filter((row) => {
    if (
      excludeId != null &&
      id(row.id) === id(excludeId)
    ) {
      return false;
    }

    if (
      excludeRequestId != null &&
      id(row.request_id) === id(excludeRequestId)
    ) {
      return false;
    }

    if (!isActiveVisit(row)) {
      return false;
    }

    return (
      normal(row.venture_name || row.venture) === venture &&
      String(row.visit_date || "").slice(0, 10) === date &&
      timeKey(row.visit_time) === time &&
      (
        sameContact(record, row) ||
        (
          !!id(record.customer_id) &&
          id(record.customer_id) === id(row.customer_id)
        )
      )
    );
  });
}

/* ALLOWED DATABASE TABLES */

const ALLOWED = {
  customers:
    "id,name,mobile,alternate_mobile,email,plot_no,venture_id,status",

  leads:
    "id,name,mobile,alternate_mobile,status,venture_id",

  site_visits:
    "id,visitor_name,customer_id,mobile,alternate_mobile,email,venture_name,visit_date,visit_time,status,request_id,customers(mobile)",
};

/* FETCH RECORDS FOR DUPLICATE CHECK */

export async function getDuplicateRecords(table) {
  if (
    !Object.prototype.hasOwnProperty.call(ALLOWED, table)
  ) {
    throw new Error("Unsupported duplicate check");
  }

  const result = [];
  let last = null;

  while (true) {
    let query = supabase
      .from(table)
      .select(ALLOWED[table])
      .order("id", { ascending: true })
      .limit(200);

    if (last !== null) {
      query = query.gt("id", last);
    }

    const { data, error } = await query;

    if (error) throw error;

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
        "Unable to complete duplicate check"
      );
    }

    last = next;
  }
}

/* FIND DUPLICATE CUSTOMERS */

export async function findDuplicateCustomers(
  record,
  excludeId = null
) {
  const customers = await getDuplicateRecords(
    "customers"
  );

  return contactMatches(
    record,
    customers,
    excludeId
  );
}

/* DUPLICATE WARNING POPUP */

export function confirmPossibleDuplicates(
  matches,
  {
    title = "Possible Duplicate Found!",
    message =
      "A matching record already exists. Review it before continuing.",
    continueLabel = "Continue Anyway",
    customerLinks = false,
  } = {}
) {
  if (!matches?.length) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");

    dialog.className = "rddup-dialog";

    dialog.setAttribute(
      "aria-labelledby",
      "rddup-title"
    );

    dialog.setAttribute(
      "aria-describedby",
      "rddup-description"
    );

    function make(tag, text, className) {
      const element = document.createElement(tag);

      if (text != null) {
        element.textContent = text;
      }

      if (className) {
        element.className = className;
      }

      return element;
    }

    /* WARNING ICON */

    const icon = make(
      "div",
      "!",
      "rddup-icon"
    );

    icon.setAttribute("aria-hidden", "true");

    /* POPUP TITLE */

    const titleElement = make("h2", title);

    titleElement.id = "rddup-title";

    const description = make(
      "p",
      message,
      "rddup-description"
    );

    description.id = "rddup-description";

    /* MATCHING RECORDS */

    const list = make(
      "div",
      null,
      "rddup-list"
    );

    for (const row of matches.slice(0, 20)) {
      const item = make(
        "div",
        null,
        "rddup-item"
      );

      item.append(
        make(
          "strong",
          row.name ||
            row.customer_name ||
            row.visitor_name ||
            row.full_name ||
            "Matching record"
        )
      );

      const details = [
        row._duplicateSource,

        row.id != null
          ? "#" + row.id
          : null,

        row.mobile || row.customers?.mobile,

        row.plot_no
          ? "Plot " + row.plot_no
          : null,

        row.venture_name || row.venture,

        row.visit_date,

        row.visit_time?.slice(0, 5),

        row.status,
      ].filter(Boolean);

      item.append(
        make("small", details.join(" · "))
      );

      /* VIEW CUSTOMER BUTTON */

      if (
        customerLinks &&
        row.id != null &&
        (
          !row._duplicateSource ||
          row._duplicateSource === "Customer"
        )
      ) {
        const link = make(
          "a",
          "View Customer"
        );

        link.href =
          "/customer/" +
          encodeURIComponent(String(row.id));

        link.target = "_blank";
        link.rel = "noopener noreferrer";

        item.append(link);
      }

      list.append(item);
    }

    if (matches.length > 20) {
      list.append(
        make(
          "small",
          "+" +
            (matches.length - 20) +
            " additional matches"
        )
      );
    }

    /* ACTION BUTTONS */

    const actions = make(
      "div",
      null,
      "rddup-actions"
    );

    const cancel = make(
      "button",
      "Cancel",
      "rddup-back"
    );

    const proceed = make(
      "button",
      continueLabel,
      "rddup-continue"
    );

    cancel.type = "button";
    proceed.type = "button";

    cancel.autofocus = true;

    actions.append(cancel, proceed);

    dialog.append(
      icon,
      titleElement,
      description,
      list,
      actions
    );

    let resolved = false;

    function finish(accepted) {
      if (resolved) return;

      resolved = true;

      if (dialog.open) {
        dialog.close();
      }

      dialog.remove();

      resolve(accepted);
    }

    cancel.addEventListener(
      "click",
      () => finish(false)
    );

    proceed.addEventListener(
      "click",
      () => finish(true)
    );

    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();

      finish(false);
    });

    dialog.addEventListener(
      "close",
      () => finish(false)
    );

    document.body.append(dialog);

    try {
      dialog.showModal();
    } catch {
      finish(false);
    }
  });
}
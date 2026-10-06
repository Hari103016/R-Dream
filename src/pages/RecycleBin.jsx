import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Trash2,
  RotateCcw,
  Search,
  RefreshCw,
  User,
  CreditCard,
  FileText,
  Database,
  AlertTriangle,
  X,
  ShieldCheck,
  Clock3,
  Users,
  Map,
  ClipboardList,
  Building2,
  Phone,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import { supabase } from "../services/supabase";

import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";

import "./RecycleBin.css";


/* =========================================================
   HELPERS
========================================================= */

function formatDate(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}


function getDaysRemaining(expiresAt) {
  if (!expiresAt) {
    return null;
  }

  const expiry = new Date(expiresAt).getTime();
  const now = Date.now();

  if (Number.isNaN(expiry)) {
    return null;
  }

  const difference = expiry - now;

  if (difference <= 0) {
    return 0;
  }

  return Math.ceil(
    difference / (1000 * 60 * 60 * 24)
  );
}


function getEntityLabel(type) {
  switch (type) {
    case "customer":
      return "Customer";

    case "lead":
      return "Lead";

    case "plot":
      return "Plot";

    case "payment":
      return "Payment";

    case "document":
      return "Document";

    case "site_visit":
      return "Site Visit";

    case "follow_up":
      return "Follow-up";

    case "lead_activity":
      return "Lead Activity";

    case "venture":
      return "Venture";

    case "booking":
      return "Booking";

    default:
      return type
        ? String(type)
            .replace(/_/g, " ")
            .replace(/\b\w/g, (letter) =>
              letter.toUpperCase()
            )
        : "Record";
  }
}


function getEntityIcon(type) {
  switch (type) {
    case "customer":
      return User;

    case "lead":
      return Users;

    case "plot":
      return Map;

    case "payment":
      return CreditCard;

    case "document":
      return FileText;

    case "site_visit":
      return ClipboardList;

    case "follow_up":
      return Phone;

    case "lead_activity":
      return ClipboardList;

    case "venture":
      return Building2;

    case "booking":
      return ClipboardList;

    default:
      return Database;
  }
}


function getRecordName(item) {
  const data = item?.record_data || {};
  const type = item?.entity_type;

  if (type === "plot") {
    return data.plot_no
      ? `Plot ${data.plot_no}`
      : data.plot_number
      ? `Plot ${data.plot_number}`
      : "Plot Record";
  }

  if (type === "venture") {
    return (
      data.venture_name ||
      data.name ||
      "Venture Record"
    );
  }

  if (type === "lead") {
    return (
      data.name ||
      data.customer_name ||
      "Lead Record"
    );
  }

  if (type === "customer") {
    return (
      data.name ||
      data.customer_name ||
      "Customer Record"
    );
  }

  if (type === "payment") {
    return (
      data.payment_type ||
      data.title ||
      "Payment Record"
    );
  }

  return (
    data.name ||
    data.customer_name ||
    data.title ||
    data.plot_no ||
    data.plot_number ||
    `${getEntityLabel(type)} Record`
  );
}


function getRecordSecondary(item) {
  const data = item?.record_data || {};
  const type = item?.entity_type;

  if (type === "customer") {
    return [
      data.mobile,
      data.plot_no
        ? `Plot ${data.plot_no}`
        : null,
    ]
      .filter(Boolean)
      .join(" • ");
  }

  if (type === "lead") {
    return [
      data.mobile,
      data.source,
      data.status,
    ]
      .filter(Boolean)
      .join(" • ");
  }

  if (type === "plot") {
    return [
      data.plot_size
        ? `${data.plot_size} Sq.Yds`
        : null,
      data.facing,
      data.status,
    ]
      .filter(Boolean)
      .join(" • ");
  }

  if (type === "payment") {
    return data.amount
      ? `₹${Number(data.amount).toLocaleString(
          "en-IN"
        )}`
      : "";
  }

  if (type === "document") {
    return (
      data.document_name ||
      data.file_name ||
      data.document_type ||
      ""
    );
  }

  if (type === "site_visit") {
    return [
      data.customer_name,
      data.visit_date,
      data.status,
    ]
      .filter(Boolean)
      .join(" • ");
  }

  if (type === "follow_up") {
    return [
      data.customer_name,
      data.next_follow_up,
      data.status,
    ]
      .filter(Boolean)
      .join(" • ");
  }

  if (type === "lead_activity") {
    return [
      data.activity_type,
      data.status,
    ]
      .filter(Boolean)
      .join(" • ");
  }

  if (type === "venture") {
    return [
      data.village,
      data.phase_name,
    ]
      .filter(Boolean)
      .join(" • ");
  }

  return [
    data.mobile,
    data.status,
  ]
    .filter(Boolean)
    .join(" • ");
}


/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function RecycleBin() {
  const navigate = useNavigate();

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [selectedRecord, setSelectedRecord] =
    useState(null);

  const [actionLoading, setActionLoading] =
    useState(false);

  const [notice, setNotice] = useState(null);

  const [sidebarOpen, setSidebarOpen] =
    useState(false);


  /* =======================================================
     LOAD RECYCLE BIN
  ======================================================= */

  const loadRecords = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const {
          data,
          error,
        } = await supabase
          .from("recycle_bin")
          .select("*")
          .order("deleted_at", {
            ascending: false,
          });

        if (error) {
          throw error;
        }

        setRecords(data || []);
      } catch (error) {
        console.error(
          "Recycle Bin Load Error:",
          error
        );

        setNotice({
          type: "error",
          title: "Unable to load Recycle Bin",
          message:
            error?.message ||
            "Please check your Supabase table and permissions.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );


  useEffect(() => {
    loadRecords();
  }, [loadRecords]);


  /* =======================================================
     FILTERED RECORDS
  ======================================================= */

  const filteredRecords = useMemo(() => {
    const value = search
      .trim()
      .toLowerCase();

    return records.filter((item) => {
      const matchesType =
        filter === "All" ||
        item.entity_type === filter;

      if (!matchesType) {
        return false;
      }

      if (!value) {
        return true;
      }

      const name = getRecordName(item)
        .toLowerCase();

      const secondary = getRecordSecondary(item)
        .toLowerCase();

      const type = getEntityLabel(
        item.entity_type
      ).toLowerCase();

      const originalId = String(
        item.original_id || ""
      ).toLowerCase();

      const tableName = String(
        item.table_name || ""
      ).toLowerCase();

      return (
        name.includes(value) ||
        secondary.includes(value) ||
        type.includes(value) ||
        originalId.includes(value) ||
        tableName.includes(value)
      );
    });
  }, [records, search, filter]);


  /* =======================================================
     COUNTS
  ======================================================= */

  const totalCount = records.length;

  const customerCount = records.filter(
    (item) =>
      item.entity_type === "customer"
  ).length;

  const leadCount = records.filter(
    (item) =>
      item.entity_type === "lead"
  ).length;

  const paymentCount = records.filter(
    (item) =>
      item.entity_type === "payment"
  ).length;


  /* =======================================================
     RESTORE CUSTOMER
     CUSTOMER HAS SPECIAL RELATED DATA
  ======================================================= */

  async function restoreCustomer(item) {
    const customer =
      item.record_data || {};

    const related =
      item.related_data || {};

    const payments = Array.isArray(
      related.payments
    )
      ? related.payments
      : [];

    const plots = Array.isArray(
      related.plots
    )
      ? related.plots
      : [];

    const siteVisits = Array.isArray(
      related.site_visits
    )
      ? related.site_visits
      : [];

    const followUps = Array.isArray(
      related.follow_ups
    )
      ? related.follow_ups
      : [];


    /* CUSTOMER */

    const {
      error: customerError,
    } = await supabase
      .from("customers")
      .insert(customer);

    if (customerError) {
      throw customerError;
    }


    /* PAYMENTS */

    if (payments.length > 0) {
      const {
        error,
      } = await supabase
        .from("payments")
        .insert(payments);

      if (error) {
        console.error(
          "Payment restore error:",
          error
        );
      }
    }


    /* PLOTS */

    for (const plot of plots) {
      const {
        error,
      } = await supabase
        .from("plots")
        .update(plot)
        .eq("id", plot.id);

      if (error) {
        console.error(
          "Plot restore error:",
          error
        );
      }
    }


    /* SITE VISITS */

    if (siteVisits.length > 0) {
      const {
        error,
      } = await supabase
        .from("site_visits")
        .insert(siteVisits);

      if (error) {
        console.error(
          "Site visit restore error:",
          error
        );
      }
    }


    /* FOLLOW UPS */

    if (followUps.length > 0) {
      const {
        error,
      } = await supabase
        .from("follow_ups")
        .insert(followUps);

      if (error) {
        console.error(
          "Follow-up restore error:",
          error
        );
      }
    }
  }


  /* =======================================================
     GENERIC RESTORE
     
     Uses table_name saved by the database trigger.
     This avoids hard-coding nonexistent tables.
  ======================================================= */

  async function restoreGenericRecord(item) {
    const tableName = item?.table_name;

    if (!tableName) {
      throw new Error(
        "The deleted record does not contain its original table name."
      );
    }

    const blockedTables = [
      "recycle_bin",
    ];

    if (
      blockedTables.includes(tableName)
    ) {
      throw new Error(
        `Restore is not allowed for ${tableName}.`
      );
    }

    const recordData =
      item.record_data || {};

    const {
      error,
    } = await supabase
      .from(tableName)
      .insert(recordData);

    if (error) {
      throw error;
    }
  }


  /* =======================================================
     RESTORE SINGLE RECORD
  ======================================================= */

  async function restoreRecord(item) {
    if (!item) {
      return;
    }

    setActionLoading(true);

    try {
      if (
        item.entity_type ===
        "customer"
      ) {
        await restoreCustomer(item);
      } else {
        await restoreGenericRecord(
          item
        );
      }


      /* REMOVE FROM RECYCLE BIN */

      const {
        error: deleteError,
      } = await supabase
        .from("recycle_bin")
        .delete()
        .eq("id", item.id);

      if (deleteError) {
        throw deleteError;
      }


      setRecords((current) =>
        current.filter(
          (record) =>
            record.id !== item.id
        )
      );

      setSelectedRecord(null);

      setNotice({
        type: "success",
        title: "Record restored",
        message:
          `${getEntityLabel(
            item.entity_type
          )} has been restored successfully.`,
      });
    } catch (error) {
      console.error(
        "Restore Error:",
        error
      );

      setNotice({
        type: "error",
        title: "Restore failed",
        message:
          error?.message ||
          "The record could not be restored.",
      });
    } finally {
      setActionLoading(false);
    }
  }


  /* =======================================================
     PERMANENT DELETE
  ======================================================= */

  async function permanentlyDelete(
    item
  ) {
    if (!item) {
      return;
    }

    setActionLoading(true);

    try {
      const {
        error,
      } = await supabase
        .from("recycle_bin")
        .delete()
        .eq("id", item.id);

      if (error) {
        throw error;
      }

      setRecords((current) =>
        current.filter(
          (record) =>
            record.id !== item.id
        )
      );

      setSelectedRecord(null);

      setNotice({
        type: "success",
        title: "Permanently deleted",
        message:
          `${getEntityLabel(
            item.entity_type
          )} was permanently removed from the Recycle Bin.`,
      });
    } catch (error) {
      console.error(
        "Permanent Delete Error:",
        error
      );

      setNotice({
        type: "error",
        title: "Delete failed",
        message:
          error?.message ||
          "The record could not be permanently deleted.",
      });
    } finally {
      setActionLoading(false);
    }
  }


  /* =======================================================
     CONFIRM ACTION
  ======================================================= */

  function askRestore(item) {
    setSelectedRecord({
      ...item,
      action: "restore",
    });
  }


  function askPermanentDelete(item) {
    setSelectedRecord({
      ...item,
      action: "delete",
    });
  }


  async function confirmAction() {
    if (!selectedRecord) {
      return;
    }

    if (
      selectedRecord.action ===
      "restore"
    ) {
      await restoreRecord(
        selectedRecord
      );
    } else {
      await permanentlyDelete(
        selectedRecord
      );
    }
  }


  /* =======================================================
     LOADING
  ======================================================= */

  if (loading) {
    return (
      <div className="recycle-page">
        <Sidebar
          isOpen={sidebarOpen}
          setIsOpen={setSidebarOpen}
        />

        <main className="recycle-main">
          <Topbar
            onMenuClick={() =>
              setSidebarOpen(true)
            }
          />

          <div className="recycle-loading">
            <div className="recycle-spinner" />

            <h2>
              Loading Recycle Bin
            </h2>

            <p>
              Loading deleted CRM records...
            </p>
          </div>
        </main>
      </div>
    );
  }


  /* =======================================================
     MAIN UI
  ======================================================= */

  return (
    <div className="recycle-page">

      <Sidebar
        isOpen={sidebarOpen}
        setIsOpen={setSidebarOpen}
      />


      <main className="recycle-main">

        <Topbar
          onMenuClick={() =>
            setSidebarOpen(true)
          }
        />


        <div className="recycle-content">

          {/* BACK */}

          <button
            type="button"
            className="recycle-back"
            onClick={() =>
              navigate("/dashboard")
            }
          >
            ← Back to Dashboard
          </button>


          {/* HERO */}

          <section className="recycle-hero">

            <div>

              <div className="recycle-eyebrow">
                R DREAM INFRA DEVELOPERS
              </div>

              <h1>
                Recycle Bin
              </h1>

              <p>
                Recover deleted CRM records
                or permanently remove them.
              </p>

              <div className="recycle-safe">
                <ShieldCheck size={16} />

                <span>
                  Deleted records are kept
                  separately for 30 days.
                </span>
              </div>

            </div>


            <div className="recycle-hero-icon">
              <Trash2 size={42} />
            </div>

          </section>


          {/* STATISTICS */}

          <section className="recycle-stats">

            <div className="recycle-stat">

              <div className="recycle-stat-icon">
                <Database size={20} />
              </div>

              <div>
                <span>
                  Total Deleted
                </span>

                <strong>
                  {totalCount}
                </strong>
              </div>

            </div>


            <div className="recycle-stat">

              <div className="recycle-stat-icon customer">
                <User size={20} />
              </div>

              <div>
                <span>
                  Customers
                </span>

                <strong>
                  {customerCount}
                </strong>
              </div>

            </div>


            <div className="recycle-stat">

              <div className="recycle-stat-icon lead">
                <Users size={20} />
              </div>

              <div>
                <span>
                  Leads
                </span>

                <strong>
                  {leadCount}
                </strong>
              </div>

            </div>


            <div className="recycle-stat">

              <div className="recycle-stat-icon payment">
                <CreditCard size={20} />
              </div>

              <div>
                <span>
                  Payments
                </span>

                <strong>
                  {paymentCount}
                </strong>
              </div>

            </div>

          </section>


          {/* TOOLBAR */}

          <section className="recycle-toolbar">

            <div className="recycle-search">

              <Search size={18} />

              <input
                type="text"
                value={search}
                onChange={(event) =>
                  setSearch(
                    event.target.value
                  )
                }
                placeholder="Search deleted records..."
              />

              {search && (
                <button
                  type="button"
                  onClick={() =>
                    setSearch("")
                  }
                >
                  <X size={16} />
                </button>
              )}

            </div>


            <div className="recycle-filters">

              <select
                value={filter}
                onChange={(event) =>
                  setFilter(
                    event.target.value
                  )
                }
              >

                <option value="All">
                  All Records
                </option>

                <option value="customer">
                  Customers
                </option>

                <option value="lead">
                  Leads
                </option>

                <option value="plot">
                  Plots
                </option>

                <option value="payment">
                  Payments
                </option>

                <option value="document">
                  Documents
                </option>

                <option value="site_visit">
                  Site Visits
                </option>

                <option value="follow_up">
                  Follow-ups
                </option>

                <option value="lead_activity">
                  Lead Activities
                </option>

                <option value="venture">
                  Ventures
                </option>

              </select>


              <button
                type="button"
                className="recycle-refresh"
                onClick={() =>
                  loadRecords(true)
                }
                disabled={refreshing}
              >

                <RefreshCw
                  size={17}
                  className={
                    refreshing
                      ? "recycle-spin"
                      : ""
                  }
                />

                Refresh

              </button>

            </div>

          </section>


          {/* RECORDS */}

          <section className="recycle-card">

            <div className="recycle-card-header">

              <div>

                <h2>
                  Deleted Records
                </h2>

                <p>
                  {filteredRecords.length} record
                  {filteredRecords.length === 1
                    ? ""
                    : "s"} found
                </p>

              </div>


              <div className="recycle-readonly">

                <ShieldCheck size={15} />

                Protected Area

              </div>

            </div>


            {filteredRecords.length === 0 ? (

              <div className="recycle-empty">

                <div className="recycle-empty-icon">
                  <Trash2 size={34} />
                </div>

                <h3>
                  Recycle Bin is Empty
                </h3>

                <p>
                  Deleted CRM records will
                  appear here.
                </p>

              </div>

            ) : (

              <div className="recycle-table-wrap">

                <table className="recycle-table">

                  <thead>

                    <tr>
                      <th>Record</th>
                      <th>Type</th>
                      <th>Deleted On</th>
                      <th>Expires On</th>
                      <th>Original ID</th>
                      <th>Actions</th>
                    </tr>

                  </thead>


                  <tbody>

                    {filteredRecords.map(
                      (item) => {

                        const Icon =
                          getEntityIcon(
                            item.entity_type
                          );

                        const daysRemaining =
                          getDaysRemaining(
                            item.expires_at
                          );

                        return (
                          <tr
                            key={item.id}
                          >

                            {/* RECORD */}

                            <td>

                              <div className="recycle-record">

                                <div className="recycle-record-icon">
                                  <Icon size={18} />
                                </div>

                                <div>

                                  <strong>
                                    {getRecordName(
                                      item
                                    )}
                                  </strong>

                                  <span>
                                    {getRecordSecondary(
                                      item
                                    )}
                                  </span>

                                </div>

                              </div>

                            </td>


                            {/* TYPE */}

                            <td>

                              <span
                                className={`recycle-type ${item.entity_type}`}
                              >
                                {getEntityLabel(
                                  item.entity_type
                                )}
                              </span>

                            </td>


                            {/* DELETED */}

                            <td>

                              <div className="recycle-date">

                                <Clock3
                                  size={15}
                                />

                                {formatDate(
                                  item.deleted_at
                                )}

                              </div>

                            </td>


                            {/* EXPIRY */}

                            <td>

                              <div className="recycle-expiry">

                                <strong>
                                  {formatDate(
                                    item.expires_at
                                  )}
                                </strong>

                                <span
                                  className={
                                    daysRemaining !==
                                      null &&
                                    daysRemaining <=
                                      5
                                      ? "danger"
                                      : ""
                                  }
                                >
                                  {daysRemaining ===
                                  null
                                    ? "30-day retention"
                                    : daysRemaining ===
                                      0
                                    ? "Expires now"
                                    : `${daysRemaining} day${
                                        daysRemaining ===
                                        1
                                          ? ""
                                          : "s"
                                      } remaining`}
                                </span>

                              </div>

                            </td>


                            {/* ORIGINAL ID */}

                            <td>

                              <code>
                                {item.original_id ||
                                  "-"}
                              </code>

                            </td>


                            {/* ACTIONS */}

                            <td>

                              <div className="recycle-actions">

                                <button
                                  type="button"
                                  className="restore-button"
                                  onClick={() =>
                                    askRestore(
                                      item
                                    )
                                  }
                                  disabled={
                                    actionLoading
                                  }
                                >
                                  <RotateCcw
                                    size={16}
                                  />

                                  Restore
                                </button>


                                <button
                                  type="button"
                                  className="delete-button"
                                  onClick={() =>
                                    askPermanentDelete(
                                      item
                                    )
                                  }
                                  disabled={
                                    actionLoading
                                  }
                                >
                                  <Trash2
                                    size={16}
                                  />

                                  Delete
                                </button>

                              </div>

                            </td>

                          </tr>
                        );
                      }
                    )}

                  </tbody>

                </table>

              </div>

            )}

          </section>


          {/* INFORMATION */}

          <section className="recycle-info">

            <AlertTriangle size={19} />

            <div>

              <strong>
                Important
              </strong>

              <p>
                Deleted records remain in the
                Recycle Bin for 30 days. You can
                restore them during this period
                or permanently delete them.
                Expired records are automatically
                removed by Supabase.
              </p>

            </div>

          </section>

        </div>

      </main>


      {/* =================================================
          CONFIRMATION MODAL
      ================================================= */}

      {selectedRecord && (

        <div
          className="recycle-modal-overlay"
          onClick={() =>
            !actionLoading &&
            setSelectedRecord(null)
          }
        >

          <div
            className="recycle-modal"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            <button
              type="button"
              className="recycle-modal-close"
              onClick={() =>
                !actionLoading &&
                setSelectedRecord(null)
              }
              disabled={actionLoading}
            >
              <X size={18} />
            </button>


            <div
              className={`recycle-modal-icon ${
                selectedRecord.action ===
                "restore"
                  ? "restore"
                  : "delete"
              }`}
            >

              {selectedRecord.action ===
              "restore" ? (
                <RotateCcw size={26} />
              ) : (
                <Trash2 size={26} />
              )}

            </div>


            <h2>

              {selectedRecord.action ===
              "restore"
                ? "Restore Record?"
                : "Permanently Delete?"}

            </h2>


            <p>

              {selectedRecord.action ===
              "restore"
                ? `Restore ${getRecordName(
                    selectedRecord
                  )} to the active CRM?`
                : `Permanently delete ${getRecordName(
                    selectedRecord
                  )}? This cannot be undone.`}

            </p>


            <div className="recycle-modal-record">

              <strong>
                {getEntityLabel(
                  selectedRecord.entity_type
                )}
              </strong>

              <span>
                {getRecordName(
                  selectedRecord
                )}
              </span>

            </div>


            <div className="recycle-modal-buttons">

              <button
                type="button"
                className="modal-cancel"
                onClick={() =>
                  setSelectedRecord(null)
                }
                disabled={actionLoading}
              >
                Cancel
              </button>


              <button
                type="button"
                className={
                  selectedRecord.action ===
                  "restore"
                    ? "modal-restore"
                    : "modal-delete"
                }
                onClick={
                  confirmAction
                }
                disabled={actionLoading}
              >

                {actionLoading ? (
                  <>
                    <span className="button-spinner" />
                    Processing...
                  </>
                ) : selectedRecord.action ===
                  "restore" ? (
                  <>
                    <RotateCcw size={16} />
                    Restore
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    Permanently Delete
                  </>
                )}

              </button>

            </div>

          </div>

        </div>

      )}


      {/* =================================================
          NOTICE
      ================================================= */}

      {notice && (

        <div
          className="recycle-modal-overlay"
          onClick={() =>
            setNotice(null)
          }
        >

          <div
            className={`recycle-notice ${notice.type}`}
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            <div className="notice-icon">

              {notice.type ===
              "success" ? (
                <ShieldCheck size={25} />
              ) : (
                <AlertTriangle size={25} />
              )}

            </div>


            <div>

              <h3>
                {notice.title}
              </h3>

              <p>
                {notice.message}
              </p>

            </div>


            <button
              type="button"
              onClick={() =>
                setNotice(null)
              }
            >
              <X size={17} />
            </button>

          </div>

        </div>

      )}

    </div>
  );
}
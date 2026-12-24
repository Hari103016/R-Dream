
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardList,
  Clock3,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  Eye,
  X,
  UserRound,
  MapPin,
  Wallet,
  CalendarDays,
  Trash2,
} from "lucide-react";

import { toast } from "react-toastify";
import Swal from "sweetalert2";

import {
  getBookingRequests,
  approveBookingRequest,
  rejectBookingRequest,
  deleteBookingRequest,
} from "../services/bookingRequestService";

import { useSuccessPopup } from "../context/SuccessPopupContext";
import { supabase } from "../services/supabase";

import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";

import { bookingMatches, findDuplicateCustomers, confirmPossibleDuplicates } from "../services/duplicateService";
import "./BookingRequests.css";
import "./BookingRequestsPopup.css";

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });

function bookingDay(value = new Date()) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(date);
  const get = type => parts.find(p => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(bookingDay(value) + "T00:00:00+05:30");
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function ventureName(request) {
  const village = request.venture?.village?.trim();
  const phase = request.venture?.phase_name?.trim();

  return (
    [village || "Unknown Venture", phase]
      .filter(Boolean)
      .join(" — ")
  );
}

function Detail({ label, value, full = false }) {
  return (
    <div className={`br-detail ${full ? "br-full" : ""}`}>
      <span>{label}</span>
      <strong>{value || "—"}</strong>
    </div>
  );
}

function Status({ value }) {
  return (
    <span
      className={`br-status br-status-${String(
        value || ""
      ).toLowerCase()}`}
    >
      <span className="br-status-dot" />
      {value || "Unknown"}
    </span>
  );
}

/* DELETE CONFIRMATION — matches the existing R Dream popup theme */
function DeleteBookingDialog({ request, busy, onClose, onConfirm }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="br-delete-dialog"
      role="alertdialog"
      aria-labelledby="br-delete-title"
      aria-describedby="br-delete-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <button
        type="button"
        className="br-delete-close"
        disabled={busy}
        aria-label="Close confirmation"
        onClick={onClose}
      >
        <X size={20} />
      </button>
      <div className="br-delete-emblem">
        <Trash2 size={43} strokeWidth={1.7} />
      </div>
      <h2 id="br-delete-title">Delete Booking Request?</h2>
      <p id="br-delete-description">
        Permanently delete request #BR-{request.id} for {request.customer_name}?
        This cannot be undone.
      </p>
      <div className="br-delete-dialog-actions">
        <button type="button" autoFocus disabled={busy}
          className="br-delete-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="button" disabled={busy}
          className="br-delete-confirm" onClick={onConfirm}>
          <Trash2 size={16} />
          {busy ? "Deleting..." : "Delete Request"}
        </button>
      </div>
    </dialog>
  );
}

export default function BookingRequests() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [processing, setProcessing] = useState(false);

  const [search, setSearch] = useState("");
  const [ventureFilter, setVentureFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const datedRequests = useMemo(() => requests.filter(request => !dateFilter || bookingDay(request.created_at) === dateFilter), [requests, dateFilter]);

  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState("");
  const showSuccess = useSuccessPopup();
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteBusyRef = useRef(false);
  const reviewBusyRef = useRef(false);
  const mounted = useRef(false);
  const loadSequence = useRef(0);

  /* LOAD BOOKING REQUESTS */

  const loadRequests = useCallback(async ({ silent = false } = {}) => {
    const sequence = ++loadSequence.current;
    if (!silent) {
      setLoading(true);
      setLoadError("");
    }
    const isCurrent = () => mounted.current && sequence === loadSequence.current;

    try {
      const data = await getBookingRequests();
      if (!isCurrent()) return;
      setRequests(data || []);
      setLoadError("");
    } catch (error) {
      if (isCurrent() && !silent) {
        setLoadError(error.message);
        toast.error(error.message);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void loadRequests();

    function refreshIfVisible() {
      if (document.visibilityState === "visible") {
        void loadRequests({ silent: true });
      }
    }

    const channel = supabase
      .channel("rd-booking-page-" + crypto.randomUUID())
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "type=eq.booking",
      }, refreshIfVisible)
      .subscribe();

    const timer = window.setInterval(refreshIfVisible, 30000);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      mounted.current = false;
      ++loadSequence.current;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      void supabase.removeChannel(channel);
    };
  }, [loadRequests]);

  function requestDelete(request) {
    if (processing || deleteBusyRef.current ||
        !["Pending", "Rejected"].includes(request.status)) return;
    setDeleteTarget(request);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleteBusyRef.current) return;
    const id = deleteTarget.id;
    deleteBusyRef.current = true;
    setDeleteBusy(true);

    try {
      await deleteBookingRequest(id);
      window.dispatchEvent(new Event("rd-booking-requests-changed"));
      if (!mounted.current) return;
      setRequests(previous => previous.filter(
        request => String(request.id) !== String(id)
      ));
      setDeleteTarget(null);
      showSuccess("Booking Request Deleted Successfully!", "delete");
      void loadRequests({ silent: true });
    } catch (error) {
      if (!mounted.current) return;
      setDeleteTarget(null);
      showSuccess(error.message || "Unable to delete booking request.", "error");
      void loadRequests({ silent: true });
    } finally {
      deleteBusyRef.current = false;
      if (mounted.current) setDeleteBusy(false);
    }
  }

  /* CLOSE POPUP USING ESCAPE */

  useEffect(() => {
    if (!selected) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleEscape(event) {
      if (event.key === "Escape" && !processing) {
        setSelected(null);
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [selected, processing]);

  /* SUMMARY COUNTS */

  const stats = useMemo(
    () => ({
      total: datedRequests.length,
      pending: datedRequests.filter(
        (item) => item.status === "Pending"
      ).length,
      approved: datedRequests.filter(
        (item) => item.status === "Approved"
      ).length,
      rejected: datedRequests.filter(
        (item) => item.status === "Rejected"
      ).length,
    }),
    [datedRequests]
  );

  /* VENTURE OPTIONS */

  const ventures = useMemo(() => {
    const map = new Map();

    requests.forEach((request) => {
      if (request.venture_id) {
        map.set(
          request.venture_id,
          ventureName(request)
        );
      }
    });

    return Array.from(map.entries());
  }, [requests]);

  /* SEARCH AND FILTER */

  const filteredRequests = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return datedRequests.filter((request) => {
      const matchesSearch = [
        request.customer_name,
        request.mobile,
        request.email,
        request.alternate_mobile,
        request.plot?.plot_no,
        request.id,
        ventureName(request),
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(keyword)
      );

      const matchesVenture =
        ventureFilter === "all" ||
        String(request.venture_id) === ventureFilter;

      const matchesStatus =
        statusFilter === "all" ||
        request.status === statusFilter;

      return (
        matchesSearch &&
        matchesVenture &&
        matchesStatus
      );
    });
  }, [datedRequests, search, ventureFilter, statusFilter]);

  /* OPEN REQUEST DETAILS */

  function openRequest(request) {
    setSelected(request);
    setRemarks(request.admin_remarks || "");
  }

  /* APPROVE OR REJECT REQUEST */

  async function handleReview(action) {
    if (!selected || processing || reviewBusyRef.current) return;

    if (
      action === "Rejected" &&
      !remarks.trim()
    ) {
      toast.warning("Please enter a rejection reason.");
      return;
    }

    reviewBusyRef.current = true;
    setProcessing(true);
    try {
      if (action === "Approved") {
        const fresh = await getBookingRequests();
        const current = fresh.find(r => String(r.id) === String(selected.id));
        if (!current || current.status !== "Pending") {
          throw new Error("Request status changed. Refresh the booking requests.");
        }
        const matches = bookingMatches(current, fresh).map(r => ({...r,_duplicateSource:"Pending booking request",plot_no:r.plot?.plot_no}));
        const customers = (await findDuplicateCustomers(current)).map(r => ({...r,_duplicateSource:"Customer"}));
        const proceed = await confirmPossibleDuplicates([...matches,...customers], {
          message:"Similar pending requests or existing customer records were found. Approval may create another customer record. Check before continuing.",
          customerLinks:true,
          continueLabel:"Continue to Approval",
        });
        if (!proceed) return;
      }
      const result = await Swal.fire({
      title:
        action === "Approved"
          ? "Approve Booking?"
          : "Reject Booking?",

      text:
        action === "Approved"
          ? "This will create a customer record and mark the plot as booked."
          : "This booking request will be rejected.",

      icon: "warning",
      showCancelButton: true,

      confirmButtonText:
        action === "Approved"
          ? "Yes, Approve"
          : "Yes, Reject",

      cancelButtonText: "Cancel",

      confirmButtonColor:
        action === "Approved"
          ? "#16a34a"
          : "#dc2626",

      cancelButtonColor: "#475569",
      background: "#102438",
      color: "#f1f5f9",
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

      if (action === "Approved") {
        await approveBookingRequest(
          selected.id,
          remarks
        );
      } else {
        await rejectBookingRequest(
          selected.id,
          remarks
        );
      }

      window.dispatchEvent(new Event("rd-booking-requests-changed"));

      toast.success(
        action === "Approved"
          ? "Booking approved successfully."
          : "Booking request rejected."
      );

      setSelected(null);

      await loadRequests();
    } catch (error) {
      toast.error(error.message);
    } finally {
      reviewBusyRef.current = false;
      setProcessing(false);
    }
  }

  /* SUMMARY CARDS */

  const summaryCards = [
    {
      label: "Total Requests",
      value: stats.total,
      icon: ClipboardList,
      color: "blue",
      filter: "all",
    },
    {
      label: "Approved Requests",
      value: stats.approved,
      icon: CheckCircle2,
      color: "green",
      filter: "Approved",
    },
    {
      label: "Pending Requests",
      value: stats.pending,
      icon: Clock3,
      color: "gold",
      filter: "Pending",
    },
    {
      label: "Rejected Requests",
      value: stats.rejected,
      icon: XCircle,
      color: "red",
      filter: "Rejected",
    },
  ];

  const plotAmount = Number(
    selected?.plot?.price || 0
  );

  const plotSize = Number(
    selected?.plot?.plot_size || 0
  );

  const registrationAmount = plotSize * 210;

  return (
    <>
      <Topbar setSidebarOpen={setSidebarOpen} />
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      <div className="main-content">
        <div className="br-page">

      {/* PAGE HEADER */}

      <div className="br-page-header">
        <div>
          <div className="br-eyebrow">
            BOOKING REQUEST MANAGEMENT
          </div>

          <h1>
            Booking Requests
          </h1>

          <p>
            Review and manage customer website bookings
          </p>
        </div>

      </div>

      {/* SUMMARY CARDS */}

      <div className="br-summary-grid">
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <button
              key={card.label}
              className={`br-summary-card br-${card.color} ${
                statusFilter === card.filter
                  ? "br-summary-active"
                  : ""
              }`}
              onClick={() =>
                setStatusFilter(card.filter)
              }
            >
              <div className="br-summary-icon">
                <Icon size={23} />
              </div>

              <div>
                <span>{card.label}</span>
                <h2>{loading ? "—" : card.value}</h2>
              </div>
            </button>
          );
        })}
      </div>

      {/* REQUESTS TABLE SECTION */}

      <div className="br-table-panel">

        <div className="br-toolbar">
          <div className="br-search">
            <Search size={18} />

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search customer, mobile or plot..."
            />

            {search && (
              <button
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by venture"
            value={ventureFilter}
            onChange={(event) =>
              setVentureFilter(event.target.value)
            }
          >
            <option value="all">All Ventures</option>

            {ventures.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
          >
            <option value="all">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>

          <input className="br-date" aria-label="Request date" type="date" value={dateFilter} onChange={event => setDateFilter(event.target.value)} />
        <button
          className="br-refresh"
          onClick={() => loadRequests()}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? "br-spin" : ""}
          />
          Refresh
        </button>
          <button
            className="br-reset"
            onClick={() => {
              setSearch("");
              setVentureFilter("all");
              setStatusFilter("all");
              setDateFilter("");
            }}
          >
            Reset Filters
          </button>
        </div>

        <div className="br-table-heading">
          <h3>
            <ClipboardList size={18} />
            Booking Requests
          </h3>

          <span>
            Showing {filteredRequests.length} of {datedRequests.length} records
          </span>
        </div>

        {loading ? (
          <div className="br-empty">
            <RefreshCw
              size={30}
              className="br-spin"
            />
            <h3>Loading booking requests...</h3>
          </div>
        ) : loadError ? (
          <div className="br-empty">
            <XCircle size={34} />
            <h3>Unable to load requests</h3>
            <p>{loadError}</p>

            <button
              className="br-refresh"
              onClick={() => loadRequests()}
            >
              Try Again
            </button>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="br-empty">
            <ClipboardList size={38} />
            <h3>No Booking Requests Found</h3>
            <p>
              No matching website requests for the selected filters.
            </p>
          </div>
        ) : (
          <div className="br-table-scroll">
            <table className="br-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Customer</th>
                  <th>Mobile Number</th>
                  <th>Venture</th>
                  <th>Plot No.</th>
                  <th>Plot Amount</th>
                  <th>Request Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRequests.map((request) => (
                  <tr key={request.id}>
                    <td className="br-request-id">
                      #BR-{request.id}
                    </td>

                    <td>
                      <div className="br-customer-cell">
                        <div className="br-avatar">
                          {request.customer_name
                            ?.charAt(0)
                            .toUpperCase() || "C"}
                        </div>

                        <strong>
                          {request.customer_name}
                        </strong>
                      </div>
                    </td>

                    <td>{request.mobile}</td>

                    <td>{ventureName(request)}</td>

                    <td>
                      {request.plot?.plot_no || "—"}
                    </td>

                    <td>
                      {request.plot
                        ? formatMoney(request.plot.price)
                        : "—"}
                    </td>

                    <td>
                      {formatDate(request.created_at)}
                    </td>

                    <td>
                      <Status value={request.status} />
                      {bookingMatches(request, requests).length > 0 && <div><span className="rddup-badge" title="Same contact and plot in another pending request">Possible Duplicate</span></div>}
                    </td>

                    <td>
                      <div className="br-row-actions">
                        <button
                          type="button"
                          className="br-view-btn"
                          onClick={() => openRequest(request)}
                        >
                          <Eye size={15} />
                          View
                        </button>
                        {["Pending", "Rejected"].includes(request.status) && (
                          <button
                            type="button"
                            className="br-delete-btn"
                            disabled={processing || deleteBusy}
                            aria-label={`Delete booking request #BR-${request.id}`}
                            onClick={() => requestDelete(request)}
                          >
                            <Trash2 size={15} />
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleteTarget && (
        <DeleteBookingDialog
          request={deleteTarget}
          busy={deleteBusy}
          onClose={() => {
            if (!deleteBusyRef.current) setDeleteTarget(null);
          }}
          onConfirm={confirmDelete}
        />
      )}

      {/* BOOKING DETAILS POPUP */}

      {selected && (
        <div
          className="br-overlay"
          onClick={() => {
            if (!processing) setSelected(null);
          }}
        >
          <div
            className="br-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="br-modal-title"
            onClick={(event) => event.stopPropagation()}
          >

            <div className="br-modal-header">
              <ClipboardList className="br-header-icon" size={36} />
              <div className="br-header-copy">
                <h2 id="br-modal-title">
                  Booking Request Details
                </h2>

                <p>
                  Request ID: #BR-{selected.id} · Request Date: {" "}
                  {formatDate(selected.created_at)}
                </p>
              </div>

              <Status value={selected.status} />

              <button
                className="br-close"
                disabled={processing}
                onClick={() => setSelected(null)}
                aria-label="Close details"
              >
                <X size={22} />
              </button>
            </div>

            <div className="br-modal-body">
              {bookingMatches(selected, requests).length > 0 && <div className="rddup-detail" role="status">Possible duplicate: {bookingMatches(selected, requests).map(r=>"#BR-"+r.id).join(", ")}. Review before approval.</div>}

              {/* CUSTOMER INFORMATION */}

              <section className="br-section br-section-customer">
                <h3>
                  <UserRound size={18} />
                  Customer Details
                </h3>

                <div className="br-detail-grid">
                  <Detail
                    label="Full Name"
                    value={selected.customer_name}
                  />

                  <Detail
                    label="Mobile Number"
                    value={selected.mobile}
                  />

                  <Detail
                    label="Alternate Mobile"
                    value={selected.alternate_mobile}
                  />

                  <Detail
                    label="Email Address"
                    value={selected.email}
                  />
                </div>
              </section>

              {/* ADDRESS INFORMATION */}

              <section className="br-section br-section-address">
                <h3>
                  <MapPin size={18} />
                  Address Details
                </h3>

                <div className="br-address-line">
                  {[selected.address, selected.city, selected.district, selected.state, selected.pin_code].filter(Boolean).join(", ") || "—"}
                </div>
              </section>

              {/* PLOT INFORMATION */}

              <section className="br-section br-section-plot">
                <h3>
                  <MapPin size={18} />
                  Plot Details
                </h3>

                <div className="br-detail-grid">
                  <Detail
                    label="Venture"
                    full
                    value={ventureName(selected)}
                  />

                  <Detail
                    label="Plot Number"
                    value={selected.plot?.plot_no}
                  />

                  <Detail
                    label="Plot Area"
                    value={
                      selected.plot
                        ? `${plotSize} Sq. Yds.`
                        : "—"
                    }
                  />

                  <Detail
                    label="Facing"
                    value={selected.plot?.facing}
                  />

                  <Detail
                    label="Rate / Sq. Yd."
                    value={
                      selected.plot
                        ? formatMoney(
                            selected.plot.rate ||
                            (plotSize > 0
                              ? plotAmount / plotSize
                              : 0)
                          )
                        : "—"
                    }
                  />

                  <div className="br-detail">
                    <span>Current Plot Status</span>

                    <Status
                      value={selected.plot?.status}
                    />
                  </div>
                </div>
              </section>

              {/* FINANCIAL INFORMATION */}

              <section className="br-section br-section-payment">
                <h3>
                  <Wallet size={18} />
                  Payment Summary
                </h3>

                {selected.plot ? (
                  <>
                    <div className="br-price-grid">
                      <div className="br-price-box">
                        <span>Actual Plot Amount</span>
                        <strong>
                          {formatMoney(plotAmount)}
                        </strong>
                      </div>

                      <div className="br-price-box">
                        <span>Registration Amount</span>

                        <strong>
                          {formatMoney(registrationAmount)}
                        </strong>

                        <small>₹210 / Sq. Yd.</small>
                      </div>
                    <div className="br-total br-price-box">
                      <span>Total Estimated Payable</span>

                      <strong>
                        {formatMoney(
                          plotAmount + registrationAmount
                        )}
                      </strong>
                    </div>

                    </div>
                    <p className="br-price-note">
                      Based on current plot pricing.
                      No online payment collected.
                    </p>
                  </>
                ) : (
                  <p className="br-price-note">
                    Plot pricing is unavailable.
                  </p>
                )}
              </section>

              {/* REQUEST INFORMATION */}

              <section className="br-section br-section-request">
                <h3>
                  <CalendarDays size={18} />
                  Review Information
                </h3>

                <div className="br-detail-grid">
                  <Detail
                    label="Customer Consent"
                    value={
                      selected.consent
                        ? "Accepted"
                        : "Not recorded"
                    }
                  />

                  {selected.status !== "Pending" && (
                    <>
                      <Detail
                        label="Reviewed Date"
                        value={formatDate(
                          selected.reviewed_at
                        )}
                      />

                      <Detail
                        label="Customer ID"
                        value={selected.customer_id}
                      />
                    </>
                  )}
                </div>
                <div className="br-review-remarks">
                <label htmlFor="br-review-remarks">Admin Remarks</label>
                <textarea id="br-review-remarks"
                  value={remarks}
                  onChange={(event) =>
                    setRemarks(event.target.value)
                  }
                  readOnly={
                    selected.status !== "Pending"
                  }
                  disabled={processing}
                  placeholder="Enter remarks or rejection reason..."
                  rows={2}
                  aria-label="Admin remarks"
                />
                </div>
              </section>
            </div>

            {/* POPUP FOOTER */}

            <div className="br-modal-footer">
              <button
                className="br-cancel"
                disabled={processing}
                onClick={() => setSelected(null)}
              >
                Close
              </button>

              {selected.status === "Pending" && (
                <div className="br-review-actions">
                  <button
                    className="br-reject"
                    disabled={processing}
                    onClick={() =>
                      handleReview("Rejected")
                    }
                  >
                    <XCircle size={17} />
                    Reject Request
                  </button>

                  <button
                    className="br-approve"
                    disabled={
                      processing ||
                      !selected.plot ||
                      String(selected.plot.status)
                        .toLowerCase()
                        .trim() !== "available"
                    }
                    onClick={() =>
                      handleReview("Approved")
                    }
                  >
                    <CheckCircle2 size={17} />

                    {processing
                      ? "Processing..."
                      : "Approve Request"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </>
  );
}

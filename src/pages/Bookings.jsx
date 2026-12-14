import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Search,
  Download,
  User,
  Phone,
  Calendar,
  IndianRupee,
  BadgeCheck,
  Clock3,
  Eye,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";

import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

import { supabase } from "../services/supabase";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import "./Bookings.css";

function getCanonicalCustomerFinancials(customer, totalPaidOverride) {
  const total = Number(customer?.total_amount || 0);
  const paid = Number(
    totalPaidOverride ?? customer?.amount_paid ?? 0
  );
  const balance = Math.max(total - paid, 0);

  return {
    ...customer,
    amount_paid: paid,
    balance,
    status: customer?.status || "Booked",
    registration_status:
      customer?.registration_status || "Pending",
  };
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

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

function statusClass(status) {
  return String(status || "Booked")
    .toLowerCase()
    .replace(/\s+/g, "-");
}

function Bookings() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [bookings, setBookings] = useState([]);
  const [ventures, setVentures] = useState([]);
  const [ventureFilter, setVentureFilter] = useState("All");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [day, setDay] = useState(() => bookingDay());
  const [dateMode, setDateMode] = useState("today");
  const [customDate, setCustomDate] = useState("");
  const dateFilter = dateMode === "today" ? day : dateMode === "yesterday" ? bookingDay(new Date(new Date(day + "T00:00:00+05:30").getTime() - 86400000)) : dateMode === "custom" ? customDate : "";
  const ventureName = id => { const v = ventures.find(v => String(v.id) === String(id)); return v ? [v.village, v.phase_name].filter(Boolean).join(" – ") : "—"; };
  const dailyBookings = useMemo(() => bookings.filter(c => (!dateFilter || bookingDay(c.booking_date) === dateFilter) && (ventureFilter === "All" || String(c.venture_id) === ventureFilter)), [bookings, dateFilter, ventureFilter]);

  useEffect(() => {
    fetchBookings();
    const tick = () => setDay(bookingDay());
    const timer = setInterval(tick, 1000);
    const refresh = () => { tick(); fetchBookings(false); };
    const refreshTimer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); clearInterval(refreshTimer); window.removeEventListener("focus", refresh); };
  }, []);

  const filteredBookings = useMemo(() => {
    let data = [...dailyBookings];

    const query = search.trim().toLowerCase();

    if (query) {
      data = data.filter((customer) => {
        const name = String(customer.name || "").toLowerCase();
        const mobile = String(customer.mobile || "");
        const plot = String(customer.plot_no || "");

        return (
          name.includes(query) ||
          mobile.includes(search.trim()) ||
          plot.includes(search.trim())
        );
      });
    }

    if (statusFilter !== "All") {
      data = data.filter(
        (customer) => customer.status === statusFilter
      );
    }

    if (paymentFilter === "Paid") {
      data = data.filter(
        (customer) => Number(customer.balance || 0) === 0
      );
    }

    if (paymentFilter === "Pending") {
      data = data.filter(
        (customer) => Number(customer.balance || 0) > 0
      );
    }

    return data;
  }, [dailyBookings, search, statusFilter, paymentFilter]);

  async function fetchBookings(showLoading = true) {
    try {
      if (showLoading) setLoading(true);
      setErrorMessage("");

      const [
        { data: customerData, error: customerError },
        { data: paymentData, error: paymentError },
        { data: ventureData, error: ventureError },
      ] = await Promise.all([
        supabase
          .from("customers")
          .select("*")
          .order("booking_date", { ascending: false }),

        supabase
          .from("payments")
          .select("customer_id, amount"),
        supabase.from("ventures").select("id,village,phase_name"),
      ]);

      if (customerError) throw customerError;
      if (paymentError) throw paymentError;
      if (ventureError) throw ventureError;
      setVentures(ventureData || []);

      const paidByCustomer = new Map();



      (paymentData || []).forEach((payment) => {
        if (payment.customer_id == null) return;

        paidByCustomer.set(
          payment.customer_id,
          (paidByCustomer.get(payment.customer_id) || 0) +
            Number(payment.amount || 0)
        );
      });

      const normalized = (customerData || []).map((customer) =>
        getCanonicalCustomerFinancials(
          customer,
          paidByCustomer.get(customer.id)
        )
      );

      setBookings(normalized);

    } catch (error) {
      console.error("Error fetching bookings:", error);
      setErrorMessage(error.message || "Unable to load bookings");
    } finally {
      setLoading(false);
    }
  }

  const stats = useMemo(() => {
    const totalBookings = dailyBookings.length;

    const totalCollection = dailyBookings.reduce(
      (sum, customer) =>
        sum + Number(customer.amount_paid || 0),
      0
    );

    const totalBalance = dailyBookings.reduce(
      (sum, customer) =>
        sum + Number(customer.balance || 0),
      0
    );

    const pendingPayments = dailyBookings.filter(
      (customer) => Number(customer.balance || 0) > 0
    ).length;

    const completedBookings = dailyBookings.filter(
      (customer) => Number(customer.balance || 0) === 0
    ).length;

    return {
      totalBookings,
      totalCollection,
      totalBalance,
      pendingPayments,
      completedBookings,
    };
  }, [dailyBookings]);

  function exportExcel() {
    const rows = filteredBookings.map((customer) => ({
      "Customer Name": customer.name,
      "Plot No": customer.plot_no,
      Venture: ventureName(customer.venture_id),
      "Total Amount": customer.total_amount,
      Mobile: customer.mobile,
      "Booking Date": customer.booking_date,
      "Amount Paid": customer.amount_paid,
      Balance: customer.balance,
      Status: customer.status,
      Registration: customer.registration_status,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Bookings"
    );

    const buffer = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    });

    saveAs(
      new Blob([buffer], {
        type:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `Bookings_${dateFilter || "All_Records"}.xlsx`
    );
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("All");
    setPaymentFilter("All");
    setVentureFilter("All");
  }

  return (
    <>
      <Topbar setSidebarOpen={setSidebarOpen} />
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      <div className="main-content">
        <div className="bookings-page bookings-unique-page">

      <section className="booking-day-panel">
        <div className="booking-day-info"><div className="booking-day-icon"><Calendar size={32}/></div><div><span>BOOKING REGISTER</span><h1>{dateFilter ? formatDate(dateFilter) : "All Booking Records"}</h1><p>{dailyBookings.length} customer bookings for selected period</p></div></div>
        <div className="booking-day-actions">
          {[["today","Today"],["yesterday","Yesterday"],["all","All Records"]].map(([key,label]) => <button key={key} className={dateMode === key ? "active" : ""} onClick={() => setDateMode(key)}>{label}</button>)}
          <input aria-label="Booking date" type="date" max={day} value={dateFilter} onChange={e => {setCustomDate(e.target.value); setDateMode(e.target.value ? "custom" : "all");}}/>
          <button className="new-booking" onClick={() => navigate("/plots")}>+ New Booking</button>
        </div>
      </section>
      {errorMessage && <div role="alert" className="booking-error">{errorMessage} <button onClick={() => fetchBookings()}>Retry</button></div>}
      <section className="booking-overview">
        <div className="section-caption">
          <span>BOOKING OVERVIEW</span>
          <i />
        </div>

        <div className="booking-stat-grid">
          <article className="booking-stat-card blue">
            <div className="booking-stat-icon">
              <User size={21} />
            </div>
            <div>
              <span>Total Bookings</span>
              <strong>{stats.totalBookings}</strong>
              <small>Selected period</small>
            </div>
            <b className="stat-corner">01</b>
          </article>

          <article className="booking-stat-card green">
            <div className="booking-stat-icon">
              <IndianRupee size={21} />
            </div>
            <div>
              <span>Amount Collected</span>
              <strong>₹{formatMoney(stats.totalCollection)}</strong>
              <small>Paid by selected customers</small>
            </div>
            <b className="stat-corner">02</b>
          </article>

          <article className="booking-stat-card gold">
            <div className="booking-stat-icon">
              <Clock3 size={21} />
            </div>
            <div>
              <span>Pending Payments</span>
              <strong>{stats.pendingPayments}</strong>
              <small>Customers with balance</small>
            </div>
            <b className="stat-corner">03</b>
          </article>

          <article className="booking-stat-card purple">
            <div className="booking-stat-icon">
              <BadgeCheck size={21} />
            </div>
            <div>
              <span>Completed</span>
              <strong>{stats.completedBookings}</strong>
              <small>Fully paid bookings</small>
            </div>
            <b className="stat-corner">04</b>
          </article>
        </div>
      </section>

      <section className="booking-filter-panel">
        <div className="section-caption">
          <span>SEARCH & FILTER BOOKINGS</span>
          <i />
        </div>

        <div className="booking-filter-grid">
          <label className="booking-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search customer, plot number or mobile..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </label>

          <label className="booking-select-wrap">
            <span>Status</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Status</option>
              <option value="Booked">Booked</option>
              <option value="Sold">Sold</option>
              <option value="Available">Available</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </label>

          <label className="booking-select-wrap">
            <span>Payment</span>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
            >
              <option value="All">All Payments</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
            </select>
          </label>

          <label className="booking-select-wrap"><span>Venture</span><select value={ventureFilter} onChange={e => setVentureFilter(e.target.value)}><option value="All">All Ventures</option>{ventures.map(v => <option key={v.id} value={String(v.id)}>{ventureName(v.id)}</option>)}</select></label>
          <button
            type="button"
            className="booking-refresh-btn"
            onClick={() => fetchBookings()}
            title="Refresh"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            type="button"
            className="booking-export-btn"
            onClick={exportExcel}
          >
            <Download size={16} />
            Export
          </button>

          <button
            type="button"
            className="booking-clear-btn"
            onClick={clearFilters}
            title="Clear filters"
          >
            <SlidersHorizontal size={16} />
            Clear
          </button>
        </div>
      </section>

      <section className="booking-records">
        <div className="booking-record-header">
          <div>
            <div className="record-eyebrow">CUSTOMER BOOKING REGISTER</div>
            <h2>Booking Records</h2>
            <p>
              Showing <strong>{filteredBookings.length}</strong> of{" "}
              <strong>{dailyBookings.length}</strong> records
            </p>
          </div>

          <div className="record-live">
            <span />
            LIVE DATA
          </div>
        </div>

        {loading ? (
          <div className="booking-empty">
            <div className="booking-spinner" />
            <h3>Loading bookings</h3>
            <p>Fetching the latest customer and payment records.</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="booking-empty">
            <div className="empty-booking-icon">
              <Calendar size={28} />
            </div>
            <h3>No bookings found</h3>
            <p>No matching bookings for the selected period.</p>
            <button
              type="button"
              className="booking-clear-main"
              onClick={clearFilters}
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="booking-table-scroll">
            <table className="booking-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Venture / Phase</th>
                  <th>Plot</th>
                  <th>Mobile</th>
                  <th>Booking Date</th>
                  <th>Total Amount</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Status</th>
                  <th>Registration</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredBookings.map((customer, index) => {
                  const balance = Number(customer.balance || 0);
                  const paid = Number(customer.amount_paid || 0);
                  const isPaid = balance === 0;

                  return (
                    <tr key={customer.id}>
                      <td>
                        <div className="booking-customer">
                          <div className={`booking-avatar avatar-${(index % 6) + 1}`}>
                            {customer.name
                              ?.charAt(0)
                              ?.toUpperCase() || "C"}
                          </div>
                          <div>
                            <strong>{customer.name || "Unknown"}</strong>
                            <small>
                              Customer ID · {String(customer.id).slice(0, 8)}
                            </small>
                          </div>
                        </div>
                      </td>

                      <td>{ventureName(customer.venture_id)}</td>
                      <td>
                        <span className="booking-plot">
                          #{customer.plot_no ?? "—"}
                        </span>
                      </td>

                      <td>
                        <div className="booking-contact">
                          <Phone size={14} />
                          {customer.mobile || "—"}
                        </div>
                      </td>

                      <td>
                        <div className="booking-contact date">
                          <Calendar size={14} />
                          {formatDate(customer.booking_date)}
                        </div>
                      </td>

                      <td>₹{formatMoney(customer.total_amount)}</td>
                      <td>
                        <span className="booking-money paid">
                          ₹{formatMoney(paid)}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`booking-money ${
                            isPaid ? "clear" : "balance"
                          }`}
                        >
                          ₹{formatMoney(balance)}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`booking-status ${statusClass(
                            customer.status
                          )}`}
                        >
                          <i />
                          {customer.status || "Booked"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`booking-registration ${
                            customer.registration_status === "Completed"
                              ? "completed"
                              : "pending"
                          }`}
                        >
                          {customer.registration_status || "Pending"}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="booking-view-btn"
                          onClick={() =>
                            navigate(`/customer/${customer.id}`)
                          }
                        >
                          <Eye size={15} />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="booking-daily-summary"><h3><Calendar size={22}/> Daily Summary <small>({dateFilter ? formatDate(dateFilter) : "All Records"})</small></h3><span>Total Bookings: <b>{stats.totalBookings}</b></span><span>Amount Collected: <b>₹{formatMoney(stats.totalCollection)}</b></span><span>Balance Amount: <b>₹{formatMoney(stats.totalBalance)}</b></span></section>
        </div>
      </div>
    </>
  );
}

export default Bookings;

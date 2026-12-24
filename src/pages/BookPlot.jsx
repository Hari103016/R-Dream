import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../services/supabase";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import { bookPlotsWithReservation } from "../services/plotReservationService";
import "./BookPlot.css";

function BookPlot() {
  const { id } = useParams();
  const navigate = useNavigate();

  const today = new Date().toISOString().split("T")[0];

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [plot, setPlot] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    mobile: "",
    amount_paid: "",
    booking_date: today,
    payment_mode: "Cash",
    remarks: "Booking Advance",
  });

  /* ==========================================================
     LOAD PLOT
  ========================================================== */

  useEffect(() => {
    fetchPlot();
  }, []);

  async function fetchPlot() {
    try {
      setLoading(true);

      const {
        data,
        error,
      } = await supabase
        .from("plots")
        .select("*")
        .eq("id", id)
        .single();

      if (error) {
        console.error("Fetch plot error:", error);
        toast.error(error.message);
        navigate("/plots");
        return;
      }

      setPlot(data);
    } catch (error) {
      console.error("Plot loading error:", error);
      toast.error("Unable to load plot.");
      navigate("/plots");
    } finally {
      setLoading(false);
    }
  }

  /* ==========================================================
     FORM CHANGE
  ========================================================== */

  function handleChange(e) {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  /* ==========================================================
     DUPLICATE CUSTOMER CHECK
  ========================================================== */

  async function checkDuplicateCustomer(mobile) {
    try {
      const {
        data: existingCustomers,
        error,
      } = await supabase
        .from("customers")
        .select("id, name, mobile, plot_no, venture_id, status")
        .eq("mobile", mobile)
        .order("created_at", { ascending: false })
        .limit(10);

      if (error) {
        console.error("Duplicate customer check error:", error);

        toast.error(
          "Unable to check existing customers. Please try again."
        );

        return false;
      }

      if (!existingCustomers || existingCustomers.length === 0) {
        return true;
      }

      const existing = existingCustomers[0];

      const result = await Swal.fire({
        icon: "warning",
        title: "Existing Customer Found",
        html: `
          <div style="text-align:left; margin-top:10px;">
            <div style="margin-bottom:8px;">
              <strong>Customer:</strong>
              ${escapeHtml(existing.name || "Unknown")}
            </div>

            <div style="margin-bottom:8px;">
              <strong>Mobile:</strong>
              ${escapeHtml(existing.mobile || mobile)}
            </div>

            <div style="margin-bottom:8px;">
              <strong>Existing Plot:</strong>
              ${escapeHtml(String(existing.plot_no || "Not available"))}
            </div>

            <div style="margin-top:14px; padding:10px 12px; border-radius:8px; background:#fff8e1; color:#6b4f00; font-size:13px;">
              This mobile number is already registered in your CRM.
            </div>

            <div style="margin-top:12px; font-size:13px; color:#666;">
              You can open the existing customer, cancel this booking,
              or continue if this customer is intentionally purchasing
              another plot.
            </div>
          </div>
        `,
        showCancelButton: true,
        showDenyButton: true,

        confirmButtonText: "Continue Anyway",
        denyButtonText: "View Existing",
        cancelButtonText: "Cancel",

        confirmButtonColor: "#b8860b",
        denyButtonColor: "#1f2937",
        cancelButtonColor: "#6b7280",

        reverseButtons: true,
        allowOutsideClick: false,
      });

      if (result.isDenied) {
        navigate(`/customer/${existing.id}`);
        return false;
      }

      if (result.isConfirmed) {
        return true;
      }

      return false;
    } catch (error) {
      console.error("Duplicate customer check failed:", error);

      toast.error(
        "Unable to verify duplicate customer."
      );

      return false;
    }
  }

  /* ==========================================================
     SAVE BOOKING
  ========================================================== */

  async function saveBooking() {
    if (!plot || plot.status !== "Available" || plot.customer_id != null) {
      toast.error("This plot is not available. Return to Plots to manage its current status.");
      return;
    }

    if (!formData.name.trim()) {
      toast.warning("Please enter customer name.");
      return;
    }

    if (!formData.mobile.trim()) {
      toast.warning("Please enter mobile number.");
      return;
    }

    if (!formData.amount_paid) {
      toast.warning("Please enter advance amount.");
      return;
    }

    const mobile = formData.mobile.trim();

    if (!/^\d{10}$/.test(mobile)) {
      toast.warning(
        "Please enter a valid 10-digit mobile number."
      );
      return;
    }

    const totalAmount = Number(plot.price || 0);

    const amountPaid = Number(
      formData.amount_paid || 0
    );

    if (amountPaid <= 0) {
      toast.warning(
        "Advance amount must be greater than ₹0."
      );
      return;
    }

    if (amountPaid > totalAmount) {
      toast.warning(
        "Advance amount cannot be greater than the total plot amount."
      );
      return;
    }

    /* ======================================================
       DUPLICATE CUSTOMER CHECK
       Runs BEFORE creating the customer.
    ====================================================== */

    const canContinue = await checkDuplicateCustomer(
      mobile
    );

    if (!canContinue) {
      return;
    }

    /* ======================================================
       VENTURE
    ====================================================== */

    const ventureId = plot.venture_id || null;

    if (!ventureId) {
      toast.error(
        "This plot is not connected to a venture. Please assign a venture before booking."
      );
      return;
    }

    setSaving(true);
    try {
      // Use the same atomic transaction as the primary booking modal.
      // This older route retains its original plot-price-only total.
      await bookPlotsWithReservation({
        plots: [{
          id: plot.id,
          plot_size: Number(plot.plot_size ?? plot.size),
          facing: plot.facing || "",
          road_width: plot.road_width || "",
          rate: Number(plot.rate || 0),
          price: totalAmount
        }],
        venture_id: ventureId,
        customer_id: null,
        name: formData.name.trim(),
        mobile,
        address: null,
        alternate_mobile: null,
        email: null,
        notes: formData.remarks,
        booking_date: formData.booking_date,
        status: "Booked",
        registration_status: "Pending",
        payment_mode: formData.payment_mode,
        registration_amount: 0,
        total_amount: totalAmount,
        advance: amountPaid
      });
      toast.success("Plot Booked Successfully");
      navigate("/plots");
    } catch (error) {
      console.error(
        "Booking error:",
        error
      );

      toast.error(
        error?.message ||
          "Unable to book plot."
      );
    } finally {
      setSaving(false);
    }
  }

  /* ==========================================================
     LOADING
  ========================================================== */

  if (loading) {
    return (
      <div className="booking-page">
        <h2>Loading Plot...</h2>
      </div>
    );
  }

  /* ==========================================================
     SAFETY
  ========================================================== */

  if (!plot) {
    return (
      <div className="booking-page">
        <h2>Plot not found.</h2>
      </div>
    );
  }

  /* ==========================================================
     CALCULATIONS
  ========================================================== */

  if (plot.status !== "Available" || plot.customer_id != null) {
    return <div className="booking-page"><div className="booking-card">
      <h2>Plot #{plot.plot_no} is {plot.status || "unavailable"}</h2>
      <p>Use the Plots page to manage this plot or its reservation.</p>
      <button type="button" className="cancel-btn" onClick={() => navigate("/plots")}>Back to Plots</button>
    </div></div>;
  }

  const totalAmount = Number(
    plot.price || 0
  );

  const paid = Number(
    formData.amount_paid || 0
  );

  const balance = Math.max(
    totalAmount - paid,
    0
  );

  /* ==========================================================
     UI
  ========================================================== */

  return (
    <div className="booking-page">

      <div className="booking-card">

        <h2>
          Book Plot #{plot.plot_no}
        </h2>

        {/* ==================================================
            PLOT INFORMATION
        ================================================== */}

        <div className="section-title">
          Plot Information
        </div>

        <div className="details-grid">

          <div className="form-group">
            <label>Plot Number</label>

            <input
              type="text"
              value={plot.plot_no}
              readOnly
            />
          </div>

          <div className="form-group">
            <label>Plot Size</label>

            <input
              type="text"
              value={plot.plot_size}
              readOnly
            />
          </div>

          <div className="form-group">
            <label>Facing</label>

            <input
              type="text"
              value={plot.facing}
              readOnly
            />
          </div>

          <div className="form-group">
            <label>Total Amount</label>

            <input
              type="text"
              value={`₹${totalAmount.toLocaleString(
                "en-IN"
              )}`}
              readOnly
            />
          </div>

        </div>

        {/* ==================================================
            CUSTOMER DETAILS
        ================================================== */}

        <div className="section-title">
          Customer Details
        </div>

        <div className="details-grid">

          <div className="form-group">
            <label>Customer Name</label>

            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Enter customer name"
            />
          </div>

          <div className="form-group">
            <label>Mobile Number</label>

            <input
              type="text"
              name="mobile"
              value={formData.mobile}
              onChange={handleChange}
              placeholder="Enter 10-digit mobile number"
              maxLength={10}
              inputMode="numeric"
            />
          </div>

          <div className="form-group">
            <label>Advance Amount</label>

            <input
              type="text"
              name="amount_paid"
              value={formData.amount_paid}
              onChange={(e) => {
                const value =
                  e.target.value.replace(
                    /[^0-9]/g,
                    ""
                  );

                setFormData((prev) => ({
                  ...prev,
                  amount_paid: value,
                }));
              }}
              placeholder="Enter advance amount"
              inputMode="numeric"
            />
          </div>

          <div className="form-group">
            <label>Balance Amount</label>

            <input
              type="text"
              value={`₹${balance.toLocaleString(
                "en-IN"
              )}`}
              readOnly
            />
          </div>

          <div className="form-group">
            <label>Booking Date</label>

            <input
              type="date"
              name="booking_date"
              value={formData.booking_date}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label>Payment Mode</label>

            <select
              name="payment_mode"
              value={formData.payment_mode}
              onChange={handleChange}
            >
              <option value="Cash">
                Cash
              </option>

              <option value="UPI">
                UPI
              </option>

              <option value="Bank Transfer">
                Bank Transfer
              </option>

              <option value="Cheque">
                Cheque
              </option>
            </select>
          </div>

          <div className="form-group full-width">
            <label>Remarks</label>

            <textarea
              rows="4"
              name="remarks"
              value={formData.remarks}
              onChange={handleChange}
              placeholder="Enter remarks"
            />
          </div>

        </div>

        {/* ==================================================
            BUTTONS
        ================================================== */}

        <div className="button-group">

          <button
            className="cancel-btn"
            onClick={() =>
              navigate("/plots")
            }
            disabled={saving}
          >
            Cancel
          </button>

          <button
            className="save-btn"
            onClick={saveBooking}
            disabled={saving}
          >
            {saving
              ? "Booking..."
              : "Book Plot"}
          </button>

        </div>

      </div>

    </div>
  );
}

/* ==========================================================
   HTML ESCAPE HELPER
   Prevents customer data from being interpreted as HTML
========================================================== */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export default BookPlot;
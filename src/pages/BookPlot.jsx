import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../services/supabase";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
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
    if (!plot) {
      toast.error("Plot information is missing.");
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

    const balance = Math.max(
      totalAmount - amountPaid,
      0
    );

    setSaving(true);

    try {
      /* ======================================================
         1. CREATE CUSTOMER
      ====================================================== */

      const {
        data: customer,
        error: customerError,
      } = await supabase
        .from("customers")
        .insert([
          {
            name: formData.name.trim(),

            mobile,

            plot_no: plot.plot_no,

            plot_size: plot.plot_size,

            facing: plot.facing,

            status: "Booked",

            /*
             * Registration is independent from payment.
             */
            registration_status: "Pending",

            total_amount: totalAmount,

            amount_paid: amountPaid,

            balance,

            booking_date: formData.booking_date,

            /*
             * Save the plot's venture ID.
             */
            venture_id: ventureId,
          },
        ])
        .select()
        .single();

      if (customerError) {
        console.error(
          "Customer insert error:",
          customerError
        );

        throw new Error(
          `Customer: ${customerError.message}`
        );
      }

      if (!customer?.id) {
        throw new Error(
          "Customer was created but no customer ID was returned."
        );
      }

      /* ======================================================
         2. CREATE PAYMENT
      ====================================================== */

      if (amountPaid > 0) {
        const {
          error: paymentError,
        } = await supabase
          .from("payments")
          .insert([
            {
              customer_id: customer.id,

              amount: amountPaid,

              payment_mode:
                formData.payment_mode,

              remarks:
                formData.remarks,

              payment_date:
                formData.booking_date,

              /*
               * Save the same venture ID.
               */
              venture_id: ventureId,
            },
          ]);

        if (paymentError) {
          console.error(
            "Payment insert error:",
            paymentError
          );

          /*
           * The customer has already been created.
           * Stop here so we do not update the plot
           * without its payment.
           */
          throw new Error(
            `Payment: ${paymentError.message}`
          );
        }
      }

      /* ======================================================
         3. UPDATE PLOT
      ====================================================== */

      const {
        error: plotError,
      } = await supabase
        .from("plots")
        .update({
          status: "Booked",

          customer_id: customer.id,

          /*
           * Keep venture_id unchanged.
           * We use the existing plot venture.
           */
          venture_id: ventureId,
        })
        .eq("id", plot.id);

      if (plotError) {
        console.error(
          "Plot update error:",
          plotError
        );

        throw new Error(
          `Plot: ${plotError.message}`
        );
      }

      /* ======================================================
         SUCCESS
      ====================================================== */

      toast.success(
        "Plot Booked Successfully 🎉"
      );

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
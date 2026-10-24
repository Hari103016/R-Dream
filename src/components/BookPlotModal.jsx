import { useMemo, useState } from "react";

import { useNavigate } from "react-router-dom";

import {

  X,

  UserRound,

  Smartphone,

  MapPinned,

  Layers3,

  Ruler,

  CreditCard,

  WalletCards,

  IndianRupee,

  ShieldCheck,

  CheckCircle2,

  Building2,

} from "lucide-react";

import { toast } from "react-toastify";

import { supabase } from "../services/supabase";

import "./BookPlotModal.css";

import BookingSuccessPopup from "./BookingSuccessPopup";

const REGISTRATION_RATE = 210;

function BookPlotModal({ plot, selectedPlots = [], onClose }) {

  const bookingPlots =

    selectedPlots.length > 0

      ? selectedPlots

      : plot

        ? [plot]

        : [];

  const [customer, setCustomer] = useState({

    name: "",

    mobile: "",

    address: "",

    advance: "",

    payment_mode: "Cash",

  });

  const [loading, setLoading] = useState(false);

  const [confirmed, setConfirmed] = useState(false);

  const [successData, setSuccessData] = useState(null);

  const navigate = useNavigate();

  const totalAmount = useMemo(

    () =>

      bookingPlots.reduce(

        (sum, item) => sum + Number(item.price || 0),

        0

      ),

    [bookingPlots]

  );

  const totalPlotSize = useMemo(

    () =>

      bookingPlots.reduce((sum, item) => {

        const rawSize = String(item.plot_size ?? item.size ?? 0);

        const size = Number(rawSize.replace(/[^0-9.]/g, "")) || 0;

        return sum + size;

      }, 0),

    [bookingPlots]

  );

  const registrationAmount = totalPlotSize * REGISTRATION_RATE;

  const totalPayableAmount = totalAmount + registrationAmount;

  const advance = Number(customer.advance || 0);

  const balance = Math.max(totalPayableAmount - advance, 0);

  const plotNumbers = bookingPlots

    .map((item) => item.plot_no)

    .join(", ");

  const plotSizes = bookingPlots

    .map((item) => {

      const size = item.plot_size ?? item.size ?? "-";

      return /sq\.?\s*yd/i.test(String(size))

        ? String(size)

        : `${size} Sq.Yds`;

    })

    .join(", ");

  function handleChange(event) {

    const { name, value } = event.target;

    setCustomer((previous) => ({

      ...previous,

      [name]:

        name === "advance"

          ? value.replace(/[^0-9]/g, "")

          : value,

    }));

  }

  async function bookPlot() {

    if (loading || successData) return;

    const name = customer.name.trim();

    const mobile = customer.mobile.trim();

    if (!name) {

      toast.error("Enter Customer Name");

      return;

    }

    if (!mobile) {

      toast.error("Enter Mobile Number");

      return;

    }

    if (!/^[0-9]{10}$/.test(mobile)) {

      toast.error("Enter a valid 10-digit mobile number");

      return;

    }

    if (bookingPlots.length === 0) {

      toast.error("Select at least one plot");

      return;

    }

    if (advance > totalPayableAmount) {

      toast.error("Advance cannot be greater than Total Payable Amount");

      return;

    }

    if (!confirmed) {

      toast.error("Please confirm the booking details.");

      return;

    }

    setLoading(true);

    try {

      const now = new Date().toISOString();

      const plotIds = bookingPlots.map((item) => item.id);

      const newStatus = balance === 0 ? "Sold" : "Booked";

      // Check availability before booking.

      const { data: latestPlots, error: availabilityError } =

        await supabase

          .from("plots")

          .select("id, status")

          .in("id", plotIds);

      if (availabilityError) throw availabilityError;

      if (!latestPlots || latestPlots.length !== plotIds.length) {

        throw new Error(

          "One or more selected plots could not be found."

        );

      }

      const unavailable = latestPlots.some((item) => {

        const status = String(item.status || "").toLowerCase();

        return status === "booked" || status === "sold";

      });

      if (unavailable) {

        toast.error(

          "One or more selected plots are already booked or sold."

        );

        return;

      }

      // Create the customer record.

      const { data: customerData, error: customerError } =

        await supabase

          .from("customers")

          .insert([

            {

              name,

              mobile,

              address: customer.address.trim() || null,

              plot_no: plotNumbers,

              plot_size: plotSizes,

              facing: bookingPlots

                .map((item) => item.facing)

                .join(", "),

              total_amount: totalPayableAmount,

              registration_amount: registrationAmount,

              amount_paid: advance,

              balance,

              booking_date: now,

              venture_id: bookingPlots[0]?.venture_id ?? null,

              registration_status:

                newStatus === "Sold" ? "Completed" : "Pending",

              status: newStatus,

            },

          ])

          .select("id")

          .single();

      if (customerError) throw customerError;

      if (!customerData?.id) {

        throw new Error("Customer was not created.");

      }

      const customerId = customerData.id;

      // Save the advance payment, if any.

      const paymentPromise =

        advance > 0

          ? supabase.from("payments").insert([

              {

                customer_id: customerId,

                amount: advance,

                payment_mode: customer.payment_mode,

                remarks:

                  bookingPlots.length > 1

                    ? "Multiple Plot Booking"

                    : "Booking Advance",

                payment_date: now,

                venture_id: bookingPlots[0]?.venture_id ?? null,

              },

            ])

          : Promise.resolve({ error: null });

      // Update all selected plots.

      const plotUpdatePromise = supabase

        .from("plots")

        .update({

          status: newStatus,

          customer_id: customerId,

        })

        .in("id", plotIds);

      const [paymentResult, plotResult] = await Promise.all([

        paymentPromise,

        plotUpdatePromise,

      ]);

      if (paymentResult.error) throw paymentResult.error;

      if (plotResult.error) throw plotResult.error;

      // Log activity without blocking the confirmation popup.

      void supabase

        .from("activities")

        .insert([

          {

            title: "Plot Booked",

            description: `${name} booked Plot(s): ${plotNumbers}`,

            type: "booking",

          },

        ])

        .then(({ error }) => {

          if (error) console.warn("Activity log failed:", error);

        });

      // Show confirmation only after successful database operations.

      setSuccessData({

        customerId,

        name,

        mobile,

        plotNumbers,

        plotSizes,

        plotAmount: totalAmount,

        registrationAmount,

        totalPayableAmount,

        totalPlotSize,

        advance,

        balance,

        status: newStatus,

      });

    } catch (error) {

      console.error("Booking failed:", error);

      console.error("Supabase booking error details:", {

        message: error?.message,

        details: error?.details,

        hint: error?.hint,

        code: error?.code,

      });

      toast.error(

        error?.message ||

          error?.details ||

          "Booking Failed"

      );

    } finally {

      setLoading(false);

    }

  }

  function handleViewCustomer() {

    if (!successData?.customerId) return;

    onClose();

    navigate(`/customer/${successData.customerId}`);

  }

  function handleWhatsApp() {

    if (!successData) return;

    const message = [

      "R DREAM INFRA DEVELOPERS",

      "",

      `Hello ${successData.name},`,

      "",

      `Plot No: ${successData.plotNumbers}`,

      `Plot Size: ${successData.plotSizes}`,

      `Original Plot Amount: ₹${successData.plotAmount.toLocaleString("en-IN")}`,

      `Registration Amount: ₹${successData.registrationAmount.toLocaleString("en-IN")}`,

      `Total Payable Amount: ₹${successData.totalPayableAmount.toLocaleString("en-IN")}`,

      `Advance Paid: ₹${successData.advance.toLocaleString("en-IN")}`,

      `Balance Due: ₹${successData.balance.toLocaleString("en-IN")}`,

      `Status: ${successData.status}`,

      "",

      "Thank You",

    ].join("\n");

    const cleanMobile = successData.mobile.replace(/\D/g, "");

    const whatsappUrl =

      `https://wa.me/91${cleanMobile}?text=${encodeURIComponent(message)}`;

    window.open(whatsappUrl, "_blank", "noopener,noreferrer");

  }

  // Show the animated success popup only after the booking has saved successfully.
  if (successData) {
    return <BookingSuccessPopup onClose={onClose} />;
  }

  // BOOKING FORM

  return (

    <div

      className="booking-modal-overlay"

      onMouseDown={(event) => {

        if (event.target === event.currentTarget && !loading) {

          onClose();

        }

      }}

    >

      <section className="booking-modal" role="dialog" aria-modal="true">

        <header className="booking-modal-header">

          <div className="booking-header-left">

            <div className="booking-brand-mark">R</div>

            <div className="booking-brand-copy">

              <strong>R DREAM</strong>

              <span>INFRA DEVELOPERS</span>

              <small>PLOTS | LAND | INVESTMENTS</small>

            </div>

            <div className="booking-header-divider" />

            <div className="booking-title-copy">

              <span className="booking-kicker">

                PROPERTY MANAGEMENT

              </span>

              <h2>

                {bookingPlots.length > 1 ? (

                  "Book Selected Plots"

                ) : (

                  <>

                    Book <em>Plot</em> #{bookingPlots[0]?.plot_no}

                  </>

                )}

              </h2>

              <p>

                {bookingPlots.length > 1

                  ? `${bookingPlots.length} plots selected for this booking`

                  : "Create a new customer booking"}

              </p>

            </div>

          </div>

          <button

            type="button"

            className="booking-close"

            onClick={onClose}

            disabled={loading}

            aria-label="Close booking"

          >

            <X size={19} />

          </button>

        </header>

        <div className="booking-stepbar" aria-label="Booking steps">

          <div className="booking-step active">

            <span>1</span> Customer Information

          </div>

          <i />

          <div className="booking-step">

            <span>2</span> Payment Details

          </div>

          <i />

          <div className="booking-step">

            <span>3</span> Review &amp; Confirm

          </div>

        </div>

        <div className="booking-modal-body first-style-body">

          <div className="first-style-grid">

            <aside className="plot-details-card">

              <div className="plot-card-heading">

                <div>

                  <span className="plot-card-kicker">PLOT DETAILS</span>

                  <h3>Selected Property</h3>

                </div>

                <span className="plot-status-badge">Available</span>

              </div>

              <div className="plot-detail-list">

                <div className="plot-detail-row">

                  <span className="plot-detail-icon">

                    <MapPinned size={16} />

                  </span>

                  <div>

                    <small>Plot Number</small>

                    <strong>{plotNumbers || "-"}</strong>

                  </div>

                </div>

                <div className="plot-detail-row">

                  <span className="plot-detail-icon">

                    <Ruler size={16} />

                  </span>

                  <div>

                    <small>Plot Size</small>

                    <strong>{plotSizes || "-"}</strong>

                  </div>

                </div>

                <div className="plot-detail-row">

                  <span className="plot-detail-icon">

                    <Layers3 size={16} />

                  </span>

                  <div>

                    <small>Facing</small>

                    <strong>

                      {bookingPlots

                        .map((item) => item.facing || "-")

                        .join(", ")}

                    </strong>

                  </div>

                </div>

                <div className="plot-detail-row">

                  <span className="plot-detail-icon">

                    <Building2 size={16} />

                  </span>

                  <div>

                    <small>Road Width</small>

                    <strong>

                      {bookingPlots

                        .map(

                          (item) =>

                            item.road_width || item.roadWidth || "24 Ft"

                        )

                        .join(", ")}

                    </strong>

                  </div>

                </div>

                <div className="plot-detail-row">

                  <span className="plot-detail-icon">

                    <IndianRupee size={16} />

                  </span>

                  <div>

                    <small>Original Plot Amount</small>

                    <strong>

                      ₹{totalAmount.toLocaleString("en-IN")}

                    </strong>

                  </div>

                </div>

                <div className="plot-detail-row">

                  <span className="plot-detail-icon">

                    <CreditCard size={16} />

                  </span>

                  <div>

                    <small>Registration Amount (₹210 / Sq.Yd)</small>

                    <strong>

                      ₹{registrationAmount.toLocaleString("en-IN")}

                    </strong>

                  </div>

                </div>

                <div className="plot-detail-row">

                  <span className="plot-detail-icon">

                    <WalletCards size={16} />

                  </span>

                  <div>

                    <small>Balance Amount</small>

                    <strong>

                      ₹{balance.toLocaleString("en-IN")}

                    </strong>

                  </div>

                </div>

              </div>

              <div className="plot-total-card">

                <span className="plot-total-icon">

                  <IndianRupee size={19} />

                </span>

                <div>

                  <small>Total Payable (Plot + Registration)</small>

                  <strong>

                    ₹{totalPayableAmount.toLocaleString("en-IN")}

                  </strong>

                </div>

              </div>

            </aside>

            <div className="booking-form-column">

              <section className="first-form-section">

                <div className="first-form-heading">

                  <span className="first-form-icon blue">

                    <UserRound size={16} />

                  </span>

                  <div>

                    <strong>Customer Information</strong>

                    <small>Enter customer details</small>

                  </div>

                </div>

                <div className="first-form-grid">

                  <BookingField

                    icon={<UserRound size={15} />}

                    label="Customer Name"

                    required

                  >

                    <input

                      type="text"

                      name="name"

                      placeholder="Enter customer name"

                      value={customer.name}

                      onChange={handleChange}

                      autoComplete="name"

                      disabled={loading}

                    />

                  </BookingField>

                  <BookingField

                    icon={<Smartphone size={15} />}

                    label="Mobile Number"

                    required

                  >

                    <input

                      type="tel"

                      name="mobile"

                      placeholder="Enter mobile number"

                      value={customer.mobile}

                      onChange={handleChange}

                      autoComplete="tel"

                      inputMode="numeric"

                      maxLength={10}

                      disabled={loading}

                    />

                  </BookingField>

                </div>

                <BookingField

                  icon={<MapPinned size={15} />}

                  label="Address (Optional)"

                >

                  <textarea

                    name="address"

                    placeholder="Enter complete address"

                    value={customer.address}

                    onChange={handleChange}

                    rows={2}

                    disabled={loading}

                  />

                </BookingField>

              </section>

              <section className="first-form-section payment-section">

                <div className="first-form-heading">

                  <span className="first-form-icon gold">

                    <WalletCards size={16} />

                  </span>

                  <div>

                    <strong>Payment Details</strong>

                    <small>Enter advance and payment method</small>

                  </div>

                </div>

                <div className="first-form-grid">

                  <BookingField

                    icon={<CreditCard size={15} />}

                    label="Payment Mode"

                  >

                    <select

                      name="payment_mode"

                      value={customer.payment_mode}

                      onChange={handleChange}

                      disabled={loading}

                    >

                      <option value="Cash">Cash</option>

                      <option value="UPI">UPI</option>

                      <option value="Bank Transfer">Bank Transfer</option>

                      <option value="Cheque">Cheque</option>

                    </select>

                  </BookingField>

                  <BookingField

                    icon={<IndianRupee size={15} />}

                    label="Advance Amount"

                  >

                    <div className="booking-money-input">

                      <IndianRupee size={15} />

                      <input

                        type="text"

                        name="advance"

                        inputMode="numeric"

                        placeholder="0"

                        value={customer.advance}

                        onChange={handleChange}

                        disabled={loading}

                      />

                    </div>

                  </BookingField>

                </div>

                <label className="booking-confirm-check">

                  <input

                    type="checkbox"

                    checked={confirmed}

                    onChange={(event) =>

                      setConfirmed(event.target.checked)

                    }

                    disabled={loading}

                  />

                  <span>

                    I confirm that the customer and payment details are

                    correct.

                  </span>

                </label>

              </section>

            </div>

          </div>

        </div>

        <footer className="booking-modal-footer first-style-footer">

          <div className="booking-footer-note">

            <ShieldCheck size={15} />

            <span>Review details before booking.</span>

          </div>

          <div className="booking-footer-actions">

            <button

              type="button"

              className="booking-cancel-btn"

              onClick={onClose}

              disabled={loading}

            >

              Cancel

            </button>

            <button

              type="button"

              className="booking-save-btn"

              onClick={bookPlot}

              disabled={loading}

            >

              {loading ? (

                <>

                  <span className="booking-spinner" />

                  Booking...

                </>

              ) : (

                <>

                  <CheckCircle2 size={16} />

                  Confirm Booking

                </>

              )}

            </button>

          </div>

        </footer>

      </section>

    </div>

  );

}

function BookingField({ icon, label, required = false, children }) {

  return (

    <label className="booking-field">

      <span>

        <i>{icon}</i>

        {label}

        {required && <b>*</b>}

      </span>

      {children}

    </label>

  );

}

export default BookPlotModal;

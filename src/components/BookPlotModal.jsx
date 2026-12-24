
import { useEffect, useState } from "react";
import {
  X, CalendarDays, Layers3, UserRound,
  UserPlus, Users, WalletCards, CheckCircle2,
  Building2, MapPin, Ruler, Compass,
  IndianRupee, Coins, Pencil, Phone,
  CreditCard, Settings, ChevronDown,
  FileText, Scale
} from "lucide-react";

import { toast } from "react-toastify";
import { supabase } from "../services/supabase";
import BookingSuccessPopup from "./BookingSuccessPopup";
import { bookPlotsWithReservation } from "../services/plotReservationService";
import "./BookPlotModal.css";

const money = (value) =>
  "₹" + Number(value || 0).toLocaleString("en-IN");

const today = () => {
  const date = new Date();

  return new Date(
    date.getTime() - date.getTimezoneOffset() * 60000
  ).toISOString().slice(0, 10);
};

const emptyCustomer = {
  name: "",
  mobile: "",
  address: "",
  alternate_mobile: "",
  email: ""
};

const preparePlot = (plot) => ({
  ...plot,
  plot_size: plot.plot_size ?? plot.size ?? 0,
  rate: plot.rate ?? 0,
  price: plot.price ?? 0,
  facing: plot.facing || "",
  road_width: plot.road_width || ""
});

export default function BookPlotModal({
  plot,
  selectedPlots = [],
  reservation = null,
  onClose
}) {

  const initialPlots = selectedPlots.length
    ? selectedPlots
    : plot ? [plot] : [];

  const [rows, setRows] = useState(
    initialPlots.map(preparePlot)
  );

  const [venture, setVenture] = useState(
    String(initialPlots[0]?.venture_id ?? "")
  );

  const [ventures, setVentures] = useState([]);
  const [available, setAvailable] = useState([]);
  const [customers, setCustomers] = useState([]);

  const [type, setType] = useState("new");
  const [cid, setCid] = useState("");
  const [person, setPerson] = useState(() => reservation
    ? {...emptyCustomer, name: reservation.customer_name || "", mobile: reservation.mobile || ""}
    : {...emptyCustomer});
  const [reservationNow, setReservationNow] = useState(Date.now());
  useEffect(() => {
    if (!reservation) return;
    const timer = window.setInterval(() => setReservationNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [reservation]);

  const [date, setDate] = useState(today);
  const [status, setStatus] = useState("Booked");
  const [regStatus, setRegStatus] = useState("Pending");
  const [mode, setMode] = useState("Cash");
  const [notes, setNotes] = useState("");

  const [include, setInclude] = useState(true);
  const [regRate, setRegRate] = useState("210");
  const [discount, setDiscount] = useState("0");
  const [advance, setAdvance] = useState("");

  const [manual, setManual] = useState(false);
  const [agreed, setAgreed] = useState("");

  const [editProperty, setEditProperty] = useState(false);
  const [advanced, setAdvanced] = useState(false);

  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [ready, setReady] = useState(false);

  // Load database details

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const results = await Promise.all([
          supabase
            .from("ventures")
            .select("id,village,phase_name"),

          supabase
            .from("plots")
            .select("*")
            .eq("status", "Available")
            .is("customer_id", null),

          supabase
            .from("customers")
            .select(
              "id,name,mobile,address,venture_id,alternate_mobile,email"
            )
        ]);

        if (!active) return;

        const failed = results.find(
          (result) => result.error
        );

        if (failed) throw failed.error;

        setVentures(results[0].data || []);
        setAvailable(results[1].data || []);
        setCustomers(results[2].data || []);
        setReady(true);

      } catch (error) {
        if (active) {
          toast.error(error.message);
        }
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, []);

  // Payment calculations

  const size = rows.reduce(
    (sum, item) => sum + Number(item.plot_size || 0),
    0
  );

  const base = rows.reduce(
    (sum, item) => sum + Number(item.price || 0),
    0
  );

  const registration = include
    ? size * Number(regRate)
    : 0;

  const total = manual
    ? Number(agreed)
    : base + registration - Number(discount);

  const advanceAmount = Number(advance || 0);
  const balance = total - advanceAmount;

  const currentVenture = ventures.find(
    (item) => String(item.id) === venture
  );

  const ventureName = currentVenture
    ? `${currentVenture.village || ""} – ${
        currentVenture.phase_name || ""
      }`
    : "Selected venture";

  const plotNumbers = rows
    .map((item) => `#${item.plot_no}`)
    .join(", ");

  const facing = [
    ...new Set(
      rows.map((item) => item.facing).filter(Boolean)
    )
  ].join(", ");

  const rates = [
    ...new Set(
      rows.map((item) => Number(item.rate || 0))
    )
  ];

  const rateDisplay = rates.length === 1
    ? money(rates[0])
    : rates.length ? "Multiple rates" : "—";

  // Customer details

  function updatePerson(key, value) {
    setPerson((previous) => ({
      ...previous,
      [key]: value
    }));
  }

  function pickCustomer(id) {
    setCid(id);

    const customer = customers.find(
      (item) => String(item.id) === id
    );

    setPerson(
      customer
        ? {
            name: customer.name || "",
            mobile: customer.mobile || "",
            address: customer.address || "",
            alternate_mobile:
              customer.alternate_mobile || "",
            email: customer.email || ""
          }
        : reservation
          ? {...emptyCustomer, name: reservation.customer_name || "", mobile: reservation.mobile || ""}
          : { ...emptyCustomer }
    );
  }

  // Edit property details

  function changePlot(id, key, value) {
    setRows((previous) =>
      previous.map((item) => {

        if (String(item.id) !== String(id)) {
          return item;
        }

        const updated = {
          ...item,
          [key]: value
        };

        if (key === "rate" || key === "plot_size") {
          updated.price =
            Number(updated.rate) *
            Number(updated.plot_size);
        }

        return updated;
      })
    );
  }

  function addPlot(id) {
    const selected = available.find(
      (item) => String(item.id) === id
    );

    if (!selected) return;

    setRows((previous) => {
      if (
        previous.some(
          (item) => String(item.id) === id
        )
      ) {
        return previous;
      }

      return [...previous, preparePlot(selected)];
    });
  }

  // Reusable input

  const field = (
    label,
    value,
    onChange,
    options = {},
    Icon = null
  ) => (
    <label className="qb-field">
      <span>{label}</span>

      <div className="qb-input-wrap">
        {Icon && <Icon size={17} />}

        <input
          value={value}
          onChange={(event) =>
            onChange(event.target.value)
          }
          {...options}
        />
      </div>
    </label>
  );

  // Reusable dropdown

  const select = (
    label,
    value,
    onChange,
    options,
    Icon = null
  ) => (
    <label className="qb-field">
      <span>{label}</span>

      <div className="qb-input-wrap">
        {Icon && <Icon size={17} />}

        <select
          value={value}
          onChange={(event) =>
            onChange(event.target.value)
          }
        >
          {options.map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      </div>
    </label>
  );

  const choices = (items) =>
    items.map((item) => [item, item]);

  // Property information card

  const propertyItem = (Icon, label, value) => (
    <div className="qb-property-item">
      <div className="qb-property-icon">
        <Icon size={20} />
      </div>

      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );

  // Confirm booking

  async function saveBooking() {
    if (busy) return;
    if (reservation) {
      if (Date.parse(reservation.expires_at) <= Date.now()) {
        toast.error("This reservation has expired. Return to Plots and refresh.");
        return;
      }
      if (rows.length !== 1 || String(rows[0].id) !== String(reservation.plot_id) || person.mobile !== reservation.mobile) {
        toast.error("Reserved plots must be booked for the same reserved mobile number.");
        return;
      }
    }

    if (!ready) {
      toast.error("Booking details are not loaded");
      return;
    }

    if (!rows.length || !venture) {
      toast.error("Select at least one plot");
      return;
    }

    if (type === "existing" && !cid) {
      toast.error("Select an existing customer");
      return;
    }

    if (!person.name.trim()) {
      toast.error("Enter customer name");
      return;
    }

    if (!/^\d{10}$/.test(person.mobile)) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }

    if (
      person.alternate_mobile &&
      !/^\d{10}$/.test(person.alternate_mobile)
    ) {
      toast.error("Invalid alternate mobile number");
      return;
    }

    if (
      person.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)
    ) {
      toast.error("Invalid email address");
      return;
    }

    if (!date || !mode || !regStatus.trim()) {
      toast.error("Complete booking settings");
      return;
    }

    const invalidPlot = rows.some(
      (item) =>
        !Number.isInteger(Number(item.plot_size)) ||
        Number(item.plot_size) <= 0 ||
        !Number.isFinite(Number(item.rate)) ||
        Number(item.rate) < 0 ||
        !Number.isFinite(Number(item.price)) ||
        Number(item.price) < 0 ||
        String(item.venture_id) !== venture
    );

    if (invalidPlot) {
      toast.error("Check property details");
      return;
    }

    const invalidAmount = [
      registration,
      total,
      advanceAmount,
      Number(discount),
      Number(regRate)
    ].some(
      (amount) =>
        !Number.isFinite(amount) || amount < 0
    );

    if (invalidAmount) {
      toast.error("Enter valid payment amounts");
      return;
    }

    if (advanceAmount > total) {
      toast.error("Advance cannot exceed total payable");
      return;
    }

    setBusy(true);

    try {
      await bookPlotsWithReservation({
            plots: rows.map((item) => ({
              id: item.id,
              plot_size: Number(item.plot_size),
              facing: item.facing,
              road_width: item.road_width,
              rate: Number(item.rate),
              price: Number(item.price)
            })),

            venture_id: venture,

            customer_id:
              type === "existing" ? cid : null,

            ...person,

            booking_date: date,
            status,
            registration_status: regStatus,
            payment_mode: mode,
            notes,

            registration_amount: registration,
            total_amount: total,
            advance: advanceAmount
          }, reservation?.id || null
      );

      setSuccess(true);

      void supabase
        .from("activities")
        .insert([
          {
            title: "Plot Booked",
            description:
              `${person.name} booked Plot(s): ` +
              rows.map((item) => item.plot_no).join(", "),
            type: "booking"
          }
        ])
        .then(({ error }) => {
          if (error) console.warn(error);
        });

    } catch (error) {
      console.error("Booking failed:", error);

      toast.error(
        error.message || "Unable to complete booking"
      );

    } finally {
      setBusy(false);
    }
  }

  // Original success popup

  if (success) {
    return <BookingSuccessPopup onClose={onClose} />;
  }

  return (
    <div className="qb-overlay">

      <section
        className="qb-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Book Plot"
      >

        {/* HEADER */}

        <header className="qb-header">

          <div className="qb-header-icon">
            <CalendarDays size={29} />
          </div>

          <div className="qb-header-title">
            <h2>
              {rows.length === 1
                ? `Book Plot – #${rows[0].plot_no}`
                : `Book ${rows.length} Plots`}
            </h2>

            <p>
              {reservation ? "Convert reservation into a confirmed booking" : "Register a booking and record payment details"}
            </p>
          </div>

          <button
            className="qb-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
          >
            <X size={22} />
          </button>

        </header>

        {/* MAIN BODY */}

        <div className="qb-body">

          <fieldset disabled={busy}>
            {reservation && <div className="qb-reservation-banner" role="status">
              <CalendarDays size={18}/>
              <div><strong>{Date.parse(reservation.expires_at) <= reservationNow ? "Reservation expired — cannot confirm" : "Reserved for " + reservation.customer_name}</strong>
                <span>Expires: {new Date(reservation.expires_at).toLocaleString("en-IN", {timeZone:"Asia/Kolkata"})} IST. Booking will consume this reservation only after successful confirmation.</span>
              </div>
            </div>}

            {/* PROPERTY DETAILS */}

            <section className="qb-panel qb-property">

              <div className="qb-panel-heading">

                <h3>
                  <Layers3 />
                  Property Details
                </h3>

                <button
                  className="qb-edit-button"
                  type="button"
                  onClick={() =>
                    setEditProperty(!editProperty)
                  }
                  disabled={!!reservation}
                  title={reservation ? "Reserved plot is fixed during conversion" : "Edit property"}
                >
                  {editProperty
                    ? <CheckCircle2 size={15} />
                    : <Pencil size={15} />}

                  {editProperty
                    ? "Done"
                    : "Edit Property Details"}
                </button>

              </div>

              {!editProperty && (
                <div className="qb-property-grid">

                  {propertyItem(
                    Building2,
                    "Venture / Phase",
                    ventureName
                  )}

                  {propertyItem(
                    MapPin,
                    "Plot No.",
                    plotNumbers || "—"
                  )}

                  {propertyItem(
                    Ruler,
                    "Size",
                    `${size} Sq.Yds`
                  )}

                  {propertyItem(
                    Compass,
                    "Facing",
                    facing || "—"
                  )}

                  {propertyItem(
                    IndianRupee,
                    "Rate / Sq.Yd",
                    rateDisplay
                  )}

                  {propertyItem(
                    Coins,
                    "Plot Amount",
                    money(base)
                  )}

                </div>
              )}

              {/* PROPERTY EDITOR */}

              {editProperty && (
                <div className="qb-property-editor">

                  <div className="qb-fields">

                    {select(
                      "Venture / Phase",
                      venture,
                      (value) => {
                        setVenture(value);
                        setRows([]);

                        if (type === "existing") {
                          pickCustomer("");
                        }
                      },
                      [
                        ["", "Select venture"],
                        ...ventures.map((item) => [
                          String(item.id),
                          `${item.village || ""} – ${
                            item.phase_name || ""
                          }`
                        ])
                      ]
                    )}

                    {select(
                      "Add Available Plot",
                      "",
                      addPlot,
                      [
                        ["", "Select plot"],
                        ...available
                          .filter(
                            (item) =>
                              String(item.venture_id) === venture &&
                              !rows.some(
                                (row) =>
                                  String(row.id) === String(item.id)
                              )
                          )
                          .map((item) => [
                            String(item.id),
                            `Plot #${item.plot_no}`
                          ])
                      ]
                    )}

                  </div>

                  {rows.map((item) => (
                    <div
                      className="qb-edit-plot"
                      key={item.id}
                    >

                      <div className="qb-edit-plot-heading">

                        <strong>
                          Plot #{item.plot_no}
                        </strong>

                        <button
                          type="button"
                          aria-label="Remove plot"
                          onClick={() =>
                            setRows((previous) =>
                              previous.filter(
                                (row) => row.id !== item.id
                              )
                            )
                          }
                        >
                          <X size={16} />
                        </button>

                      </div>

                      <div className="qb-edit-fields">

                        {field(
                          "Size (Sq.Yds)",
                          item.plot_size,
                          (value) =>
                            changePlot(item.id, "plot_size", value),
                          { type: "number", min: 1 }
                        )}

                        {field(
                          "Facing",
                          item.facing,
                          (value) =>
                            changePlot(item.id, "facing", value),
                          { list: "qb-facing-options" }
                        )}

                        {field(
                          "Road Width",
                          item.road_width,
                          (value) =>
                            changePlot(item.id, "road_width", value),
                          { list: "qb-road-options" }
                        )}

                        {field(
                          "Rate / Sq.Yd",
                          item.rate,
                          (value) =>
                            changePlot(item.id, "rate", value),
                          { type: "number", min: 0 }
                        )}

                        {field(
                          "Plot Amount",
                          item.price,
                          (value) =>
                            changePlot(item.id, "price", value),
                          { type: "number", min: 0 }
                        )}

                      </div>

                    </div>
                  ))}

                </div>
              )}

              <datalist id="qb-facing-options">
                {[
                  "North", "South", "East", "West",
                  "North-East", "North-West",
                  "South-East", "South-West"
                ].map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>

              <datalist id="qb-road-options">
                {[
                  "24 Ft", "30 Ft", "33 Ft",
                  "40 Ft", "60 Ft"
                ].map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>

            </section>

            {/* CUSTOMER AND PAYMENT SUMMARY */}

            <div className="qb-main-grid">

              {/* CUSTOMER DETAILS */}

              <section className="qb-panel qb-customer">

                <div className="qb-panel-heading">
                  <h3>
                    <UserRound />
                    Customer & Booking Details
                  </h3>
                </div>

                <div className="qb-customer-switch">

                  <button
                    type="button"
                    className={type === "new" ? "active" : ""}
                    onClick={() => {
                      if (type !== "new") {
                        setType("new");
                        pickCustomer("");
                      }
                    }}
                  >
                    <UserPlus size={18} />
                    New Customer
                  </button>

                  <button
                    type="button"
                    className={type === "existing" ? "active" : ""}
                    onClick={() => {
                      if (type !== "existing") {
                        setType("existing");
                        pickCustomer("");
                      }
                    }}
                  >
                    <Users size={18} />
                    Existing Customer
                  </button>

                </div>

                {type === "existing" &&
                  select(
                    "Select Customer",
                    cid,
                    pickCustomer,
                    [
                      ["", "Choose customer"],
                      ...customers
                        .filter(
                          (item) =>
                            !item.venture_id ||
                            String(item.venture_id) === venture
                        )
                        .map((item) => [
                          String(item.id),
                          `${item.name} – ${item.mobile}`
                        ])
                    ],
                    Users
                  )
                }

                <div className="qb-fields">

                  {field(
                    "Customer Name *",
                    person.name,
                    (value) => updatePerson("name", value),
                    {
                      placeholder: "Enter customer name",
                      autoComplete: "name"
                    },
                    UserRound
                  )}

                  {field(
                    "Mobile Number *",
                    person.mobile,
                    (value) =>
                      updatePerson(
                        "mobile",
                        value.replace(/\D/g, "").slice(0, 10)
                      ),
                    {
                      placeholder: "10-digit mobile number",
                      type: "tel",
                      inputMode: "numeric",
                      maxLength: 10
                    },
                    Phone
                  )}

                </div>

                <label className="qb-field">

                  <span>Address</span>

                  <div className="qb-input-wrap qb-textarea">

                    <MapPin size={18} />

                    <textarea
                      rows={2}
                      placeholder="Enter customer address"
                      value={person.address}
                      onChange={(event) =>
                        updatePerson("address", event.target.value)
                      }
                    />

                  </div>

                </label>

                <div className="qb-fields">

                  {field(
                    "Advance Amount (₹)",
                    advance,
                    setAdvance,
                    {
                      type: "number",
                      min: 0,
                      step: "0.01",
                      placeholder: "Enter advance amount"
                    },
                    WalletCards
                  )}

                  {select(
                    "Payment Mode",
                    mode,
                    setMode,
                    choices([
                      "Cash",
                      "UPI",
                      "Bank Transfer",
                      "Cheque",
                      "Card",
                      "Other"
                    ]),
                    CreditCard
                  )}

                </div>

              </section>

              {/* PAYMENT SUMMARY */}

              <section className="qb-panel qb-summary">

                <div className="qb-panel-heading">
                  <h3>
                    <Coins />
                    Payment Summary
                  </h3>
                </div>

                <div className="qb-summary-line qb-summary-highlight qb-summary-plot">
                  <div className="qb-summary-label">
                    <Coins size={19} aria-hidden="true" />
                    <span>Plot Amount (Before Registration)</span>
                  </div>
                  <strong>{money(base)}</strong>
                </div>

                <div className="qb-summary-line qb-summary-highlight qb-summary-registration">
                  <div className="qb-summary-label">
                    <FileText size={19} aria-hidden="true" />
                    <span>
                      Registration Charges
                      {include && (
                        <small>
                          {" "}({size} × {money(regRate)})
                        </small>
                      )}
                    </span>
                  </div>
                  <strong>{money(registration)}</strong>
                </div>

                <div className="qb-summary-line">

                  <span>
                    {manual ? "Price Adjustment" : "Discount"}
                  </span>

                  <strong>
                    {money(base + registration - total)}
                  </strong>

                </div>

                <div className="qb-total">

                  <span>Total Payable</span>

                  <strong>{money(total)}</strong>

                </div>

                <div className="qb-payment-grid">

                  <div className="qb-paid">

                    <WalletCards size={26} />

                    <div>
                      <span>Advance Paid</span>
                      <strong>{money(advanceAmount)}</strong>
                    </div>

                  </div>

                  <div className="qb-balance">

                    <Scale size={26} />

                    <div>
                      <span>Balance Due</span>
                      <strong>{money(balance)}</strong>
                    </div>

                  </div>

                </div>

                <div className="qb-status-strip">

                  <div>
                    <CalendarDays size={19} />

                    <span>
                      Booking Status: <b>{status}</b>
                    </span>
                  </div>

                  <div>
                    <FileText size={19} />

                    <span>
                      Registration: <b>{regStatus}</b>
                    </span>
                  </div>

                </div>

                {type === "existing" && (
                  <small className="qb-existing-note">
                    Amounts shown apply to this additional booking only.
                  </small>
                )}

              </section>

            </div>

            {/* ADVANCED SETTINGS */}

            <section className="qb-panel qb-advanced">

              <button
                className="qb-advanced-toggle"
                type="button"
                aria-expanded={advanced}
                onClick={() => setAdvanced(!advanced)}
              >

                <Settings size={22} />

                <span>
                  Advanced Booking Settings (Optional)
                </span>

                <ChevronDown
                  size={21}
                  className={advanced ? "rotated" : ""}
                />

              </button>

              {advanced && (
                <div className="qb-advanced-body">

                  <div className="qb-advanced-grid">

                    {field(
                      "Booking Date",
                      date,
                      setDate,
                      { type: "date" }
                    )}

                    {select(
                      "Plot Status",
                      status,
                      setStatus,
                      choices(["Booked", "Sold"])
                    )}

                    {field(
                      "Registration Status",
                      regStatus,
                      setRegStatus,
                      { list: "qb-registration-options" }
                    )}

                    {field(
                      "Discount (₹)",
                      discount,
                      setDiscount,
                      {
                        type: "number",
                        min: 0,
                        disabled: manual
                      }
                    )}

                    {field(
                      "Registration Rate / Sq.Yd",
                      regRate,
                      setRegRate,
                      {
                        type: "number",
                        min: 0,
                        disabled: !include
                      }
                    )}

                    {field(
                      "Alternate Mobile",
                      person.alternate_mobile,
                      (value) =>
                        updatePerson(
                          "alternate_mobile",
                          value.replace(/\D/g, "").slice(0, 10)
                        ),
                      {
                        type: "tel",
                        maxLength: 10
                      }
                    )}

                    {field(
                      "Email Address",
                      person.email,
                      (value) => updatePerson("email", value),
                      { type: "email" }
                    )}

                  </div>

                  <datalist id="qb-registration-options">
                    {[
                      "Pending",
                      "In Progress",
                      "Completed"
                    ].map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>

                  <div className="qb-checkbox-row">

                    <label>
                      <input
                        type="checkbox"
                        checked={include}
                        onChange={(event) =>
                          setInclude(event.target.checked)
                        }
                      />
                      Include registration charges
                    </label>

                    <label>
                      <input
                        type="checkbox"
                        checked={manual}
                        onChange={(event) => {
                          setAgreed(String(total));
                          setManual(event.target.checked);
                        }}
                      />
                      Manual total payable
                    </label>

                  </div>

                  {manual &&
                    field(
                      "Agreed Total Amount (₹)",
                      agreed,
                      setAgreed,
                      {
                        type: "number",
                        min: 0
                      }
                    )
                  }

                  <label className="qb-field">

                    <span>Booking Notes</span>

                    <div className="qb-input-wrap">

                      <textarea
                        rows={2}
                        value={notes}
                        placeholder="Enter optional notes"
                        onChange={(event) =>
                          setNotes(event.target.value)
                        }
                      />

                    </div>

                  </label>

                </div>
              )}

            </section>

          </fieldset>

        </div>

        {/* FOOTER */}

        <footer className="qb-footer">

          <button
            className="qb-cancel"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>

          <button
            className="qb-confirm"
            onClick={saveBooking}
            disabled={busy || !ready || (!!reservation && Date.parse(reservation.expires_at) <= reservationNow)}
          >

            <CheckCircle2 size={20} />

            {busy ? "Booking..." : "Confirm Booking"}

          </button>

        </footer>

      </section>

    </div>
  );
}

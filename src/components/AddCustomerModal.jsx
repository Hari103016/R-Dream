import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UserPlus, X, Plus, Trash2, Check, LoaderCircle } from "lucide-react";
import { supabase } from "../services/supabase";
import { useSuccessPopup } from "../context/SuccessPopupContext";
import "./AddCustomerModal.css";
import { findDuplicateCustomers, confirmPossibleDuplicates } from "../services/duplicateService";

const REGISTRATION_RATE = 210;

const today = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
};

const roundMoney = (value) => Math.round(value * 100) / 100;
const money = (value) =>
  Number.isFinite(value)
    ? "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : "—";

const ventureLabel = (venture) =>
  [venture.village, venture.phase_name].filter(Boolean).join(" – ") ||
  "Venture " + venture.id;

const preparePlot = (plot) => {
  const size = Number(plot.plot_size ?? plot.size ?? 0);
  const rate = Number(plot.rate ?? 0);
  const price = plot.price == null || plot.price === ""
    ? roundMoney(size * rate)
    : Number(plot.price);

  return {
    ...plot,
    plot_size: size,
    rate,
    price,
    facing: plot.facing || "",
    road_width: plot.road_width || "",
  };
};

const calculateAmounts = (plots, form) => {
  const size = plots.reduce((sum, plot) => sum + plot.plot_size, 0);
  const base = roundMoney(plots.reduce((sum, plot) => sum + plot.price, 0));
  const registration = form.registration_amount === ""
    ? roundMoney(size * REGISTRATION_RATE)
    : Number(form.registration_amount);
  const discount = Number(form.discount || 0);
  const additional = Number(form.additional_charges || 0);
  const advance = Number(form.amount_paid || 0);
  const total = roundMoney(base + registration + additional - discount);

  return {
    size, base, registration, discount, additional, advance, total,
    balance: roundMoney(total - advance),
  };
};

function Field({ label, required = false, className = "", children }) {
  return (
    <label className={`rac-field ${className}`}>
      <span className="rac-label">
        {label}{required && <span className="rac-required"> *</span>}
      </span>
      {children}
    </label>
  );
}

function Panel({ title, className = "", children }) {
  return (
    <section className={`rac-panel ${className}`}>
      <h3>{title}</h3>
      <div className="rac-panel-body">{children}</div>
    </section>
  );
}

function AddCustomerModal({ onClose }) {
  const showSuccess = useSuccessPopup();
  const nameRef = useRef(null);
  const busyRef = useRef(false);

  const [form, setForm] = useState(() => ({
    name: "",
    mobile: "",
    email: "",
    alternate_mobile: "",
    address: "",
    booking_date: today(),
    status: "Booked",
    payment_mode: "Cash",
    registration_amount: "",
    discount: "",
    additional_charges: "",
    amount_paid: "",
    notes: "",
  }));

  const [ventures, setVentures] = useState([]);
  const [ventureId, setVentureId] = useState("");
  const [available, setAvailable] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [addingPlot, setAddingPlot] = useState(false);
  const [loadingVentures, setLoadingVentures] = useState(true);
  const [loadingPlots, setLoadingPlots] = useState(false);
  const [ventureError, setVentureError] = useState("");
  const [plotError, setPlotError] = useState("");
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const previousFocus = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameRef.current?.focus();
    return () => {
      document.body.style.overflow = oldOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    function handleKey(event) {
      if (event.key === "Escape" && !busyRef.current) {
        event.preventDefault();
        onClose?.();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoadingVentures(true);
    setVentureError("");

    async function loadVentures() {
      try {
        const { data, error } = await supabase
          .from("ventures")
          .select("id,village,phase_name")
          .order("village");
        if (error) throw error;
        if (active) setVentures(data || []);
      } catch (err) {
        if (active) setVentureError(err.message || "Unable to load ventures.");
      } finally {
        if (active) setLoadingVentures(false);
      }
    }

    loadVentures();
    return () => { active = false; };
  }, [reload]);

  useEffect(() => {
    let active = true;
    setAvailable([]);
    setPlotError("");

    if (!ventureId) {
      setLoadingPlots(false);
      return;
    }

    setLoadingPlots(true);
    async function loadPlots() {
      try {
        // Load available, unassigned plots for the selected venture.
        const results = [];
        const pageSize = 500;
        for (let start = 0; ; start += pageSize) {
          const { data, error } = await supabase
            .from("plots")
            .select("*")
            .eq("venture_id", ventureId)
            .eq("status", "Available")
            .is("customer_id", null)
            .order("id")
            .range(start, start + pageSize - 1);
          if (!active) return;
          if (error) throw error;
          results.push(...(data || []));
          if ((data || []).length < pageSize) break;
        }
        const plots = results.map(preparePlot).sort((a, b) =>
          String(a.plot_no).localeCompare(String(b.plot_no), "en", {
            numeric: true,
          })
        );
        setAvailable(plots);
        setSelectedIds((previous) =>
          previous.filter((id) => plots.some((plot) => String(plot.id) === id))
        );
      } catch (err) {
        if (active) setPlotError(err.message || "Unable to load plots.");
      } finally {
        if (active) setLoadingPlots(false);
      }
    }

    loadPlots();
    return () => { active = false; };
  }, [ventureId, reload]);

  const selectedPlots = selectedIds
    .map((id) => available.find((plot) => String(plot.id) === id))
    .filter(Boolean);
  const remaining = available.filter(
    (plot) => !selectedIds.includes(String(plot.id))
  );
  const values = calculateAmounts(selectedPlots, form);
  const joinValues = (key) =>
    [...new Set(selectedPlots.map((plot) => plot[key]).filter(
      (value) => value !== "" && value != null
    ))];
  const rates = joinValues("rate");
  const rateLabel = rates.length === 1
    ? money(rates[0])
    : rates.length > 1 ? "Multiple rates" : "";

  function update(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
  }

  function changeVenture(event) {
    setVentureId(event.target.value);
    setSelectedIds([]);
    setAddingPlot(false);
    setAvailable([]);
    setForm((previous) => ({ ...previous, registration_amount: "" }));
    setError("");
  }

  function changePlotIds(ids) {
    setSelectedIds([...new Set(ids.filter(Boolean))]);
    setForm((previous) => ({ ...previous, registration_amount: "" }));
    setError("");
  }

  function close() {
    if (!busyRef.current) onClose?.();
  }

  async function saveCustomer(event) {
    event.preventDefault();
    if (busyRef.current) return;
    setError("");

    if (!form.name.trim()) {
      setError("Please enter the customer name.");
      return;
    }
    if (!/^\d{10}$/.test(form.mobile.trim())) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }
    if (form.alternate_mobile.trim() && !/^\d{10}$/.test(form.alternate_mobile.trim())) {
      setError("Enter a valid alternate mobile number.");
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (!ventureId || !selectedPlots.length || loadingPlots ||
        selectedPlots.length !== selectedIds.length) {
      setError("Select a venture and at least one available plot.");
      return;
    }
    if (selectedPlots.some((plot) =>
      String(plot.venture_id) !== ventureId ||
      !Number.isInteger(plot.plot_size) || plot.plot_size <= 0 ||
      !Number.isFinite(plot.rate) || plot.rate < 0 ||
      !Number.isFinite(plot.price) || plot.price < 0
    )) {
      setError("A selected plot has invalid property details. Check it on the Plots page.");
      return;
    }
    if (!form.booking_date || !["Booked", "Sold"].includes(form.status)) {
      setError("Complete the booking details.");
      return;
    }
    if ([values.base, values.registration, values.discount, values.additional,
         values.advance, values.total].some((value) =>
      !Number.isFinite(value) || value < 0
    )) {
      setError("Enter valid non-negative amounts. Discount cannot exceed the total charges.");
      return;
    }
    if (values.advance > values.total) {
      setError("Advance paid cannot exceed the total payable.");
      return;
    }

    busyRef.current = true;
    setSaving(true);

    const notes = [
      form.notes.trim(),
      (values.discount || values.additional)
        ? `Pricing breakdown: Plot amount ${money(values.base)}; Registration ${money(values.registration)}; Discount ${money(values.discount)}; Additional charges ${money(values.additional)}; Agreed total ${money(values.total)}.`
        : "",
    ].filter(Boolean).join("\n\n");

    try {
      const matches = await findDuplicateCustomers(form);
      const proceed = await confirmPossibleDuplicates(matches, {
        message: "This mobile number or email matches an existing customer. Use the existing customer when booking additional plots, or continue only if this is a different customer.",
        customerLinks: true,
      });
      if (!proceed) {
        busyRef.current = false;
        setSaving(false);
        return;
      }
      // Same server-side booking operation used by BookPlotModal.
      // Do not insert the customer or advance payment separately.
      const { data, error: bookingError } = await supabase.rpc(
        "admin_book_plots_full",
        {
          p_data: {
            plots: selectedPlots.map((plot) => ({
              id: plot.id,
              plot_size: plot.plot_size,
              facing: plot.facing,
              road_width: plot.road_width,
              rate: plot.rate,
              price: plot.price,
            })),
            venture_id: ventureId,
            customer_id: null,
            name: form.name.trim(),
            mobile: form.mobile.trim(),
            email: form.email.trim(),
            alternate_mobile: form.alternate_mobile.trim(),
            address: form.address.trim(),
            booking_date: form.booking_date,
            status: form.status,
            registration_status: "Pending",
            payment_mode: form.payment_mode,
            notes,
            registration_amount: values.registration,
            total_amount: values.total,
            advance: values.advance,
          },
        }
      );
      if (bookingError) throw bookingError;
      if (data === false) throw new Error("Unable to save the booking.");
    } catch (err) {
      console.error("Add customer error:", err);
      setError(err.message || "Unable to save customer. Please try again.");
      busyRef.current = false;
      setSaving(false);
      return;
    }

    busyRef.current = false;
    setSaving(false);
    showSuccess("Customer Added Successfully!", "add");
    onClose?.();
  }

  return createPortal(
    <div className="rd-add-customer-overlay">
      <div
        className="rd-add-customer-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rac-title"
      >
        <header className="rac-header">
          <h2 id="rac-title"><UserPlus size={29} /> Add New Customer</h2>
          <button type="button" className="rac-close" aria-label="Close"
            disabled={saving} onClick={close}><X size={24} /></button>
        </header>

        <form className="rac-form" onSubmit={saveCustomer}>
          <div className="rac-scroll">
            <fieldset className="rac-fieldset" disabled={saving}>
              <div className="rac-main-grid">
                <div className="rac-left-column">
                  <Panel title="Personal Details">
                    <div className="rac-fields">
                      <Field label="Customer Name" required>
                        <input ref={nameRef} name="name" value={form.name}
                          onChange={update} placeholder="Enter customer name"
                          autoComplete="name" required maxLength={150} />
                      </Field>
                      <Field label="Mobile Number" required>
                        <input type="tel" name="mobile" value={form.mobile}
                          onChange={update} placeholder="Enter mobile number"
                          autoComplete="tel-national" inputMode="numeric"
                          required maxLength={10} pattern="[0-9]{10}" />
                      </Field>
                      <Field label="Email">
                        <input type="email" name="email" value={form.email}
                          onChange={update} placeholder="Enter email address"
                          autoComplete="email" maxLength={254} />
                      </Field>
                      <Field label="Alternate Mobile">
                        <input type="tel" name="alternate_mobile" value={form.alternate_mobile}
                          onChange={update} placeholder="Enter alternate mobile"
                          inputMode="numeric" maxLength={10} pattern="[0-9]{10}" />
                      </Field>
                      <Field label="Address" className="rac-full">
                        <textarea name="address" value={form.address} onChange={update}
                          placeholder="Enter complete address" rows={2} maxLength={500}
                          autoComplete="street-address" />
                      </Field>
                    </div>
                  </Panel>

                  <Panel title="Booking Details">
                    <div className="rac-fields">
                      <Field label="Booking Date" required>
                        <input type="date" name="booking_date" value={form.booking_date}
                          onChange={update} required />
                      </Field>
                      <Field label="Booking Status" required>
                        <select name="status" value={form.status} onChange={update}>
                          <option value="Booked">Booked</option>
                          <option value="Sold">Sold</option>
                        </select>
                      </Field>
                    </div>
                  </Panel>
                </div>

                <Panel title="Property Details" className="rac-property">
                  <div className="rac-fields">
                    <Field label="Venture / Phase" required>
                      <select value={ventureId} onChange={changeVenture}
                        disabled={loadingVentures || !!ventureError} required>
                        <option value="">{loadingVentures ? "Loading ventures…" : "Select venture"}</option>
                        {ventures.map((venture) => (
                          <option key={venture.id} value={String(venture.id)}>{ventureLabel(venture)}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Plot Number" required>
                      <select value={selectedIds[0] || ""}
                        onChange={(event) => changePlotIds([event.target.value, ...selectedIds.slice(1)])}
                        disabled={!ventureId || loadingPlots || !!plotError} required>
                        <option value="">{loadingPlots ? "Loading plots…" : "Select plot"}</option>
                        {available.filter((plot) => !selectedIds.slice(1).includes(String(plot.id)))
                          .map((plot) => (
                            <option key={plot.id} value={String(plot.id)}>
                              Plot {plot.plot_no}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Plot Size (Sq.Yd)">
                      <input readOnly value={selectedPlots.length ? values.size : ""}
                        placeholder="Plot size" />
                    </Field>
                    <Field label="Facing">
                      <input readOnly value={joinValues("facing").join(", ")} placeholder="Facing" />
                    </Field>
                    <Field label="Road Width (Ft)">
                      <input readOnly value={joinValues("road_width").join(", ")} placeholder="Road width" />
                    </Field>
                    <Field label="Rate per Sq.Yd">
                      <input readOnly value={rateLabel} placeholder="Rate per sq.yd" />
                    </Field>
                  </div>

                  {(ventureError || plotError) && (
                    <div className="rac-load-error" role="alert">
                      <span>{ventureError || plotError}</span>
                      <button type="button" className="rac-outline"
                        onClick={() => setReload((value) => value + 1)}>Retry</button>
                    </div>
                  )}
                  {ventureId && !loadingPlots && !plotError && !available.length && (
                    <p className="rac-help">No available plots in this venture.</p>
                  )}

                  {selectedPlots.length > 1 && (
                    <div className="rac-plot-list">
                      {selectedPlots.map((plot) => (
                        <div className="rac-plot-row" key={plot.id}>
                          <span><strong>Plot {plot.plot_no}</strong> · {plot.plot_size} Sq.Yds</span>
                          <span>{money(plot.price)}</span>
                          <button type="button" className="rac-remove"
                            aria-label={`Remove plot ${plot.plot_no}`}
                            onClick={() => changePlotIds(
                              selectedIds.filter((id) => id !== String(plot.id))
                            )}><Trash2 size={16} /></button>
                        </div>
                      ))}
                    </div>
                  )}

                  {addingPlot && (
                    <Field label="Select additional plot" className="rac-extra-select">
                      <select value="" onChange={(event) => {
                        if (event.target.value) {
                          changePlotIds([...selectedIds, event.target.value]);
                          setAddingPlot(false);
                        }
                      }}>
                        <option value="">Choose available plot</option>
                        {remaining.map((plot) => (
                          <option value={String(plot.id)} key={plot.id}>
                            Plot {plot.plot_no} · {plot.plot_size} Sq.Yds
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}

                  <button className="rac-assign rac-outline" type="button"
                    disabled={!selectedPlots.length || !remaining.length || loadingPlots}
                    onClick={() => setAddingPlot((value) => !value)}>
                    {addingPlot ? <X size={18} /> : <Plus size={20} />}
                    {addingPlot ? "Cancel plot selection" : "Assign More Plots"}
                  </button>
                </Panel>
              </div>

              <Panel title="Financial Details" className="rac-financial">
                <div className="rac-finance-grid">
                  <Field label="Plot Amount (₹)">
                    <input readOnly value={money(values.base)} />
                  </Field>
                  <Field label="Registration Charges (₹)">
                    <input type="number" name="registration_amount" min="0" step="0.01"
                      value={form.registration_amount === "" ? values.registration : form.registration_amount}
                      onChange={update} title="Defaults to ₹210 per square yard; enter 0 to exclude charges" />
                  </Field>
                  <Field label="Discount (₹)">
                    <input type="number" name="discount" min="0" step="0.01"
                      value={form.discount} onChange={update} placeholder="₹0" />
                  </Field>
                  <Field label="Additional Charges (₹)">
                    <input type="number" name="additional_charges" min="0" step="0.01"
                      value={form.additional_charges} onChange={update} placeholder="₹0" />
                  </Field>
                  <Field label="Total Payable (₹)" className="rac-total">
                    <input readOnly value={money(values.total)} />
                  </Field>
                  <Field label="Advance Paid (₹)" className="rac-paid">
                    <input type="number" name="amount_paid" min="0" step="0.01"
                      value={form.amount_paid} onChange={update} placeholder="₹0" />
                  </Field>
                  <Field label="Balance Due (₹)" className="rac-balance">
                    <input readOnly value={money(values.balance)} />
                  </Field>
                </div>
                <div className="rac-finance-footer">
                  <div className="rac-help">
                    Registration defaults to ₹{REGISTRATION_RATE}/Sq.Yd. Enter 0 to exclude registration.
                    {(values.discount > 0 || values.additional > 0) &&
                      " Pricing adjustments are included in the total and recorded in customer notes."}
                  </div>
                  {values.advance > 0 && (
                    <Field label="Payment Mode" className="rac-payment-mode">
                      <select name="payment_mode" value={form.payment_mode} onChange={update}>
                        {["Cash", "UPI", "Bank Transfer", "Cheque", "Card", "Other"].map((mode) => (
                          <option key={mode}>{mode}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                </div>
              </Panel>

              <Panel title="Customer Notes">
                <textarea className="rac-notes" name="notes" aria-label="Customer notes"
                  placeholder="Enter notes (optional)" rows={2} maxLength={3500}
                  value={form.notes} onChange={update} />
              </Panel>
            </fieldset>
          </div>

          <footer className="rac-footer">
            {error && <div className="rac-error" role="alert">{error}</div>}
            <div className="rac-actions">
              <button className="rac-cancel" type="button" onClick={close} disabled={saving}>Cancel</button>
              <button className="rac-save" type="submit"
                disabled={saving || loadingVentures || loadingPlots || !!ventureError || !!plotError}>
                {saving ? <LoaderCircle className="rac-spin" size={18} /> : <Check size={18} />}
                {saving ? "Saving…" : "Save Customer"}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}

export default AddCustomerModal;

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import { Pencil, X, Plus, Check, LoaderCircle } from "lucide-react";
import { supabase } from "../services/supabase";
import { useSuccessPopup } from "../context/SuccessPopupContext";
import Customers from "./Customers";
import "./EditCustomer.css";

const currency = (value) =>
  Number.isFinite(Number(value))
    ? "₹" + Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : "—";

const cents = (value) => Math.round(Number(value) * 100);
const asDate = (value) => String(value || "").slice(0, 10);
const asText = (value) => String(value ?? "");
const owns = (row, field) => Object.prototype.hasOwnProperty.call(row || {}, field);
const plotSort = (a, b) =>
  asText(a.plot_no).localeCompare(asText(b.plot_no), "en", { numeric: true });

function plotSize(value) {
  return value == null || value === ""
    ? "—"
    : asText(value).split(",").map((size) =>
        size.trim().replace(/\s*sq\.?\s*yds?\.?$/i, "") + " Sq.Yds"
      ).join(", ");
}

// Fetch complete results, not just the first Supabase page.
async function readRows(makeQuery) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await makeQuery()
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < pageSize) return rows;
  }
}

function getPaid(customer, payments) {
  // Same calculation as Customer Details. Legacy records without
  // payment rows retain their stored amount_paid.
  const amounts = payments.length
    ? payments.map((payment) => Number(payment.amount ?? 0))
    : [Number(customer.amount_paid ?? 0)];
  if (amounts.some((amount) => !Number.isFinite(amount))) {
    throw new Error("Payment history contains an invalid amount.");
  }
  return amounts.reduce((sum, amount) => sum + cents(amount), 0) / 100;
}

function makeForm(customer, plots) {
  return {
    name: asText(customer.name),
    mobile: asText(customer.mobile),
    email: asText(customer.email),
    alternate_mobile: asText(customer.alternate_mobile),
    address: asText(customer.address),
    status: customer.status || "Booked",
    booking_date: asDate(customer.booking_date),
    registration_status: customer.registration_status || "Pending",
    registration_date: asDate(customer.registration_date),
    registration_number: asText(customer.registration_number),
    agreed_rate: asText(customer.agreed_rate ?? plots[0]?.rate ?? ""),
    total_amount: asText(customer.total_amount),
    registration_amount: asText(customer.registration_amount),
    discount: asText(customer.discount ?? 0),
    additional_charges: asText(customer.additional_charges ?? 0),
    notes: asText(customer.notes),
  };
}

function Field({ label, required = false, className = "", children }) {
  return (
    <label className={`rec-field ${className}`}>
      <span className="rec-label">
        {label}{required && <span className="rec-required"> *</span>}
      </span>
      {children}
    </label>
  );
}

function Panel({ title, children }) {
  return (
    <section className="rec-panel">
      <h3>{title}</h3>
      <div className="rec-panel-body">{children}</div>
    </section>
  );
}

function EditCustomer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const showSuccess = useSuccessPopup();

  const [customer, setCustomer] = useState(null);
  const [form, setForm] = useState(null);
  const [linkedPlots, setLinkedPlots] = useState([]);
  const [ventures, setVentures] = useState([]);
  const [paid, setPaid] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [assignMore, setAssignMore] = useState(false);
  const [availablePlots, setAvailablePlots] = useState([]);
  const [plotLoading, setPlotLoading] = useState(false);
  const [plotError, setPlotError] = useState("");
  const [plotSearch, setPlotSearch] = useState("");
  const [extraIds, setExtraIds] = useState([]);
  const [extraTotal, setExtraTotal] = useState("");
  const [plotVersion, setPlotVersion] = useState(0);

  const dialogRef = useRef(null);
  const busyRef = useRef(false);

  // The existing directory is rendered underneath the modal so the
  // current /edit-customer/:id route needs no changes in App.jsx.
  useEffect(() => {
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!busyRef.current) navigate("/customers", { replace: true });
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
      )).filter((element) => element.getClientRects().length > 0 && !element.matches(":disabled"));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!dialogRef.current.contains(document.activeElement) ||
          (event.shiftKey && document.activeElement === first) ||
          (!event.shiftKey && document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }

    window.addEventListener("keydown", handleKey);
    dialogRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = oldOverflow;
    };
  }, [navigate]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    setError("");
    setCustomer(null);
    setForm(null);
    setAssignMore(false);
    setExtraIds([]);
    setExtraTotal("");

    async function loadCustomer() {
      try {
        const { data, error } = await supabase
          .from("customers").select("*").eq("id", id).single();
        if (error) throw error;
        if (!data) throw new Error("Customer not found.");

        const [plots, payments] = await Promise.all([
          readRows(() => supabase.from("plots").select("*").eq("customer_id", data.id)),
          readRows(() => supabase.from("payments").select("id,amount").eq("customer_id", data.id)),
        ]);
        const ventureIds = [...new Set([
          data.venture_id, ...plots.map((plot) => plot.venture_id),
        ].filter((value) => value != null && value !== ""))];

        let ventureRows = [];
        if (ventureIds.length) {
          const result = await supabase.from("ventures").select("*").in("id", ventureIds);
          if (result.error) throw result.error;
          ventureRows = result.data || [];
        }

        const amountPaid = getPaid(data, payments);
        if (!active) return;

        const sorted = plots.slice().sort(plotSort);
        setCustomer(data);
        setLinkedPlots(sorted);
        setVentures(ventureRows);
        setPaid(amountPaid);
        setForm(makeForm(data, sorted));
      } catch (err) {
        if (active) setLoadError(err.message || "Unable to load customer.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCustomer();
    return () => { active = false; };
  }, [id, loadVersion]);

  const linkedVentureIds = [...new Set(linkedPlots.map((plot) => asText(plot.venture_id)))];
  const ventureId = asText(customer?.venture_id || linkedPlots[0]?.venture_id);
  const sameVenture = linkedVentureIds.length <= 1;
  const mayAssign = Boolean(
    customer && linkedPlots.length && ventureId &&
    linkedVentureIds.length === 1 && linkedVentureIds[0] === ventureId &&
    customer.status === "Booked" &&
    customer.registration_status !== "Completed" &&
    form?.status === "Booked" &&
    form?.registration_status !== "Completed"
  );

  useEffect(() => {
    if (!assignMore || !mayAssign) return;
    let active = true;
    setPlotLoading(true);
    setPlotError("");
    setAvailablePlots([]);
    readRows(() =>
      supabase.from("plots").select("*")
        .eq("venture_id", ventureId)
        .eq("status", "Available")
        .is("customer_id", null)
    ).then((rows) => {
      if (!active) return;
      setAvailablePlots(rows.slice().sort(plotSort));
      setExtraIds((old) => old.filter((plotId) =>
        rows.some((plot) => asText(plot.id) === plotId)
      ));
    }).catch((err) => {
      if (active) setPlotError(err.message || "Unable to load available plots.");
    }).finally(() => {
      if (active) setPlotLoading(false);
    });
    return () => { active = false; };
  }, [assignMore, mayAssign, ventureId, plotVersion]);

  function ventureLabel(idValue) {
    const venture = ventures.find((row) => asText(row.id) === asText(idValue));
    if (!venture) return idValue ? "Venture " + idValue : "—";
    return [venture.village || venture.venture_name, venture.phase_name]
      .filter(Boolean).join(" — ") || asText(idValue);
  }

  const currentTotal = Number(form?.total_amount || 0);
  const assignmentValue = assignMore ? Number(extraTotal || 0) : 0;
  const newTotal = (cents(currentTotal) + cents(assignmentValue)) / 100;
  const balance = (cents(newTotal) - cents(paid)) / 100;
  const has = (field) => owns(customer, field);

  function change(event) {
    const { name, value } = event.target;
    if ((name === "status" && value !== "Booked") ||
        (name === "registration_status" && value === "Completed")) {
      setAssignMore(false);
      setExtraIds([]);
      setExtraTotal("");
    }
    setForm((old) => ({ ...old, [name]: value }));
    setError("");
  }

  function toggleAssignment() {
    if (!mayAssign) return;
    setAssignMore((previous) => !previous);
    setExtraIds([]);
    setExtraTotal("");
    setPlotSearch("");
    setPlotError("");
    setError("");
  }

  function togglePlot(plotId, checked) {
    setExtraIds((previous) => checked
      ? [...new Set([...previous, plotId])]
      : previous.filter((value) => value !== plotId)
    );
    setError("");
  }

  function close() {
    if (!busyRef.current) navigate("/customers", { replace: true });
  }

  async function updateCustomer(event) {
    event.preventDefault();
    if (busyRef.current || !form || !customer || loading || loadError) return;
    setError("");

    if (!form.name.trim() || !/^\d{10}$/.test(form.mobile.trim())) {
      setError("Enter the customer name and a valid 10-digit mobile number.");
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
    if (!form.booking_date || !["Booked", "Sold"].includes(form.status)) {
      setError("Complete the booking details with a valid booking status.");
      return;
    }
    if (form.total_amount === "" || !Number.isFinite(currentTotal) ||
        currentTotal < 0 || cents(currentTotal) < cents(paid)) {
      setError("Agreed total cannot be less than the amount already paid.");
      return;
    }
    const numericFields = ["agreed_rate", "registration_amount", "discount", "additional_charges"];
    if (numericFields.some((field) =>
      form[field] !== "" && (!Number.isFinite(Number(form[field])) || Number(form[field]) < 0)
    )) {
      setError("Rate and charges must be valid non-negative amounts.");
      return;
    }
    if (assignMore && (!mayAssign || plotLoading || plotError ||
        !extraIds.length || !Number.isFinite(assignmentValue) || assignmentValue <= 0 ||
        extraIds.some((plotId) => !availablePlots.some((plot) => asText(plot.id) === plotId)))) {
      setError("Select available plots and enter their additional agreed total.");
      return;
    }

    busyRef.current = true;
    setSaving(true);

    try {
      // Check whether payment history or plot links changed while editing.
      const [latestPayments, latestPlots] = await Promise.all([
        readRows(() => supabase.from("payments").select("id,amount").eq("customer_id", customer.id)),
        readRows(() => supabase.from("plots").select("id,venture_id").eq("customer_id", customer.id)),
      ]);
      const { data: latestCustomer, error: latestError } = await supabase
        .from("customers").select("*").eq("id", customer.id).single();
      if (latestError) throw latestError;

      const latestPaid = getPaid(latestCustomer, latestPayments);
      const latestIds = latestPlots.map((plot) => asText(plot.id)).sort();
      const originalIds = linkedPlots.map((plot) => asText(plot.id)).sort();

      // Do not overwrite newer booking/profile changes.
      const savedFields = [
        "name", "mobile", "email", "alternate_mobile", "address", "status",
        "booking_date", "total_amount", "agreed_rate", "registration_status",
        "registration_date", "registration_number", "registration_amount",
        "discount", "additional_charges", "notes", "venture_id",
      ];
      if (savedFields.some((key) => asText(latestCustomer[key]) !== asText(customer[key])) ||
          cents(latestPaid) !== cents(paid) ||
          JSON.stringify(latestIds) !== JSON.stringify(originalIds)) {
        throw new Error("This customer, payment history or plot assignment changed. Reload the customer before saving.");
      }

      if (assignMore) {
        const { data: stillAvailable, error: availableError } = await supabase
          .from("plots").select("id")
          .in("id", extraIds)
          .eq("venture_id", ventureId)
          .eq("status", "Available")
          .is("customer_id", null);
        if (availableError) throw availableError;
        if ((stillAvailable || []).length !== extraIds.length) {
          throw new Error("One or more selected plots are no longer available.");
        }
      }

      // Reuse the same RPC and field names already used in CustomerDetails.
      // Existing plot IDs are never replaced with typed plot numbers.
      // Existing payments are left unchanged.
      const payload = {
        ...form,
        name: form.name.trim(),
        mobile: form.mobile.trim(),
        alternate_mobile: form.alternate_mobile.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        total_amount: currentTotal,
        venture_id: customer.venture_id || linkedPlots[0]?.venture_id || "",
        plot_ids: linkedPlots.map((plot) => asText(plot.id)),
        payment_id: "",
        payment_amount: "",
        assign_more: assignMore,
        extra_ids: assignMore ? extraIds : [],
        extra_total: assignMore ? assignmentValue : "",
      };

      const { data, error: updateError } = await supabase.rpc(
        "customer360_update_all",
        { p_id: customer.id, p_data: payload }
      );
      if (updateError) throw updateError;
      if (data === false) throw new Error("Customer update was not completed.");
    } catch (err) {
      console.error("Edit Customer:", err);
      setError(err.message || "Unable to update customer.");
      busyRef.current = false;
      setSaving(false);
      return;
    }

    busyRef.current = false;
    setSaving(false);
    showSuccess("Customer Updated Successfully!", "update");
    navigate("/customers", { replace: true });
  }

  const bookingOptions = ["Booked", "Sold"];
  if (form?.status && !bookingOptions.includes(form.status)) bookingOptions.unshift(form.status);

  return (
    <>
      {/* Existing page stays visible, but cannot receive input under the dialog. */}
      <div className="rec-directory-background" aria-hidden="true" inert>
        <Customers />
      </div>
      {createPortal(
        <div className="rec-overlay">
          <section className="rec-dialog" ref={dialogRef} tabIndex={-1}
            role="dialog" aria-modal="true" aria-labelledby="rec-title">
            <header className="rec-header">
              <h2 id="rec-title"><Pencil size={28} /> Edit Customer</h2>
              <button type="button" className="rec-close" aria-label="Close edit customer"
                onClick={close} disabled={saving}><X size={24} /></button>
            </header>

            {loading ? (
              <div className="rec-state" role="status">
                <LoaderCircle className="rec-spin" size={23} /> Loading customer details…
              </div>
            ) : loadError || !form ? (
              <div className="rec-state" role="alert">
                <p>{loadError || "Customer not found."}</p>
                <div className="rec-state-actions">
                  <button type="button" className="rec-cancel" onClick={close}>Cancel</button>
                  <button type="button" className="rec-outline"
                    onClick={() => setLoadVersion((value) => value + 1)}>Retry</button>
                </div>
              </div>
            ) : (
              <form className="rec-form" onSubmit={updateCustomer}>
                <div className="rec-scroll">
                  <fieldset className="rec-fieldset" disabled={saving}>
                    <div className={`rec-main-grid${assignMore ? " rec-assigning" : ""}`}>
                      <div className="rec-column">
                        <Panel title="Personal Details">
                          <div className="rec-fields">
                            <Field label="Customer Name" required>
                              <input name="name" value={form.name} onChange={change}
                                placeholder="Enter customer name" autoComplete="name" required />
                            </Field>
                            <Field label="Mobile Number" required>
                              <input name="mobile" type="tel" value={form.mobile} onChange={change}
                                placeholder="Enter mobile number" inputMode="numeric" required
                                pattern="[0-9]{10}" maxLength={10} />
                            </Field>
                            <Field label="Email">
                              <input name="email" type="email" value={form.email} onChange={change}
                                placeholder="Enter email address" disabled={!has("email")} />
                            </Field>
                            <Field label="Alternate Mobile">
                              <input name="alternate_mobile" type="tel" value={form.alternate_mobile}
                                onChange={change} placeholder="Enter alternate mobile" inputMode="numeric"
                                pattern="[0-9]{10}" maxLength={10} disabled={!has("alternate_mobile")} />
                            </Field>
                            <Field label="Address" className="rec-full">
                              <textarea name="address" rows={2} value={form.address} onChange={change}
                                placeholder="Enter complete address" disabled={!has("address")} />
                            </Field>
                          </div>
                        </Panel>

                        <Panel title="Booking Details">
                          <div className="rec-fields">
                            <Field label="Booking Date" required>
                              <input name="booking_date" type="date" value={form.booking_date}
                                onChange={change} required />
                            </Field>
                            <Field label="Booking Status" required>
                              <select name="status" value={form.status} onChange={change}
                                className={form.status === "Sold" ? "rec-sold" : "rec-pending"}>
                                {bookingOptions.map((status) => <option key={status}>{status}</option>)}
                              </select>
                            </Field>
                          </div>
                        </Panel>
                      </div>

                      <div className="rec-column">
                        <Panel title="Property Details">
                          <Field label="Venture / Phase">
                            <input readOnly value={sameVenture ? ventureLabel(ventureId) : "Multiple ventures"} />
                          </Field>
                          <div className="rec-plot-heading">Current Plots ({linkedPlots.length})</div>
                          {linkedPlots.length > 0 ? (
                            <div className="rec-table-scroll" role="region" aria-label="Current plots" tabIndex={0}>
                              <table className="rec-plot-table">
                                <thead><tr>
                                  {!sameVenture && <th>Venture / Phase</th>}
                                  <th>Plot No.</th><th>Plot Size</th><th>Facing</th>
                                  {linkedPlots.some((plot) => plot.road_width) && <th>Road Width</th>}
                                </tr></thead>
                                <tbody>{linkedPlots.map((plot) => (
                                  <tr key={plot.id}>
                                    {!sameVenture && <td>{ventureLabel(plot.venture_id)}</td>}
                                    <td>{plot.plot_no ?? "—"}</td>
                                    <td>{plotSize(plot.plot_size ?? plot.size)}</td>
                                    <td>{plot.facing || "—"}</td>
                                    {linkedPlots.some((row) => row.road_width) && <td>{plot.road_width || "—"}</td>}
                                  </tr>
                                ))}</tbody>
                              </table>
                            </div>
                          ) : (
                            <div className="rec-legacy">
                              <strong>Plot(s): {customer.plot_no || "—"}</strong>
                              <span>{plotSize(customer.plot_size)} · {customer.facing || "—"}</span>
                              <small>No verified linked plots. Additional plot assignment is disabled.</small>
                            </div>
                          )}
                          <div className="rec-property-actions">
                            <Field label="Agreed Rate / Sq.Yd">
                              <input name="agreed_rate" type="number" min="0" step="0.01"
                                value={form.agreed_rate} onChange={change} disabled={!has("agreed_rate")}
                                placeholder="Enter agreed rate" />
                            </Field>
                            <button type="button" className="rec-outline" onClick={toggleAssignment}
                              disabled={!mayAssign}
                              title="Additional plots require a booked customer with pending registration and linked plots in the same venture.">
                              {assignMore ? <X size={17} /> : <Plus size={19} />}
                              {assignMore ? "Cancel Assignment" : "Assign More Plots"}
                            </button>
                          </div>

                          {assignMore && (
                            <div className="rec-assign">
                              <Field label="Search available plots">
                                <input value={plotSearch}
                                  onChange={(event) => setPlotSearch(event.target.value)}
                                  placeholder="Search plot number" />
                              </Field>
                              {plotLoading ? <p className="rec-help">Loading available plots…</p>
                                : plotError ? (
                                  <div className="rec-load-plot-error">
                                    <span>{plotError}</span>
                                    <button type="button" className="rec-outline"
                                      onClick={() => setPlotVersion((value) => value + 1)}>Retry</button>
                                  </div>
                                ) : (
                                  <div className="rec-choices">
                                    {availablePlots.filter((plot) =>
                                      asText(plot.plot_no).toLowerCase().includes(plotSearch.trim().toLowerCase())
                                    ).map((plot) => (
                                      <label key={plot.id} className="rec-choice">
                                        <input type="checkbox" checked={extraIds.includes(asText(plot.id))}
                                          onChange={(event) => togglePlot(asText(plot.id), event.target.checked)} />
                                        <span>Plot {plot.plot_no} · {plotSize(plot.plot_size ?? plot.size)}</span>
                                        <span className="rec-available">Available</span>
                                      </label>
                                    ))}
                                    {!availablePlots.length && <p className="rec-help">No available plots.</p>}
                                  </div>
                                )}
                              <p className="rec-help">{extraIds.length} additional plots selected</p>
                              <Field label="Additional agreed total (₹)" required>
                                <input type="number" min="0.01" step="0.01" required value={extraTotal}
                                  onChange={(event) => { setExtraTotal(event.target.value); setError(""); }}
                                  placeholder="Enter total for additional plots" />
                              </Field>
                              <p className="rec-help">New agreed total: <strong>{currency(newTotal)}</strong></p>
                            </div>
                          )}
                        </Panel>

                        <Panel title="Registration Details">
                          <div className="rec-fields">
                            <Field label="Registration Status" required>
                              <select name="registration_status" value={form.registration_status}
                                onChange={change} disabled={!has("registration_status")}
                                className={form.registration_status === "Completed" ? "rec-completed" : "rec-pending"}>
                                {!["Pending", "Completed"].includes(form.registration_status) &&
                                  <option>{form.registration_status}</option>}
                                <option>Pending</option>
                                <option>Completed</option>
                              </select>
                            </Field>
                            <Field label="Registration Date">
                              <input name="registration_date" type="date" value={form.registration_date}
                                onChange={change} disabled={!has("registration_date")} />
                            </Field>
                          </div>
                        </Panel>
                      </div>
                    </div>

                    <Panel title="Financial Details">
                      <div className="rec-finance">
                        <Field label="Agreed Total (₹)" required>
                          <input name="total_amount" type="number" min={Math.max(0, paid)} step="0.01"
                            required value={form.total_amount} onChange={change} />
                        </Field>
                        <Field label="Registration Charges (₹)">
                          <input name="registration_amount" type="number" min="0" step="0.01"
                            value={form.registration_amount} onChange={change} disabled={!has("registration_amount")} />
                        </Field>
                        <Field label="Discount (₹)">
                          <input name="discount" type="number" min="0" step="0.01"
                            value={form.discount} onChange={change} disabled={!has("discount")} />
                        </Field>
                        <Field label="Additional Charges (₹)">
                          <input name="additional_charges" type="number" min="0" step="0.01"
                            value={form.additional_charges} onChange={change} disabled={!has("additional_charges")} />
                        </Field>
                        <Field label="Amount Paid (₹)" className="rec-paid">
                          <input readOnly value={currency(paid)} />
                        </Field>
                        <Field label="Pending Balance (₹)" className="rec-balance">
                          <input readOnly value={currency(balance)} />
                        </Field>
                      </div>
                      <p className="rec-help rec-finance-hint">
                        Agreed total includes registration charges, discounts and other charges. Existing payments are read-only.
                      </p>
                    </Panel>

                    <Panel title="Customer Notes">
                      <textarea className="rec-notes" name="notes" value={form.notes} onChange={change}
                        placeholder="Enter notes (optional)" aria-label="Customer notes"
                        maxLength={4000} rows={2} disabled={!has("notes")} />
                    </Panel>
                  </fieldset>
                </div>

                <footer className="rec-footer">
                  {error && <div className="rec-error" role="alert">
                    <span>{error}</span>
                    {error.includes("Reload the customer") && (
                      <button type="button" className="rec-outline"
                        onClick={() => setLoadVersion((value) => value + 1)}>Reload</button>
                    )}
                  </div>}
                  <div className="rec-buttons">
                    <button type="button" className="rec-cancel" disabled={saving} onClick={close}>Cancel</button>
                    <button type="submit" className="rec-save"
                      disabled={saving || (assignMore && (plotLoading || !!plotError))}>
                      {saving ? <LoaderCircle className="rec-spin" size={18} /> : <Check size={20} />}
                      {saving ? "Updating…" : "Update Customer"}
                    </button>
                  </div>
                </footer>
              </form>
            )}
          </section>
        </div>,
        document.body
      )}
    </>
  );
}

export default EditCustomer;

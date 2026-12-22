import React, { useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Download, Printer, Share2,
  UserRound, MapPin, CreditCard, CalendarDays, Coins, FileText,
} from "lucide-react";
import logo from "../assets/logo.png";
import { downloadReceipt, shareReceipt } from "../utils/downloadReceipt";
import "./Receipt.css";

const DASH = "—";

function firstValue(...values) {
  return values.find(value =>
    value !== undefined && value !== null && String(value).trim() !== ""
  );
}

function display(value) {
  return firstValue(value) ?? DASH;
}

// Store values as integer paise while calculating to avoid rounding drift.
function moneyUnits(value) {
  if (value == null || String(value).trim() === "") return null;
  const amount = Number(value);
  const paise = Math.round(amount * 100);
  return Number.isFinite(amount) && amount >= 0 &&
    Number.isSafeInteger(paise) ? paise : null;
}

function formatMoney(paise) {
  return paise == null ? DASH : (paise / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value) {
  if (!value) return DASH;
  // SQL date values represent calendar days, not UTC instants.
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const [year, month, day] = String(value).split("-");
    return `${day}/${month}/${year}`;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) :
    date.toLocaleDateString("en-GB", {
      day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata",
    });
}

const ones = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven",
  "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen",
  "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty",
  "Sixty", "Seventy", "Eighty", "Ninety"];

function integerWords(value) {
  if (value < 20) return ones[value];
  if (value < 100) return tens[Math.floor(value / 10)] +
    (value % 10 ? " " + ones[value % 10] : "");
  const groups = [[10000000, "Crore"], [100000, "Lakh"],
    [1000, "Thousand"], [100, "Hundred"]];
  for (const [size, label] of groups) {
    if (value >= size) {
      return integerWords(Math.floor(value / size)) + " " + label +
        (value % size ? " " + integerWords(value % size) : "");
    }
  }
  return "";
}

function amountInWords(paise) {
  const rupees = Math.floor(paise / 100);
  const fraction = paise % 100;
  return "Rupees " + integerWords(rupees) +
    (fraction ? " and " + integerWords(fraction) + " Paise" : "") + " Only";
}

function paymentDate(payment) {
  return firstValue(payment?.payment_date, payment?.date,
    payment?.created_at);
}

function sortableDate(value) {
  const stamp = new Date(value || 0).getTime();
  return Number.isFinite(stamp) ? stamp : 0;
}

function comparePayments(a, b) {
  return sortableDate(paymentDate(a)) - sortableDate(paymentDate(b)) ||
    sortableDate(a?.created_at) - sortableDate(b?.created_at) ||
    String(a?.id ?? "").localeCompare(String(b?.id ?? ""), "en", { numeric: true });
}

function buildPaymentHistory(input, selected) {
  const payments = Array.isArray(input) ? input.filter(Boolean) : [];
  // Preserve the exact selected payment, even when it is absent from the array.
  const hasSelectedId = selected?.id != null;
  const matching = selected ? payments.findIndex(row =>
    row === selected || (hasSelectedId && row.id != null &&
      String(row.id) === String(selected.id))
  ) : -1;
  let selectedRow = selected || null;
  if (selected) {
    if (matching >= 0) {
      selectedRow = { ...payments[matching], ...selected };
      payments[matching] = selectedRow;
    } else {
      payments.push(selected);
    }
  }
  payments.sort(comparePayments);
  const current = selectedRow || payments[payments.length - 1] || null;
  const index = current ? payments.indexOf(current) : -1;
  return { current, throughCurrent: index >= 0 ? payments.slice(0, index + 1) : [] };
}

function sizeLabel(value) {
  if (value == null || String(value).trim() === "") return DASH;
  return /sq\.?\s*yd/i.test(String(value)) ? String(value) : `${value} Sq. Yds`;
}

// Normalize multiple plot sizes only when each size maps to a plot.
function plotSizeDetails(rawSize, rawPlotNo) {
  const sizes = Array.isArray(rawSize) ? rawSize : String(rawSize ?? "").split(",");
  const plotNos = Array.isArray(rawPlotNo) ? rawPlotNo : String(rawPlotNo ?? "").split(",");
  const values = sizes.map(size => {
    const match = String(size).trim().match(/^(\d+(?:\.\d+)?)\s*(?:sq\.?\s*(?:yds?\.?|yards?)|square\s+yards?)?$/i);
    return match ? Number(match[1]) : NaN;
  });
  if (values.length > 1 && values.length === plotNos.length &&
      plotNos.every(no => String(no).trim()) &&
      values.every(value => Number.isFinite(value) && value > 0)) {
    const format = value => value.toLocaleString("en-IN", { maximumFractionDigits: 6 });
    const total = values.reduce((sum, value) => sum + value, 0);
    if (Number.isFinite(total)) {
      return {
        label: values.map(format).join(", ") + " sq. yd.",
        total: format(total) + " sq. yd.",
      };
    }
  }
  return { label: sizeLabel(rawSize), total: null };
}

function Detail({ label, value }) {
  return <div className="receipt-detail"><dt>{label}</dt><dd>{display(value)}</dd></div>;
}

function AmountRow({ label, amount, className = "" }) {
  return <div className={`receipt-amount-row ${className}`}>
    <dt>{label}</dt><dd>{formatMoney(amount)}</dd>
  </div>;
}

export default function Receipt() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const receiptRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");

  const customer = state?.customer || null;
  const plot = state?.plot || {};
  const { current, throughCurrent } = useMemo(() =>
    buildPaymentHistory(state?.payments, state?.selectedPayment),
    [state?.payments, state?.selectedPayment]
  );

  const currentAmount = moneyUnits(current?.amount);
  const recordedAmounts = throughCurrent.map(row => moneyUnits(row.amount));
  const amountsValid = recordedAmounts.every(value => value !== null);
  const previousPaid = amountsValid ?
    recordedAmounts.slice(0, -1).reduce((sum, value) => sum + value, 0) : null;
  const totalPaid = previousPaid !== null && currentAmount !== null ?
    previousPaid + currentAmount : null;
  // Retain the application's existing total amount lookup order.
  const totalAmount = moneyUnits(firstValue(
    customer?.total_amount, customer?.totalAmount, plot.total_amount, plot.price
  ));
  const balance = totalAmount != null && totalPaid != null ?
    Math.max(0, totalAmount - totalPaid) : null;
  const excessPaid = totalAmount != null && totalPaid != null ?
    Math.max(0, totalPaid - totalAmount) : 0;

  if (!customer || !current || currentAmount == null || currentAmount <= 0 ||
      totalPaid == null || !Number.isSafeInteger(totalPaid)) {
    return (
      <main className="receipt-empty">
        <div className="receipt-empty-card">
          <h2>Receipt unavailable</h2>
          <p>Valid customer and payment information is required to generate a receipt.</p>
          <button type="button" onClick={() => navigate(-1)}><ArrowLeft size={16}/> Go Back</button>
        </div>
      </main>
    );
  }

  const receiptNo = firstValue(current.receipt_no, current.receipt_number,
    customer.receipt_no, customer.receipt_number,
    current.id != null ? `RD-${String(current.id).padStart(6, "0")}` :
      `RD-${String(customer.id || "").padStart(6, "0")}`);
  const customerId = firstValue(customer.customer_code, customer.customer_id,
    customer.id != null ? `CUS-${String(customer.id).padStart(3, "0")}` : null);
  const customerName = firstValue(customer.name, customer.customer_name);
  const mobile = firstValue(customer.mobile, customer.phone, customer.phone_number);
  const plotNo = firstValue(customer.plot_no, customer.plot_number, plot.plot_no, plot.plot_number);
  const phase = firstValue(customer.phase_name, customer.phase, plot.phase_name, plot.phase);
  const { label: plotSize, total: totalSize } = plotSizeDetails(
    firstValue(customer.plot_size, customer.size, plot.plot_size, plot.size), plotNo
  );
  const date = formatDate(firstValue(paymentDate(current), customer.payment_date, customer.booking_date));
  const paymentMode = firstValue(current.payment_mode, current.mode, customer.payment_mode);
  const transactionId = firstValue(current.transaction_id, current.transactionId, current.txn_id, current.reference_no);
  const filename = `Payment_Receipt_${String(receiptNo).replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`;

  async function handleAction(action) {
    if (busy) return;
    setActionError("");
    setBusy(action);
    try {
      if (action === "download") {
        await downloadReceipt(receiptRef, filename);
      } else if (action === "share") {
        if (!mobile) throw new Error("Customer mobile number is not available.");
        await shareReceipt(receiptRef, mobile, customerName || "Customer", filename);
      } else if (action === "print") {
        window.print();
      }
    } catch (error) {
      console.error("Receipt action failed:", error);
      setActionError(action === "share" && !mobile ?
        "Customer mobile number is not available." :
        "Unable to complete this action. Please try again.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="receipt-page rd-crimson-receipt">
      <div className="receipt-actions">
        <button className="receipt-back-btn" type="button" onClick={() => navigate(-1)}>
          <ArrowLeft size={17} /> Back
        </button>
        <div className="receipt-action-group">
          <button className="receipt-print-btn" type="button" disabled={!!busy}
            onClick={() => handleAction("print")}>
            <Printer size={17} /> Print
          </button>
          <button className="download-btn" type="button" disabled={!!busy}
            onClick={() => handleAction("download")}>
            <Download size={17} /> {busy === "download" ? "Preparing..." : "Download PDF"}
          </button>
          <button className="whatsapp-btn" type="button" disabled={!!busy}
            onClick={() => handleAction("share")}>
            <Share2 size={17} /> {busy === "share" ? "Preparing..." : "WhatsApp"}
          </button>
        </div>
      </div>

      {actionError && <p className="receipt-action-error" role="alert">{actionError}</p>}

      <div className="receipt-paper-scroll">
        <article ref={receiptRef} className="receipt-paper" aria-label="Payment receipt">

          {/* DESIGN 05 — DIAGONAL CRIMSON HEADER */}
          <header className="receipt-header">
            <div className="receipt-brand">
              <div className="receipt-logo-box">
                <img className="receipt-logo" src={logo}
                  alt="R Dream Infra Developers" />
              </div>
              <div className="receipt-brand-name" aria-hidden="true">
                <strong>R DREAM</strong>
                <span>INFRA DEVELOPERS</span>
              </div>
            </div>
            <div className="receipt-header-meta">
              <h1>Payment Receipt</h1>
              <dl>
                <Detail label="Receipt No." value={receiptNo} />
                <Detail label="Date" value={date} />
              </dl>
            </div>
          </header>

          <div className="receipt-body">
            <div className="receipt-heading">
              <p>This is to acknowledge the receipt of payment as per the details given below.</p>
            </div>

            {/* CUSTOMER AND PLOT DETAILS */}
            <div className="receipt-party-grid">
              <section className="receipt-party">
                <h2 className="receipt-section-strip"><UserRound size={17} /> Customer Details</h2>
                <dl>
                  <Detail label="Customer Name" value={customerName} />
                  <Detail label="Customer ID" value={customerId} />
                  <Detail label="Phone" value={mobile} />
                </dl>
              </section>

              <section className="receipt-party receipt-property">
                <h2 className="receipt-section-strip"><MapPin size={17} /> Plot Details</h2>
                <dl>
                  <Detail label="Plot No." value={String(plotNo ?? "").replace(/,\s*/g, ", ")} />
                  <Detail label="Plot Size" value={plotSize} />
                  {totalSize && <Detail label="Total Size" value={totalSize} />}
                  <Detail label="Phase" value={phase} />
                </dl>
              </section>
            </div>

            {/* TRANSACTION DETAILS */}
            <section className="receipt-transaction">
              <h2 className="receipt-section-strip"><CreditCard size={17} /> Transaction Details</h2>
              <dl>
                <Detail label="Payment Mode" value={paymentMode} />
                <Detail label="Reference No." value={transactionId} />
                <Detail label="Transaction Date" value={date} />
              </dl>
            </section>

            {/* AMOUNT RECEIVED */}
            <section className="receipt-received" aria-label="Current payment">
              <span className="receipt-received-label">Amount Received</span>
              <strong className="receipt-received-number">{formatMoney(currentAmount)}</strong>
              <span className="receipt-received-words">({amountInWords(currentAmount)})</span>
            </section>

            {/* FULL PAYMENT HISTORY (INCLUDED IN PDF AND PRINT) */}
            <section className="receipt-history">
              <h2 className="receipt-section-heading"><CalendarDays size={20} /> Payment History</h2>
              <div className="receipt-table-wrap">
                <table className="payment-table">
                  <colgroup>
                    <col className="receipt-col-number" />
                    <col className="receipt-col-particulars" />
                    <col className="receipt-col-amount" />
                  </colgroup>
                  <thead>
                    <tr><th scope="col">S.No.</th><th scope="col">Particulars</th><th scope="col">Amount (₹)</th></tr>
                  </thead>
                  <tbody>
                    {throughCurrent.map((payment, index) => {
                      const isCurrent = index === throughCurrent.length - 1;
                      return (
                        <tr key={payment.id ?? index} className={isCurrent ? "current-payment-row" : ""}>
                          <td>{index + 1}</td>
                          <td>
                            {display(firstValue(
                              payment.particulars, payment.remarks, payment.description,
                              index === 0 ? "Booking Advance" : "Payment"
                            ))}
                            {isCurrent && throughCurrent.length > 1 && <span className="receipt-current-label">Current</span>}
                          </td>
                          <td>{formatMoney(moneyUnits(payment.amount))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* BALANCE STATEMENT AND DECLARATION SIDE BY SIDE */}
            <div className="receipt-bottom-grid">
              <section className="receipt-balance-section">
                <h2 className="receipt-section-heading"><Coins size={20} /> Balance Statement</h2>
                <dl className="receipt-summary-list">
                  <AmountRow label="Total Plot Amount" amount={totalAmount} />
                  <AmountRow label="Previous Paid" amount={previousPaid} />
                  <AmountRow label="Current Payment" amount={currentAmount} />
                  <AmountRow label="Total Paid" amount={totalPaid} className="receipt-total-paid" />
                  <AmountRow label="Balance Amount" amount={balance} className="receipt-balance" />
                  {excessPaid > 0 && <AmountRow label="Excess Paid" amount={excessPaid} />}
                </dl>
              </section>

              <section className="receipt-declaration-section">
                <h2 className="receipt-section-heading"><FileText size={20} /> Declaration</h2>
                <p className="receipt-declaration">
                  We hereby acknowledge the receipt of {formatMoney(currentAmount)} ({amountInWords(currentAmount)}){" "}
                  from {display(customerName)} towards the above-mentioned plot
                  {plotNo != null && plotNo !== DASH ? ` (Plot No. ${plotNo}` : ""}
                  {plotNo != null && plotNo !== DASH && phase != null ? `, ${phase}` : ""}
                  {plotNo != null && plotNo !== DASH && plotSize !== DASH ? `, Size ${plotSize}` : ""}
                  {plotNo != null && plotNo !== DASH ? ")" : ""}.
                </p>
                <div className="receipt-authorized">
                  <div className="receipt-signature-line" />
                  <strong>Authorized Signatory</strong>
                  <span>R Dream Infra Developers</span>
                </div>
              </section>
            </div>
          </div>

          <footer className="receipt-footer" aria-hidden="true" />
        </article>
      </div>
    </main>
  );
}

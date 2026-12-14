
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Wallet,
  X,
  UserRound,
  MapPin,
  IndianRupee,
  CalendarDays,
  CreditCard,
  Banknote,
  Smartphone,
  Landmark,
  FileText,
  Check,
  ShieldCheck,
  LoaderCircle
} from "lucide-react";

import { supabase } from "../services/supabase";
import { toast } from "react-toastify";
import { useSuccessPopup } from "../context/SuccessPopupContext";

import "./AddPaymentModal.css";

const paymentTypes = [
  "Booking Advance",
  "Full Payment",
  "Registration Charges"
];

const paymentModes = [
  { name: "Cash", icon: Banknote },
  { name: "UPI", icon: Smartphone },
  { name: "Bank Transfer", icon: Landmark },
  { name: "Cheque", icon: FileText }
];

const currency = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });

const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

function AddPaymentModal({ customer, onClose }) {
  const showSuccess = useSuccessPopup();
  const [saving, setSaving] = useState(false);

  const [payment, setPayment] = useState("");
  const [paymentType, setPaymentType] =
    useState("Booking Advance");

  const [paymentDate, setPaymentDate] =
    useState(today());

  const [paymentMode, setPaymentMode] =
    useState("Cash");

  const [remarks, setRemarks] = useState("");

  const total = Number(customer?.total_amount || 0);
  const paid = Number(customer?.amount_paid || 0);
  const balance = Number(customer?.balance || 0);

  const registrationPayment =
    paymentType === "Registration Charges";

  const enteredAmount = Number(payment) || 0;

  const remainingBalance = registrationPayment
    ? balance
    : Math.max(0, balance - enteredAmount);

  const paymentProgress = total > 0
    ? Math.min(100, Math.max(0, (paid / total) * 100))
    : 0;

  function changePaymentType(type) {
    setPaymentType(type);

    if (type === "Full Payment") {
      setPayment(String(balance));
    } else {
      setPayment("");
    }
  }

  async function savePayment(e) {
    e.preventDefault();

    if (!customer || saving) return;

    const amount = Number(payment);

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.warning("Enter a valid payment amount");
      return;
    }

    if (!registrationPayment && amount > balance) {
      toast.warning(
        "Payment cannot exceed the remaining balance"
      );
      return;
    }

    if (
      paymentType === "Full Payment" &&
      amount !== balance
    ) {
      toast.warning(
        "Full payment must equal the remaining balance"
      );
      return;
    }

    if (!paymentDate || paymentDate > today()) {
      toast.warning("Select a valid payment date");
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.rpc(
        "add_customer_payment",
        {
          p_customer_id: customer.id,
          p_amount: amount,
          p_payment_type: paymentType,
          p_payment_mode: paymentMode,
          p_payment_date: paymentDate,
          p_remarks: remarks.trim()
        }
      );

      if (error) throw error;

      showSuccess("Payment Added Successfully!");

      onClose();

    } catch (error) {
      console.error(error);

      toast.error(
        error.message || "Unable to save payment"
      );

    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, []);
  useEffect(() => {
    const close = e => { if (e.key === "Escape" && !saving) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [saving, onClose]);
  if (!customer) return null;
  const valid = enteredAmount > 0 && (registrationPayment || enteredAmount <= balance);
  return createPortal(
    <div className="rdap-overlay" onClick={e => { if(e.target === e.currentTarget && !saving) onClose(); }}>
      <form className="rdap-dialog" role="dialog" aria-modal="true" aria-labelledby="rdap-title" onSubmit={savePayment}>
        <header className="rdap-header"><span className="rdap-icon"><Wallet size={28}/></span><div><small>FINANCIAL MANAGEMENT</small><h2 id="rdap-title">Add New Payment</h2><p>Record a payment against this customer’s plot.</p></div><button type="button" className="rdap-close" aria-label="Close" disabled={saving} onClick={onClose}><X size={22}/></button></header>
        <div className="rdap-body">
          <div className="rdap-customer"><span className="rdap-avatar">{customer.name?.trim().charAt(0).toUpperCase() || "C"}</span><div><strong>{customer.name}</strong><p>Customer #{customer.id} {customer.mobile && ` | ${customer.mobile}`}</p></div><div className="rdap-property"><MapPin size={22}/><div><strong>{customer.venture_name || "Property Details"}</strong><p>Phase: {customer.phase_name || customer.phase || "—"} | Plot: {customer.plot_no || "—"}</p></div></div><span className="rdap-status"><ShieldCheck size={16}/>{customer.status || "Customer"}</span></div>
          <small className="rdap-eyebrow">BOOKING SUMMARY</small>
          <div className="rdap-metrics">{[["Total Amount",total,Wallet,"total"],["Amount Paid",paid,Check,"paid"],["Balance Due",balance,IndianRupee,"due"]].map(([label,value,Icon,tone])=><div className={`rdap-metric ${tone}`} key={label}><Icon size={25}/><div><span>{label}</span><strong>{currency(value)}</strong></div></div>)}</div>
          <div className="rdap-progress"><span>Payment Progress</span><div><i style={{width:`${paymentProgress}%`}}/></div><strong>{paymentProgress.toFixed(1)}% Paid</strong></div>
          <h3><CreditCard size={22}/> Payment Details</h3>
          <fieldset disabled={saving} className="rdap-fields">
            <label>Payment Type *<select value={paymentType} onChange={e=>changePaymentType(e.target.value)}>{paymentTypes.map(t=><option key={t}>{t}</option>)}</select></label>
            <label>Payment Amount *<input autoFocus type="number" min="0.01" step="0.01" max={registrationPayment?undefined:balance} required placeholder="Enter amount" value={payment} readOnly={paymentType === "Full Payment"} onChange={e=>setPayment(e.target.value)}/></label>
            <label>Payment Date *<input type="date" required max={today()} value={paymentDate} onChange={e=>setPaymentDate(e.target.value)}/></label>
            <div><span>Payment Mode *</span><div className="rdap-modes">{paymentModes.map(({name,icon:Icon})=><button type="button" key={name} aria-pressed={paymentMode===name} className={paymentMode===name?"selected":""} onClick={()=>setPaymentMode(name)}><Icon size={17}/>{name}</button>)}</div></div>
            <label className="rdap-wide">Remarks (Optional)<textarea rows={2} value={remarks} onChange={e=>setRemarks(e.target.value)} placeholder="Enter remarks"/></label>
          </fieldset>
          <div className="rdap-preview"><strong>{registrationPayment?"Registration Payment":"After This Payment"}</strong><span>Total Paid: <b>{currency(paid + (!registrationPayment && valid ? enteredAmount : 0))}</b></span><span>Remaining Balance: <b>{currency(valid?remainingBalance:balance)}</b></span></div>
          {registrationPayment && <p className="rdap-note">Registration charges do not reduce the property balance.</p>}
        </div>
        <footer className="rdap-footer"><button type="button" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" disabled={saving || !valid}><Check size={19}/>{saving?"Saving...":"Save Payment"}</button></footer>
      </form>
    </div>, document.body
  );
}
export default AddPaymentModal;

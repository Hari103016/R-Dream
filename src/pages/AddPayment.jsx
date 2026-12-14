
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Wallet,
  ArrowLeft,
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

import "./AddPayment.css";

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

function AddPayment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const showSuccess = useSuccessPopup();

  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [payment, setPayment] = useState("");
  const [paymentType, setPaymentType] =
    useState("Booking Advance");

  const [paymentDate, setPaymentDate] =
    useState(today());

  const [paymentMode, setPaymentMode] =
    useState("Cash");

  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    let active = true;

    async function fetchCustomer() {
      setLoading(true);
      setCustomer(null);

      const { data, error } = await supabase
        .from("customers")
        .select("*")
        .eq("id", id)
        .single();

      if (!active) return;

      if (error) {
        toast.error("Customer not found");
        navigate("/customers", { replace: true });
        return;
      }

      setCustomer(data);
      setLoading(false);
    }

    fetchCustomer();

    return () => {
      active = false;
    };
  }, [id, navigate]);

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

      navigate(`/customer/${customer.id}`, {
        replace: true
      });

    } catch (error) {
      console.error(error);

      toast.error(
        error.message || "Unable to save payment"
      );

    } finally {
      setSaving(false);
    }
  }

  if (loading || !customer) {
    return (
      <div className="rd-payment-page">
        <div className="rd-payment-loading">
          <LoaderCircle size={30} />
          <span>Loading customer details...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="rd-payment-page">

      <main className="rd-payment-container">

        {/* PAGE HEADER */}

        <header className="rd-payment-header">

          <div className="rd-payment-heading">

            <div className="rd-payment-heading-icon">
              <Wallet size={25} />
            </div>

            <div>
              <h1>Add Payment</h1>
              <p>Record a customer payment</p>
            </div>

          </div>

          <button
            type="button"
            className="rd-payment-back"
            disabled={saving}
            onClick={() =>
              navigate(`/customer/${id}`)
            }
          >
            <ArrowLeft size={16} />
            Back
          </button>

        </header>

        {/* CUSTOMER INFORMATION */}

        <section className="rd-payment-customer">

          <div className="rd-payment-avatar">
            <UserRound size={25} />
          </div>

          <div className="rd-payment-customer-info">

            <span>CUSTOMER DETAILS</span>

            <h2>{customer.name}</h2>

            <div className="rd-payment-customer-meta">
              <span>
                Customer #{customer.id}
              </span>

              <span>
                <MapPin size={14} />
                Plot {customer.plot_no || "—"}
              </span>

              {customer.mobile && (
                <span>{customer.mobile}</span>
              )}
            </div>

          </div>

        </section>

        {/* FINANCIAL SUMMARY */}

        <section className="rd-payment-summary">

          <div className="rd-payment-stat total">
            <span>Total Property Value</span>
            <strong>{currency(total)}</strong>
          </div>

          <div className="rd-payment-stat paid">
            <span>Amount Paid</span>
            <strong>{currency(paid)}</strong>
          </div>

          <div className="rd-payment-stat pending">
            <span>Pending Balance</span>
            <strong>{currency(balance)}</strong>
          </div>

        </section>

        {/* PAYMENT PROGRESS */}

        <div className="rd-payment-progress">

          <div className="rd-payment-progress-label">
            <span>Payment Progress</span>
            <strong>
              {paymentProgress.toFixed(1)}%
            </strong>
          </div>

          <div className="rd-payment-progress-track">
            <div
              style={{
                width: `${paymentProgress}%`
              }}
            />
          </div>

        </div>

        {/* PAYMENT FORM */}

        <form
          className="rd-payment-form"
          onSubmit={savePayment}
        >

          <div className="rd-payment-section-title">
            <CreditCard size={19} />
            <h3>Payment Information</h3>
          </div>

          <fieldset disabled={saving}>

            <div className="rd-payment-field">

              <label>Payment Type *</label>

              <div className="rd-payment-types">

                {paymentTypes.map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={paymentType === type}
                    className={
                      paymentType === type
                        ? "selected"
                        : ""
                    }
                    onClick={() =>
                      changePaymentType(type)
                    }
                  >
                    <span className="rd-payment-radio">
                      {paymentType === type && (
                        <span />
                      )}
                    </span>

                    {type}
                  </button>
                ))}

              </div>

            </div>

            <div className="rd-payment-grid">

              <div className="rd-payment-field">

                <label htmlFor="paymentAmount">
                  Payment Amount *
                </label>

                <div className="rd-payment-input">

                  <IndianRupee size={17} />

                  <input
                    id="paymentAmount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={
                      registrationPayment
                        ? undefined
                        : balance
                    }
                    value={payment}
                    placeholder="Enter amount"
                    readOnly={
                      paymentType === "Full Payment"
                    }
                    onChange={(e) =>
                      setPayment(e.target.value)
                    }
                    required
                  />

                </div>

              </div>

              <div className="rd-payment-field">

                <label htmlFor="paymentDate">
                  Payment Date *
                </label>

                <div className="rd-payment-input">

                  <CalendarDays size={17} />

                  <input
                    id="paymentDate"
                    type="date"
                    value={paymentDate}
                    max={today()}
                    onChange={(e) =>
                      setPaymentDate(e.target.value)
                    }
                    required
                  />

                </div>

              </div>

            </div>

            {/* PAYMENT MODES */}

            <div className="rd-payment-field">

              <label>Payment Mode *</label>

              <div className="rd-payment-modes">

                {paymentModes.map(
                  ({ name, icon: Icon }) => (

                    <button
                      key={name}
                      type="button"
                      aria-pressed={
                        paymentMode === name
                      }
                      className={
                        paymentMode === name
                          ? "selected"
                          : ""
                      }
                      onClick={() =>
                        setPaymentMode(name)
                      }
                    >
                      <Icon size={22} />
                      <span>{name}</span>

                      {paymentMode === name && (
                        <Check
                          className="rd-mode-check"
                          size={13}
                        />
                      )}
                    </button>

                  )
                )}

              </div>

            </div>

            <div className="rd-payment-field">

              <label htmlFor="paymentRemarks">
                Payment Remarks
              </label>

              <textarea
                id="paymentRemarks"
                value={remarks}
                placeholder="Enter remarks or transaction reference..."
                maxLength={1000}
                onChange={(e) =>
                  setRemarks(e.target.value)
                }
                rows={3}
              />

            </div>

          </fieldset>

          {/* BALANCE PREVIEW */}

          <div className="rd-payment-balance">

            <div>
              <span>
                {registrationPayment
                  ? "Registration Payment"
                  : "Balance After Payment"}
              </span>

              <p>
                {registrationPayment
                  ? "Property balance remains unchanged"
                  : "Estimated remaining property balance"}
              </p>
            </div>

            <strong>
              {currency(
                registrationPayment
                  ? enteredAmount
                  : remainingBalance
              )}
            </strong>

          </div>

          {/* FOOTER */}

          <footer className="rd-payment-footer">

            <div className="rd-payment-secure">
              <ShieldCheck size={17} />
              Secure payment recording
            </div>

            <div className="rd-payment-actions">

              <button
                type="button"
                className="rd-payment-cancel"
                disabled={saving}
                onClick={() =>
                  navigate(`/customer/${id}`)
                }
              >
                Cancel
              </button>

              <button
                type="submit"
                className="rd-payment-save"
                disabled={saving}
              >
                {saving ? (
                  <LoaderCircle size={17} />
                ) : (
                  <Check size={18} />
                )}

                {saving
                  ? "Saving..."
                  : "Save Payment"}
              </button>

            </div>

          </footer>

        </form>

      </main>

    </div>
  );
}

export default AddPayment;

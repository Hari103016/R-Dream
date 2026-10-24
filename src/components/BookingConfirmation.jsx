
import React from "react";
import "./BookingConfirmation.css";

const formatAmount = (amount) =>
  Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  });

export default function BookingConfirmation({
  plotNumber,
  originalAmount,
  totalAmount,
  onClose,
}) {
  return (
    <div className="luxury-confirm-overlay">
      <div
        className="luxury-confirm-popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-confirm-title"
      >
        <button
          className="luxury-confirm-close"
          onClick={onClose}
          aria-label="Close confirmation"
          type="button"
        >
          ×
        </button>

        <div className="luxury-confirm-content">
          <div className="luxury-confirm-icon">
            <span>✓</span>
          </div>

          <div className="luxury-confirm-brand">
            R DREAM
            <small>INFRA DEVELOPERS</small>
          </div>

          <h2 id="booking-confirm-title">
            Booking <span>Confirmed!</span>
          </h2>

          <p className="luxury-confirm-subtitle">
            Your plot has been successfully booked.
          </p>

          {plotNumber !== undefined &&
            plotNumber !== null && (
              <p className="luxury-confirm-plot">
                Plot No. <strong>{plotNumber}</strong>
              </p>
            )}

          <div className="luxury-confirm-amounts">
            <div className="luxury-amount-row">
              <div className="luxury-amount-icon">₹</div>

              <div className="luxury-amount-label">
                Original Plot Amount
              </div>

              <strong className="luxury-amount-value">
                ₹{formatAmount(originalAmount)}
              </strong>
            </div>

            <div className="luxury-amount-divider">
              <span>◆</span>
            </div>

            <div className="luxury-amount-row luxury-total-row">
              <div className="luxury-amount-icon">₹</div>

              <div className="luxury-amount-label">
                Total Payable Amount
              </div>

              <strong className="luxury-amount-value">
                ₹{formatAmount(totalAmount)}
              </strong>
            </div>
          </div>

          <button
            className="luxury-confirm-action"
            onClick={onClose}
            type="button"
          >
            Close <span>→</span>
          </button>

          <div className="luxury-confirm-footer">
            R DREAM INFRA DEVELOPERS
          </div>
        </div>
      </div>
    </div>
  );
}

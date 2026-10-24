
import React, { useEffect, useState } from "react";
import "./BookingSuccessPopup.css";

export default function BookingSuccessPopup({ onClose }) {
  const [seconds, setSeconds] = useState(3);

  useEffect(() => {
    const countdown = setInterval(() => {
      setSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);

    const closeTimer = setTimeout(() => {
      onClose?.();
    }, 3000);

    return () => {
      clearInterval(countdown);
      clearTimeout(closeTimer);
    };
  }, [onClose]);

  return (
    <div className="luxury-success-overlay">
      <div
        className="luxury-success-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-success-title"
      >
        <button
          className="luxury-success-close"
          type="button"
          aria-label="Close confirmation"
          onClick={onClose}
        >
          ×
        </button>

        <div className="luxury-success-content">
          <div className="luxury-success-emblem">
            <div className="luxury-success-ring">
              <svg
                className="luxury-success-check"
                viewBox="0 0 100 100"
                aria-hidden="true"
              >
                <circle
                  className="luxury-check-circle"
                  cx="50"
                  cy="50"
                  r="37"
                />
                <path
                  className="luxury-check-path"
                  d="M30 51 L44 65 L72 36"
                />
              </svg>
            </div>

            <div className="luxury-success-pedestal" />
            <div className="luxury-success-glow" />
          </div>

          <div className="luxury-company-name">R DREAM</div>
          <div className="luxury-company-subtitle">
            INFRA DEVELOPERS
          </div>

          <div className="luxury-divider">
            <span />
            <i>◆</i>
            <span />
          </div>

          <h1 id="booking-success-title">
            Booking <span>Confirmed!</span>
          </h1>

          <p className="luxury-success-message">
            Your plot has been successfully booked.
          </p>

          <div
            className="luxury-countdown-track"
            role="progressbar"
            aria-label="Time remaining before automatic close"
            aria-valuemin={0}
            aria-valuemax={3}
            aria-valuenow={seconds}
          >
            <div
              className="luxury-countdown-fill"
              style={{ width: `${(seconds / 3) * 100}%` }}
            />
          </div>

          <p className="luxury-countdown-text">
            Closing automatically in{" "}
            <strong>{seconds}</strong>{" "}
            {seconds === 1 ? "second" : "seconds"}...
          </p>
        </div>

        <div className="luxury-corner luxury-corner-top" />
        <div className="luxury-corner luxury-corner-bottom" />
      </div>
    </div>
  );
}

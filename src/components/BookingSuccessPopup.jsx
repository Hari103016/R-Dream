
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";

import "./BookingSuccessPopup.css";

export default function BookingSuccessPopup({
  isOpen = true,
  onClose,
  message = "Booking Successful!",
}) {
  const closeRef = useRef(onClose);
  const canvasRef = useRef(null);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const celebrate = confetti.create(canvasRef.current, {
      resize: true,
      useWorker: false,
    });

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const colors = [
      "#22c55e",
      "#16a34a",
      "#facc15",
      "#f59e0b",
      "#ef4444",
      "#ec4899",
      "#3b82f6",
      "#a855f7",
      "#fb923c",
    ];

    let celebrationTimer;
    let interval;

    if (!reducedMotion) {
      celebrationTimer = window.setTimeout(() => {

        // MAIN CELEBRATION

        celebrate({
          particleCount: 150,
          spread: 120,
          startVelocity: 45,
          gravity: 0.9,
          ticks: 220,
          scalar: 1,
          colors,
          origin: {
            x: 0.5,
            y: 0.55,
          },
        });

        // LEFT SIDE CELEBRATION

        celebrate({
          particleCount: 80,
          angle: 60,
          spread: 85,
          startVelocity: 55,
          gravity: 0.9,
          ticks: 220,
          colors,
          origin: {
            x: 0.05,
            y: 0.65,
          },
        });

        // RIGHT SIDE CELEBRATION

        celebrate({
          particleCount: 80,
          angle: 120,
          spread: 85,
          startVelocity: 55,
          gravity: 0.9,
          ticks: 220,
          colors,
          origin: {
            x: 0.95,
            y: 0.65,
          },
        });

        // CONTINUING CELEBRATION

        const endTime = Date.now() + 2800;

        interval = window.setInterval(() => {
          if (Date.now() >= endTime) {
            window.clearInterval(interval);
            return;
          }

          celebrate({
            particleCount: 12,
            spread: 100,
            startVelocity: 30,
            gravity: 0.8,
            ticks: 160,
            scalar: 0.9,
            colors,
            origin: {
              x: Math.random(),
              y: 0.55,
            },
          });
        }, 200);

      }, 450);
    }

    // AUTOMATICALLY CLOSE AFTER 5 SECONDS

    const closeTimer = window.setTimeout(() => {
      closeRef.current?.();
    }, 5000);

    // CLEANUP

    return () => {
      window.clearTimeout(celebrationTimer);
      window.clearTimeout(closeTimer);
      window.clearInterval(interval);

      celebrate.reset();

      document.body.style.overflow = previousOverflow;
    };

  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div className="rd-celebration-overlay">

      {/* FULL SCREEN CONFETTI */}

      <canvas
        ref={canvasRef}
        className="rd-celebration-canvas"
        aria-hidden="true"
      />

      {/* SUCCESS POPUP */}

      <section
        className="rd-celebration-popup"
        role="status"
        aria-live="polite"
      >

        {/* ANIMATED SUCCESS ICON */}

        <div className="rd-celebration-emblem">

          <svg
            className="rd-celebration-svg"
            viewBox="0 0 120 120"
            aria-hidden="true"
          >

            {/* OUTER GREEN RIPPLE */}

            <circle
              className="rd-celebration-ripple"
              cx="60"
              cy="60"
              r="55"
            />

            {/* LIGHT GREEN HALO */}

            <circle
              className="rd-celebration-halo"
              cx="60"
              cy="60"
              r="46"
            />

            {/* MAIN GREEN CIRCLE */}

            <circle
              className="rd-celebration-circle"
              cx="60"
              cy="60"
              r="38"
            />

            {/* ANIMATED WHITE TICK */}

            <path
              className="rd-celebration-tick"
              d="M40 60 L54 74 L80 47"
              pathLength="100"
              fill="none"
              stroke="#ffffff"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

          </svg>

        </div>

        {/* CONGRATULATIONS TITLE */}

        <h2 className="rd-celebration-title">
          Congratulations!
        </h2>

        {/* DYNAMIC SUCCESS MESSAGE */}

        <p className="rd-celebration-message">
          {message}
        </p>

      </section>

    </div>,

    document.body
  );
}

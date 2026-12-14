import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "./ActionPopup.css";

const popupTypes = {
  add: {
    title: "Added Successfully!",
    message: "The details have been added successfully.",
    color: "#43ef8c",
    duration: 3000,
  },

  update: {
    title: "Updated Successfully!",
    message: "The information has been updated successfully.",
    color: "#39baff",
    duration: 3000,
  },

  delete: {
    title: "Deleted Successfully!",
    message: "The record has been deleted successfully.",
    color: "#ff5268",
    duration: 3000,
  },

  save: {
    title: "Saved Successfully!",
    message: "Your changes have been saved successfully.",
    color: "#c18aff",
    duration: 3000,
  },

  approve: {
    title: "Approved Successfully!",
    message: "The request has been approved.",
    color: "#43ef8c",
    duration: 3000,
  },

  reject: {
    title: "Request Rejected!",
    message: "The request has been rejected.",
    color: "#ff5268",
    duration: 3000,
  },

  restore: {
    title: "Restored Successfully!",
    message: "The record has been restored successfully.",
    color: "#2dd4bf",
    duration: 3000,
  },

  export: {
    title: "Exported Successfully!",
    message: "The file has been exported successfully.",
    color: "#ffcf63",
    duration: 3000,
  },

  payment: {
    title: "Payment Recorded!",
    message: "The payment has been recorded successfully.",
    color: "#ffcf63",
    duration: 4000,
  },

  error: {
    title: "Action Failed!",
    message: "Something went wrong. Please try again.",
    color: "#ff596b",
    duration: 5000,
  },
};

function AnimatedIcon({ type }) {
  return (
    <div className={`rd-action-icon-area rd-icon-${type}`}>
      <div className="rd-action-rays">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} />
        ))}
      </div>

      <div className={`rd-action-emblem rd-action-${type}`}>
        <svg
          viewBox="0 0 48 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {/* ADD */}

          {type === "add" && (
            <path
              className="rd-action-tick"
              d="M11 24 L20 33 L37 15"
              pathLength="100"
            />
          )}

          {/* UPDATE */}

          {type === "update" && (
            <>
              <path
                className="rd-action-writing-line"
                d="M9 39 H38"
                pathLength="100"
              />

              <g className="rd-action-pencil">
                <path d="M10 29 L31 8 L40 17 L19 38 L8 40 Z" />
                <path d="M26 13 L35 22" />
                <path d="M10 29 L19 38" />
              </g>
            </>
          )}

          {/* DELETE */}

          {type === "delete" && (
            <>
              <g className="rd-action-lid">
                <path d="M7 13 H41" />
                <path d="M18 13 V7 H30 V13" />
              </g>

              <g className="rd-action-trash">
                <path d="M11 18 L14 42 H34 L37 18" />
                <path d="M20 23 V35" />
                <path d="M28 23 V35" />
              </g>
            </>
          )}

          {/* SAVE */}

          {type === "save" && (
            <path
              className="rd-action-bookmark"
              d="M13 7 H35 V41 L24 32 L13 41 Z"
              pathLength="100"
            />
          )}

          {/* APPROVE */}

          {type === "approve" && (
            <>
              <circle cx="24" cy="24" r="20" />

              <path
                className="rd-action-tick"
                d="M13 24 L21 32 L35 16"
                pathLength="100"
              />
            </>
          )}

          {/* REJECT */}

          {type === "reject" && (
            <g className="rd-action-warning">
              <circle cx="24" cy="24" r="20" />
              <path d="M16 16 L32 32" />
              <path d="M32 16 L16 32" />
            </g>
          )}

          {/* RESTORE */}

          {type === "restore" && (
            <g className="rd-action-restore-icon">
              <path d="M8 8 V21 H21" />
              <path d="M8 21 A17 17 0 1 1 11 36" />
              <path d="M24 15 V24 L31 29" />
            </g>
          )}

          {/* EXPORT */}

          {type === "export" && (
            <>
              <g className="rd-action-export-icon">
                <path d="M24 5 V30" />
                <path d="M14 20 L24 30 L34 20" />
              </g>

              <path d="M7 31 V41 H41 V31" />
            </>
          )}

          {/* PAYMENT */}

          {type === "payment" && (
            <>
              <g className="rd-action-coin">
                <circle cx="24" cy="9" r="8" />

                <text
                  x="24"
                  y="13"
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="bold"
                  fill="currentColor"
                  stroke="none"
                >
                  ₹
                </text>
              </g>

              <g className="rd-action-wallet">
                <path d="M6 23 V18 L34 12 V23" />

                <rect
                  x="6"
                  y="23"
                  width="36"
                  height="20"
                  rx="4"
                  fill="#172536"
                />

                <path d="M42 29 H31 V37 H42" />

                <circle
                  cx="35"
                  cy="33"
                  r="1"
                  fill="currentColor"
                />
              </g>
            </>
          )}

          {/* ERROR */}

          {type === "error" && (
            <g className="rd-action-warning">
              <path d="M24 5 L44 41 H4 Z" />
              <path d="M24 17 V28" />

              <circle
                cx="24"
                cy="34"
                r="1.5"
                fill="currentColor"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

export default function ActionPopup({
  isOpen,
  type = "save",
  title,
  message,
  onClose,
  onReceipt,
  onRetry,
}) {
  const selectedType = Object.prototype.hasOwnProperty.call(
    popupTypes,
    type
  )
    ? type
    : "save";

  const config = popupTypes[selectedType];

  const [closing, setClosing] = useState(false);

  const hasImportantAction =
    (selectedType === "payment" && !!onReceipt) ||
    (selectedType === "error" && !!onRetry);

  useEffect(() => {
    if (!isOpen) return;

    setClosing(false);

    if (hasImportantAction) return;

    const fadeTimer = setTimeout(() => {
      setClosing(true);
    }, config.duration - 300);

    const closeTimer = setTimeout(() => {
      onClose?.();
    }, config.duration);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(closeTimer);
    };
  }, [
    isOpen,
    selectedType,
    title,
    message,
    config.duration,
    hasImportantAction,
    onClose,
  ]);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleEscape(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleReceipt() {
    onClose?.();
    onReceipt?.();
  }

  function handleRetry() {
    onClose?.();
    onRetry?.();
  }

  return createPortal(
    <div
      className={`rd-action-overlay ${
        closing ? "rd-action-closing" : ""
      }`}
    >
      <section
        className={`rd-action-popup rd-popup-${selectedType}`}
        style={{
          "--action-color": config.color,
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rd-action-title"
        aria-describedby="rd-action-message"
      >
        <button
          type="button"
          className="rd-action-close"
          onClick={onClose}
          aria-label="Close popup"
        >
          ×
        </button>

        <AnimatedIcon
          key={`${selectedType}-${title || ""}-${message || ""}`}
          type={selectedType}
        />

        <h2 id="rd-action-title">
          {title || config.title}
        </h2>

        <p id="rd-action-message">
          {message || config.message}
        </p>

        <div className="rd-action-buttons">
          {selectedType === "payment" && onReceipt && (
            <button
              type="button"
              className="rd-action-primary"
              onClick={handleReceipt}
            >
              <svg viewBox="0 0 24 24">
                <path d="M6 3h9l4 4v14H6z" />
                <path d="M14 3v5h5M9 12h7M9 16h7" />
              </svg>

              View Receipt
            </button>
          )}

          {selectedType === "error" && onRetry && (
            <button
              type="button"
              className="rd-action-primary"
              onClick={handleRetry}
            >
              <svg viewBox="0 0 24 24">
                <path d="M20 11a8 8 0 1 0-2 6" />
                <path d="M20 4v7h-7" />
              </svg>

              Retry
            </button>
          )}

          <button
            type="button"
            autoFocus
            className={
              hasImportantAction
                ? "rd-action-secondary"
                : "rd-action-primary"
            }
            onClick={onClose}
          >
            {selectedType !== "error" && (
              <svg viewBox="0 0 24 24">
                <path d="M5 12l5 5L20 7" />
              </svg>
            )}

            {selectedType === "error" && onRetry
              ? "Cancel"
              : "OK"}
          </button>
        </div>

        <div
          className="rd-action-gold-curve"
          aria-hidden="true"
        />
      </section>
    </div>,
    document.body
  );
}
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarClock, CheckCircle2, Clock3, X, UserRound,
  Phone, Ruler, Compass, IndianRupee
} from "lucide-react";
import {
  reservePlot, extendPlotReservation, cancelPlotReservation,
  reservationTimeLeft
} from "../services/plotReservationService";
import "./PlotReservationModal.css";

const presets = [12, 24, 48];
const indiaDate = value => Number.isFinite(value)
  ? new Date(value).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: true
    })
  : "—";

export default function PlotReservationModal({
  plot, reservation, onClose, onChanged, onConvert
}) {
  const dialogRef = useRef(null);
  const pending = useRef(false);
  const [name, setName] = useState(reservation?.customer_name || "");
  const [mobile, setMobile] = useState(reservation?.mobile || "");
  const [notes, setNotes] = useState(reservation?.notes || "");
  const [hours, setHours] = useState("24");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  const managing = Boolean(reservation);
  const expiry = managing ? Date.parse(reservation.expires_at) : NaN;
  const expired = managing && (!Number.isFinite(expiry) || expiry <= now);
  const duration = Number(hours);
  const validDuration = Number.isInteger(duration) && duration >= 1 && duration <= 168;
  const nextExpiry = validDuration && !expired
    ? (managing ? expiry : now) + duration * 3600000
    : NaN;
  const validExtension = !managing || nextExpiry <= now + 168 * 3600000;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const oldOverflow = document.body.style.overflow;
    const lastFocus = document.activeElement;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector("button:not(:disabled)")?.focus();
    return () => {
      window.clearInterval(timer);
      document.body.style.overflow = oldOverflow;
      if(lastFocus instanceof HTMLElement && lastFocus.isConnected) lastFocus.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = event => {
      if (event.key === "Escape" && !pending.current) onClose();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const elements = [...dialogRef.current.querySelectorAll(
        "button:not(:disabled), input:not(:disabled), textarea:not(:disabled)"
      )];
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save(event) {
    event.preventDefault();
    if (pending.current || expired) return;
    setError("");
    if (!validDuration || !validExtension) {
      setError("Choose a valid duration. The reservation cannot extend beyond 7 days from now.");
      return;
    }
    if (!managing && (!name.trim() || !/^\d{10}$/.test(mobile.trim()))) {
      setError("Enter a customer name and a valid 10-digit mobile number.");
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      if (managing) {
        await extendPlotReservation(reservation.id, duration);
        onChanged("update", "Reservation extended successfully.");
      } else {
        await reservePlot(plot.id, { name, mobile, hours: duration, notes });
        onChanged("add", "Plot reserved successfully.");
      }
    } catch (err) {
      setError(err?.message || "Could not save reservation.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function release() {
    if (pending.current || !managing) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await cancelPlotReservation(reservation.id);
      onChanged("delete", "Reservation cancelled. Plot released.");
    } catch (err) {
      setError(err?.message || "Could not cancel reservation.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const price = Number(plot.price);
  const plotPrice = plot.price == null || !Number.isFinite(price)
    ? "—" : "₹" + price.toLocaleString("en-IN");
  const plotSize = plot.plot_size ?? plot.size;

  return createPortal(
    <div className="rd-res-overlay">
      <section className="rd-res-modal" ref={dialogRef}
        role="dialog" aria-modal="true" aria-labelledby="rd-res-heading">

        <header className="rd-res-header">
          <div className="rd-res-heading-icon"><CalendarClock size={24}/></div>
          <div className="rd-res-heading-copy">
            <h2 id="rd-res-heading">{managing ? "Manage Reservation" : "Reserve Plot"}</h2>
            <p>Plot #{plot.plot_no}</p>
          </div>
          <span className={`rd-res-status ${managing ? "reserved" : "available"}`}>
            <i/>{managing ? "Reserved" : "Available"}
          </span>
          <button type="button" className="rd-res-close" aria-label="Close"
            disabled={busy} onClick={onClose}><X size={19}/></button>
        </header>

        <form onSubmit={save} className="rd-res-form">
          <div className="rd-res-property">
            <div><Ruler size={18}/><span>Plot Size<strong>{plotSize == null ? "—" : `${plotSize} Sq.Yds`}</strong></span></div>
            <div><Compass size={18}/><span>Facing<strong>{plot.facing || "—"}</strong></span></div>
            <div><IndianRupee size={18}/><span>Plot Price<strong>{plotPrice}</strong></span></div>
          </div>

          {managing && <div className="rd-res-current">
            <Clock3 size={20}/>
            <div><span>{expired ? "Reservation expired" : "Time remaining"}</span>
              <strong>{reservationTimeLeft(reservation.expires_at, now)}</strong></div>
            <small>Expires {indiaDate(expiry)} IST</small>
          </div>}

          <div className="rd-res-section">
            <h3>Customer Details</h3>
            <div className="rd-res-field-grid">
              <label>Customer Name <span className="rd-res-required">*</span>
                <div className="rd-res-input-wrap"><UserRound size={17}/>
                  <input value={name} placeholder="Enter full name" readOnly={managing} disabled={busy}
                    onChange={e => setName(e.target.value)} required maxLength={150} autoComplete="name"/>
                </div>
              </label>
              <label>Mobile Number <span className="rd-res-required">*</span>
                <div className="rd-res-input-wrap"><Phone size={17}/>
                  <input value={mobile} placeholder="10-digit number" readOnly={managing} disabled={busy}
                    onChange={e => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    required inputMode="numeric" autoComplete="tel-national"/>
                </div>
              </label>
            </div>
          </div>

          <div className="rd-res-section">
            <h3>{managing ? "Extend Reservation" : "Reservation Period"}</h3>
            <div className="rd-res-duration">
              <div className="rd-res-duration-controls">
                <div className="rd-res-presets" aria-label="Reservation duration options">
                  {presets.map(value => <button type="button" key={value}
                    disabled={busy || expired} aria-pressed={duration === value}
                    className={duration === value ? "active" : ""}
                    onClick={() => setHours(String(value))}>{value} Hrs</button>)}
                </div>
                <label className="rd-res-custom">Custom hours
                  <input type="number" value={hours} onChange={e => setHours(e.target.value)}
                    min="1" max="168" step="1" required disabled={busy || expired}/>
                </label>
              </div>
              <div className="rd-res-expiry">
                <Clock3 size={17}/>
                <div><span>{managing ? "New expiry" : "Reservation expires"}</span>
                  <strong>{indiaDate(nextExpiry)}</strong>
                  <small>IST · Estimated</small>
                </div>
              </div>
            </div>
          </div>

          <label className="rd-res-notes">Notes <span>(Optional)</span>
            <textarea value={notes} placeholder="Add a brief note..."
              onChange={e => setNotes(e.target.value)} readOnly={managing} disabled={busy}
              rows={2} maxLength={500}/>
          </label>

          {error && <p className="rd-res-error" role="alert">{error}</p>}

          {confirmCancel && <div className="rd-res-confirm" role="alert">
            <strong>Release this plot and cancel the reservation?</strong>
            <div><button type="button" disabled={busy} onClick={() => setConfirmCancel(false)}>Keep Reservation</button>
              <button type="button" className="rd-res-danger" disabled={busy} onClick={release}>Release Plot</button></div>
          </div>}

          <footer className="rd-res-footer">
            {!managing && <span className="rd-res-hint"><CalendarClock size={15}/>Temporary hold · No payment</span>}
            <div className="rd-res-actions">
              <button type="button" disabled={busy} onClick={onClose}>Close</button>
              {managing && <button type="button" className="rd-res-danger" disabled={busy}
                onClick={() => setConfirmCancel(true)}>Cancel Reservation</button>}
              {managing && !expired && <button type="button" disabled={busy}
                onClick={() => onConvert(plot, reservation)}>Convert to Booking</button>}
              <button type="submit" className="rd-res-primary"
                disabled={busy || expired || !validDuration || !validExtension}>
                <CheckCircle2 size={17}/>{busy ? "Please wait…" : managing ? "Extend" : "Confirm Reservation"}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>, document.body
  );
}

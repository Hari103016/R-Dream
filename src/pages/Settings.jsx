import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowDownToLine, Bell, BellRing, Building2, CalendarDays,
  Check, ChevronRight, ClipboardList, Database, FileText, Globe2,
  LayoutGrid, Mail, MapPin, Monitor, Moon, Palette, Phone, RefreshCw,
  RotateCcw, Save, Settings as SettingsIcon, ShieldCheck,
  SlidersHorizontal, UserRound, Volume2, Wallet, X,
} from "lucide-react";

import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";
import EnablePushNotifications from "../components/EnablePushNotifications";
import { supabase } from "../services/supabase";
import { useSuccessPopup } from "../context/SuccessPopupContext";
import "./Settings.css";

const STORAGE_KEY = "r-dream-crm-settings";
const DEFAULT_POLICY =
  "Once payment is made towards a plot, cancellation for personal reasons by the customer will not qualify for a refund, subject to the applicable agreement and law.";

const DEFAULT_SETTINGS = {
  // Keep every existing preference key.
  notifications: true,
  paymentAlerts: true,
  bookingAlerts: true,
  followUpAlerts: true,
  sound: false,
  compactMode: false,
  confirmDelete: true,
  showStatusColors: true,
  currency: "INR",
  dateFormat: "DD/MM/YYYY",
  timezone: "Asia/Kolkata",
  // Local administrative details, not published website settings.
  companyName: "R Dream Infra Developers",
  businessContact: "",
  businessEmail: "",
  officeAddress: "Andhra Pradesh, India",
  registrationDeadline: "30",
  registrationRate: "210",
  cancellationPolicy: DEFAULT_POLICY,
};

const NOTIFICATION_DEFAULTS = {
  booking_notifications: true,
  payment_notifications: true,
  customer_notifications: true,
  email_notifications: false,
};

const NOTIFICATION_COLUMNS =
  "id,booking_notifications,payment_notifications,customer_notifications,email_notifications";

const SECTIONS = [
  { id: "general", label: "General", icon: SettingsIcon },
  { id: "business", label: "Business Rules", icon: SlidersHorizontal },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "backup", label: "Data & Backup", icon: Database },
];

function readSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return stored && typeof stored === "object" && !Array.isArray(stored)
      ? { ...DEFAULT_SETTINGS, ...stored }
      : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function notificationValues(row) {
  return Object.fromEntries(Object.keys(NOTIFICATION_DEFAULTS).map(key => [
    key, typeof row[key] === "boolean" ? row[key] : NOTIFICATION_DEFAULTS[key],
  ]));
}

function same(a,b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function Card({ title, icon: Icon, action, children }) {
  return (
    <section className="rds-card">
      <header className="rds-card-heading">
        <h2><Icon size={20}/>{title}</h2>
        {action}
      </header>
      <div className="rds-card-body">{children}</div>
    </section>
  );
}

function Field({ label, icon: Icon, value, onChange, type = "text", maxLength, required, placeholder, suffix, ...inputProps }) {
  return (
    <label className="rds-field">
      <span>{label}{required && <b> *</b>}</span>
      <span className="rds-input">
        <Icon size={17} aria-hidden="true"/>
        <input value={value ?? ""} type={type} onChange={e => onChange(e.target.value)}
          required={required} maxLength={maxLength} placeholder={placeholder} {...inputProps}/>
        {suffix && <small>{suffix}</small>}
      </span>
    </label>
  );
}

function SettingRow({ icon: Icon, title, description, children }) {
  return (
    <div className="rds-row">
      <Icon className="rds-row-icon" size={19} aria-hidden="true"/>
      <div className="rds-row-copy">
        <strong>{title}</strong>
        {description && <small>{description}</small>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange, disabled }) {
  return (
    <button type="button" className={"rds-toggle" + (checked ? " on" : "")}
      role="switch" aria-label={label} aria-checked={!!checked}
      disabled={disabled} onClick={() => onChange(!checked)}>
      <span/>
    </button>
  );
}

function SelectRow({ icon, label, value, options, onChange }) {
  return (
    <SettingRow icon={icon} title={label}>
      <select className="rds-select" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </SettingRow>
  );
}

function ResetDialog({ onClose, onConfirm }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return (
    <dialog ref={ref} className="rds-dialog" aria-labelledby="rds-reset-title"
      onCancel={e => { e.preventDefault(); onClose(); }}>
      <button type="button" className="rds-dialog-close" aria-label="Close" onClick={onClose}><X size={20}/></button>
      <div className="rds-reset-emblem"><RotateCcw size={32}/></div>
      <h2 id="rds-reset-title">Reset settings?</h2>
      <p>Restore default preferences, including internal company details and the notification settings currently available. Review the changes and click Save Changes to apply them. No business records will be deleted.</p>
      <div className="rds-actions">
        <button type="button" className="rds-btn" onClick={onClose} autoFocus>Cancel</button>
        <button type="button" className="rds-btn rds-gold" onClick={onConfirm}><RotateCcw size={16}/> Reset</button>
      </div>
    </dialog>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const showSuccess = useSuccessPopup();
  const [local, setLocal] = useState(readSettings);
  const [savedLocal, setSavedLocal] = useState(() => ({ ...local }));
  const [activeTab, setActiveTab] = useState("general");
  const [remote, setRemote] = useState({ ...NOTIFICATION_DEFAULTS });
  const [savedRemote, setSavedRemote] = useState({ ...NOTIFICATION_DEFAULTS });
  const [settingsId, setSettingsId] = useState(null);
  const [remoteLoading, setRemoteLoading] = useState(true);
  const [remoteError, setRemoteError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const requestVersion = useRef(0);
  const saveInProgress = useRef(false);

  async function loadNotificationSettings() {
    if (saveInProgress.current) return;
    const version = ++requestVersion.current;
    setRemoteLoading(true);
    setRemoteError("");
    setSettingsId(null);
    try {
      // Reuse the exact same singleton settings row as NotificationTab.
      const { data, error } = await supabase
        .from("settings").select(NOTIFICATION_COLUMNS).limit(2);
      if (version !== requestVersion.current) return;
      if (error) throw error;
      if (!data || data.length !== 1 || data[0].id == null) {
        throw new Error("Expected one existing notification settings row. Check the Supabase settings table.");
      }
      const values = notificationValues(data[0]);
      setSettingsId(data[0].id);
      setRemote(values);
      setSavedRemote({ ...values });
    } catch (err) {
      if (version === requestVersion.current) {
        setRemoteError(err.message || "Unable to load notification settings.");
      }
    } finally {
      if (version === requestVersion.current) setRemoteLoading(false);
    }
  }

  useEffect(() => {
    void loadNotificationSettings();
    return () => { requestVersion.current += 1; };
  }, []);

  // Preserve the original compact-mode body class while the page is mounted.
  useEffect(() => {
    document.body.classList.toggle("r-dream-compact-mode", !!local.compactMode);
    return () => document.body.classList.remove("r-dream-compact-mode");
  }, [local.compactMode]);

  const localDirty = !same(local, savedLocal);
  const remoteDirty = settingsId != null && !same(remote, savedRemote);
  const dirty = localDirty || remoteDirty;

  function update(key,value) {
    setSaveError("");
    setLocal(prev => ({ ...prev, [key]: value }));
  }

  function changeNotification(key,value) {
    if (settingsId == null || remoteLoading || saving) return;
    setSaveError("");
    setRemote(prev => ({ ...prev, [key]: value }));
  }

  function validateLocal() {
    if (!String(local.companyName || "").trim()) throw new Error("Enter the company name.");
    if (local.businessEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(local.businessEmail.trim())) {
      throw new Error("Enter a valid business email.");
    }
    const days = Number(local.registrationDeadline);
    const rate = Number(local.registrationRate);
    if (!String(local.registrationDeadline).trim() || !Number.isInteger(days) || days < 1 || days > 3650) {
      throw new Error("Enter a valid registration deadline in days.");
    }
    if (!String(local.registrationRate).trim() || !Number.isFinite(rate) || rate < 0) {
      throw new Error("Enter a valid registration rate.");
    }
  }

  async function saveSettings() {
    if (!dirty || saveInProgress.current) return;
    saveInProgress.current = true;
    setSaving(true);
    setSaveError("");
    let remoteSaved = false;
    try {
      if (localDirty) validateLocal();
      if (remoteDirty) {
        // Select the updated row to verify that RLS allowed the write.
        const patch = Object.fromEntries(Object.entries(remote).filter(([key, value]) => value !== savedRemote[key]));
        const { data, error } = await supabase
          .from("settings").update(patch).eq("id", settingsId)
          .select(NOTIFICATION_COLUMNS).maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Notification settings could not be updated.");
        const values = notificationValues(data);
        setRemote(values);
        setSavedRemote({ ...values });
        remoteSaved = true;
      }
      if (localDirty) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(local));
        setSavedLocal({ ...local });
        window.dispatchEvent(new Event("rd-crm-settings-updated"));
      }
      showSuccess("Settings Updated Successfully!", "update");
    } catch (err) {
      const message = (remoteSaved ? "Notification preferences were saved, but local settings failed: " : "") +
        (err.message || "Unable to save settings.");
      setSaveError(message);
      showSuccess(message, "error");
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  }

  function resetSettings() {
    // Reset only the known preferences, preserving other keys used by the CRM.
    setLocal(prev => ({ ...prev, ...DEFAULT_SETTINGS }));
    if (settingsId != null) setRemote({ ...NOTIFICATION_DEFAULTS });
    setConfirmReset(false);
    setSaveError("");
  }

  function cancelChanges() {
    setLocal({ ...savedLocal });
    setRemote({ ...savedRemote });
    setSaveError("");
  }

  function exportSettings() {
    // Export only saved configuration, not customer records, login tokens or secrets.
    const localExport = Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map(key => [key, savedLocal[key]]));
    const payload = {
      exportedAt: new Date().toISOString(),
      localSettings: localExport,
      notificationSettings: settingsId != null ? savedRemote : null,
    };
    const blob = new Blob([JSON.stringify(payload,null,2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "r-dream-settings.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }

  const companyCard = (
    <Card icon={Building2} title="Company Information">
      <div className="rds-fields">
        <Field label="Company Name" icon={Building2} required value={local.companyName}
          maxLength={120} onChange={v => update("companyName",v)}/>
        <Field label="Business Contact" icon={Phone} type="tel" value={local.businessContact}
          maxLength={25} placeholder="Enter contact number" onChange={v => update("businessContact",v)}/>
        <Field label="Business Email" icon={Mail} type="email" value={local.businessEmail}
          maxLength={254} placeholder="Enter business email" onChange={v => update("businessEmail",v)}/>
        <Field label="Office Address" icon={MapPin} value={local.officeAddress}
          maxLength={500} onChange={v => update("officeAddress",v)}/>
      </div>
      <p className="rds-note">Internal company details saved on this browser. Publishing changes to the customer website requires a separate integration.</p>
    </Card>
  );

  const businessCard = (
    <Card icon={SlidersHorizontal} title="Business Rules">
      <div className="rds-fields">
        <Field icon={CalendarDays} label="Registration deadline" type="number" min="1" max="3650" step="1"
          value={local.registrationDeadline} suffix="days" required onChange={v => update("registrationDeadline",v)}/>
        <Field icon={Wallet} label="Registration rate" type="number" min="0" step="0.01"
          value={local.registrationRate} suffix="₹ / sq.yd" required onChange={v => update("registrationRate",v)}/>
      </div>
      <button type="button" className="rds-link-row" aria-expanded={showPolicy} onClick={() => setShowPolicy(v => !v)}>
        <FileText size={18}/><span>Manage cancellation policy</span><ChevronRight className={showPolicy ? "rds-expanded" : ""} size={18}/>
      </button>
      {showPolicy && (
        <label className="rds-field rds-policy">
          <span>Internal policy draft</span>
          <textarea rows={3} maxLength={2000} value={local.cancellationPolicy}
            onChange={e => update("cancellationPolicy",e.target.value)}/>
        </label>
      )}
      <p className="rds-note">Internal references only. Saving does not change existing bookings, plot calculations, or published customer terms.</p>
    </Card>
  );

  const notificationCard = (
    <Card icon={Bell} title="CRM Notifications" action={
      <button type="button" className="rds-icon-btn" aria-label="Reload notification settings"
        disabled={remoteLoading || saving || remoteDirty} onClick={loadNotificationSettings}>
        <RefreshCw size={17}/></button>
    }>
      {remoteLoading ? <p role="status" className="rds-state">Loading notification settings...</p>
        : remoteError ? <div className="rds-error" role="alert">{remoteError}
          <button type="button" className="rds-btn" onClick={loadNotificationSettings}>Try Again</button></div>
          : [
            ["booking_notifications",CalendarDays,"Booking notifications"],
            ["payment_notifications",Wallet,"Payment notifications"],
            ["customer_notifications",UserRound,"Customer notifications"],
            ["email_notifications",Mail,"Email notifications"],
          ].map(([key,icon,title]) => (
            <SettingRow key={key} icon={icon} title={title}>
              <Toggle label={title} checked={remote[key]} onChange={v => changeNotification(key,v)} disabled={saving}/>
            </SettingRow>
          ))}
      <p className="rds-note">Saved to your existing Supabase settings row. Notification delivery depends on the configured sender; email delivery is not enabled by changing this switch alone.</p>
    </Card>
  );

  const workspaceCard = (
    <Card icon={Monitor} title="Workspace Preferences">
      <SelectRow icon={Wallet} label="Currency" value={local.currency} options={[
        ["INR","INR ₹"],["USD","USD $"],["AED","AED د.إ"],
      ]} onChange={v => update("currency",v)}/>
      <SelectRow icon={CalendarDays} label="Date format" value={local.dateFormat} options={[
        ["DD/MM/YYYY","DD/MM/YYYY"],["MM/DD/YYYY","MM/DD/YYYY"],["YYYY-MM-DD","YYYY-MM-DD"],
      ]} onChange={v => update("dateFormat",v)}/>
      <SelectRow icon={Globe2} label="Time zone" value={local.timezone} options={[
        ["Asia/Kolkata","Asia/Kolkata (IST)"],["Asia/Dubai","Asia/Dubai (GST)"],["UTC","UTC"],
      ]} onChange={v => update("timezone",v)}/>
      <SettingRow icon={LayoutGrid} title="Compact layout">
        <Toggle label="Compact layout" checked={local.compactMode} onChange={v => update("compactMode",v)}/>
      </SettingRow>
      <p className="rds-note">Display preferences do not convert financial amounts or alter dates stored in Supabase.</p>
    </Card>
  );

  const behaviorCard = (
    <Card icon={ShieldCheck} title="CRM Behaviour">
      {[
        ["confirmDelete",ShieldCheck,"Confirm destructive actions","Preference for delete confirmations."],
        ["showStatusColors",Palette,"Status colours","Preference for plot and booking status colours."],
      ].map(([key,icon,title,description]) => (
        <SettingRow key={key} icon={icon} title={title} description={description}>
          <Toggle label={title} checked={local[key]} onChange={v => update(key,v)}/>
        </SettingRow>
      ))}
      <p className="rds-note">Other CRM pages must read these existing browser preferences for their own behaviour to change.</p>
    </Card>
  );

  const localAlertsCard = (
    <Card icon={BellRing} title="Browser Alert Preferences">
      {[
        ["notifications",Bell,"CRM alerts"],
        ["paymentAlerts",Wallet,"Payment alerts"],
        ["bookingAlerts",ClipboardList,"Booking alerts"],
        ["followUpAlerts",CalendarDays,"Follow-up reminders"],
        ["sound",Volume2,"Notification sound"],
      ].map(([key,icon,title]) => (
        <SettingRow key={key} icon={icon} title={title}>
          <Toggle label={title} checked={local[key]} onChange={v => update(key,v)}/>
        </SettingRow>
      ))}
      <p className="rds-note">These preserve your previous browser alert settings. Actual background push preferences are also managed in My Profile.</p>
    </Card>
  );

  const pushCard = (
    <Card icon={BellRing} title="Desktop & Mobile Push">
      <div className="rds-push-row">
        <div><strong>Register this browser</strong><p>Receive plot booking, site visit and enquiry alerts on this device.</p></div>
        <EnablePushNotifications/>
      </div>
      <button type="button" className="rds-link-row" onClick={() => navigate("/admin-profile")}>
        <UserRound size={17}/><span>Manage my push preferences</span><ChevronRight size={16}/>
      </button>
    </Card>
  );

  const backupCard = (
    <Card icon={Database} title="Data & Backup">
      <div className="rds-backup-actions">
        <button type="button" className="rds-btn rds-outline-gold" onClick={exportSettings}><ArrowDownToLine size={17}/>Export settings</button>
        <button type="button" className="rds-btn rds-outline-gold" onClick={() => navigate("/backup-export")}><Database size={17}/>Backup & export</button>
      </div>
      <p className="rds-note">Export the saved configuration or open your existing CRM backup page.</p>
    </Card>
  );

  const themeCard = (
    <Card icon={Palette} title="Appearance">
      <SettingRow icon={Moon} title="Current theme" description="R Dream navy and gold">
        <span className="rds-value">Dark</span>
      </SettingRow>
      <SettingRow icon={LayoutGrid} title="Compact layout">
        <Toggle label="Compact layout" checked={local.compactMode} onChange={v => update("compactMode",v)}/>
      </SettingRow>
      <SettingRow icon={Palette} title="Status colours">
        <Toggle label="Status colours" checked={local.showStatusColors} onChange={v => update("showStatusColors",v)}/>
      </SettingRow>
      <div className="rds-theme-preview" aria-label="Navy and gold theme preview">
        <span className="rds-preview-navy"/><span className="rds-preview-panel"/><span className="rds-preview-gold"/>
      </div>
    </Card>
  );

  return (
    <>
      <Topbar/>
      <Sidebar/>
      <main className="main-content">
        <div className={"rd-settings" + (local.compactMode ? " is-compact" : "")} aria-busy={saving}>
          <header className="rds-header">
            <div className="rds-heading">
              <SettingsIcon className="rds-header-icon" size={30}/>
              <div>
                <h1>Settings</h1>
                <p>Manage your CRM workspace and business preferences.</p>
              </div>
            </div>
            <div className="rds-actions">
              <button type="button" className="rds-btn rds-back" onClick={() => navigate(-1)} disabled={saving}><ArrowLeft size={16}/>Back</button>
              <button type="button" className="rds-btn rds-gold" onClick={saveSettings}
                disabled={!dirty || saving}><Save size={17}/>{saving ? "Saving..." : "Save Changes"}</button>
            </div>
          </header>

          <nav className="rds-tabs" aria-label="Settings sections">
            {SECTIONS.map(({id,label,icon:Icon}) => (
              <button key={id} type="button" className={activeTab === id ? "active" : ""}
                aria-current={activeTab === id ? "page" : undefined} disabled={saving}
                onClick={() => setActiveTab(id)}><Icon size={18}/>{label}</button>
            ))}
          </nav>

          <div className="rds-columns" inert={saving}>
            <div className="rds-column">
              {activeTab === "general" && <>{companyCard}{businessCard}</>}
              {activeTab === "business" && <>{businessCard}{companyCard}</>}
              {activeTab === "notifications" && <>{notificationCard}{pushCard}</>}
              {activeTab === "appearance" && themeCard}
              {activeTab === "backup" && backupCard}
            </div>
            <div className="rds-column">
              {activeTab === "general" && <>{notificationCard}{workspaceCard}{backupCard}</>}
              {activeTab === "business" && behaviorCard}
              {activeTab === "notifications" && localAlertsCard}
              {activeTab === "appearance" && <>{workspaceCard}{behaviorCard}</>}
              {activeTab === "backup" && (
                <Card icon={ShieldCheck} title="Settings Management">
                  <SettingRow icon={UserRound} title="Administrator profile" description="Manage account and security settings.">
                    <button type="button" className="rds-icon-btn" aria-label="Open admin profile" onClick={() => navigate("/admin-profile")}><ChevronRight size={18}/></button>
                  </SettingRow>
                  <p className="rds-note">A settings export contains configuration only. Use Backup & Export for your CRM records.</p>
                </Card>
              )}
            </div>
          </div>

          {saveError && <p className="rds-error" role="alert">{saveError}</p>}
          <footer className="rds-footer">
            <span className={dirty ? "rds-unsaved" : "rds-saved"} role="status">
              {!dirty && <Check size={17}/>}
              {dirty ? "Unsaved changes" : remoteError ? "No unsaved local changes" : remoteLoading ? "Loading notification settings" : "All changes saved"}
            </span>
            <div className="rds-actions">
              {dirty && <button type="button" className="rds-btn" disabled={saving} onClick={cancelChanges}>Cancel Changes</button>}
              <button type="button" className="rds-btn rds-outline-gold" disabled={saving || remoteLoading}
                onClick={() => setConfirmReset(true)}><RotateCcw size={17}/>Reset to defaults</button>
            </div>
          </footer>
        </div>
      </main>
      {confirmReset && <ResetDialog onClose={() => setConfirmReset(false)} onConfirm={resetSettings}/>}
    </>
  );
}

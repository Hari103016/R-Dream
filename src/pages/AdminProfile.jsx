import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell, CalendarDays, Camera, Check, ChevronRight, Clock, Globe2,
  KeyRound, LockKeyhole, LogOut, Mail, MapPin, Monitor, Phone, RefreshCw,
  Save, Settings, ShieldCheck, Smartphone, Trash2, UserRound, X,
  ClipboardList, MessageSquare, BriefcaseBusiness,
} from "lucide-react";

import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";
import EnablePushNotifications from "../components/EnablePushNotifications";
import { useSuccessPopup } from "../context/SuccessPopupContext";
import {
  PROFILE_DEFAULTS, profileToForm, loadProfile, saveProfile, loadSessions,
  requestEmailChange, sendPasswordCode, changePassword, signOutProfile,
  getMfaStatus,
} from "../services/adminProfileService";

import "./AdminProfile.css";

const SECTIONS = [
  { id: "personal", title: "Personal Information", icon: UserRound },
  { id: "security", title: "Account Security", icon: LockKeyhole },
  { id: "notifications", title: "Notification Preferences", icon: Bell },
  { id: "activity", title: "Login Activity", icon: Monitor },
  { id: "preferences", title: "Account Preferences", icon: Settings },
];

function Section({ id, icon: Icon, title, action, children }) {
  return (
    <section className={"rdp-card rdp-section rdp-" + id} id={"rdp-" + id}>
      <header className="rdp-card-title">
        <h2><Icon size={21} /> {title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function Field({ icon: Icon, label, value, onChange, required, type = "text", maxLength = 100, readOnly }) {
  return (
    <label className="rdp-field">
      <span>{label}{required && <b> *</b>}</span>
      <div className="rdp-input-wrap">
        <Icon size={18} />
        <input
          type={type} value={value || ""} onChange={onChange}
          readOnly={readOnly} required={required} maxLength={maxLength}
          autoComplete={type === "tel" ? "tel" : type === "email" ? "email" : "off"}
        />
      </div>
    </label>
  );
}

function Row({ icon: Icon, title, description, children }) {
  return (
    <div className="rdp-row">
      <Icon className="rdp-row-icon" size={21} />
      <div className="rdp-row-copy">
        <strong>{title}</strong>{description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <button type="button" className={"rdp-toggle " + (checked ? "on" : "")}
      role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

function prettyDate(value, preferences) {
  if (!value || !Number.isFinite(new Date(value).getTime())) return "Not available";
  const date = new Date(value);
  const timeZone = preferences.timezone || "Asia/Kolkata";
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone,
  }).formatToParts(date);
  const part = type => parts.find(item => item.type === type)?.value || "";
  let day = part("day") + "/" + part("month") + "/" + part("year");
  if (preferences.dateFormat === "YYYY-MM-DD") {
    day = part("year") + "-" + part("month") + "-" + part("day");
  } else if (preferences.dateFormat === "DD MMM YYYY") {
    day = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit", month: "short", year: "numeric", timeZone,
    }).format(date);
  }
  return day + ", " + new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit", minute: "2-digit", hour12: true, timeZone,
  }).format(date);
}

function deviceLabel(agent = "") {
  if (/android/i.test(agent)) return "Android device";
  if (/iphone|ipad/i.test(agent)) return "Apple mobile device";
  if (/windows/i.test(agent)) return "Windows desktop";
  if (/macintosh|mac os/i.test(agent)) return "Mac";
  if (/linux/i.test(agent)) return "Linux device";
  return "Browser session";
}

function ConfirmDialog({ title, description, onCancel, onConfirm, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return (
    <dialog ref={ref} className="rdp-dialog" aria-labelledby="rdp-confirm-title"
      onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
      <button className="rdp-dialog-close" type="button" onClick={onCancel} disabled={busy}
        aria-label="Close"><X size={20}/></button>
      <div className="rdp-dialog-emblem"><LogOut size={39}/></div>
      <h2 id="rdp-confirm-title">{title}</h2>
      <p>{description}</p>
      <div className="rdp-dialog-actions">
        <button className="rdp-btn" onClick={onCancel} disabled={busy} autoFocus>Cancel</button>
        <button className="rdp-btn rdp-danger-fill" onClick={onConfirm} disabled={busy}>
          {busy ? "Signing out..." : "Sign Out"}
        </button>
      </div>
    </dialog>
  );
}

export default function AdminProfile() {
  const navigate = useNavigate();
  const showSuccess = useSuccessPopup();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ ...PROFILE_DEFAULTS, full_name: "", avatar_url: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [selected, setSelected] = useState("personal");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [sessionError, setSessionError] = useState("");
  const [sessionLoading, setSessionLoading] = useState(false);
  const [mfa, setMfa] = useState(null);
  const [securityPanel, setSecurityPanel] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [confirmScope, setConfirmScope] = useState("");
  const fileInput = useRef(null);

  const refreshSessions = useCallback(async () => {
    setSessionLoading(true);
    setSessionError("");
    try { setSessions(await loadSessions()); }
    catch (err) { setSessionError(err.message || "Unable to load sessions."); }
    finally { setSessionLoading(false); }
  }, []);

  const initialise = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadProfile();
      setUser(data.user);
      setProfile(data.profile);
      setForm(profileToForm(data.profile));
      setNewEmail("");
      setAvatarFile(null);
      setRemoveAvatar(false);
      getMfaStatus().then(setMfa).catch(() => setMfa(null));
      refreshSessions();
    } catch (err) {
      setError(err.message || "Unable to load the administrator profile.");
    } finally {
      setLoading(false);
    }
  }, [refreshSessions]);

  useEffect(() => { initialise(); }, [initialise]);

  useEffect(() => {
    if (!avatarFile) { setAvatarPreview(""); return; }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  function update(key, value) {
    setForm(previous => ({ ...previous, [key]: value }));
  }

  function changePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 2 * 1024 * 1024) {
      showSuccess("Choose a JPG, PNG or WebP image up to 2 MB.", "error");
      return;
    }
    setAvatarFile(file);
    setRemoveAvatar(false);
  }

  const dirty = profile && (JSON.stringify(form) !== JSON.stringify(profileToForm(profile)) ||
    Boolean(avatarFile) || removeAvatar);

  async function handleSave(event) {
    event?.preventDefault();
    if (busy || !profile || !dirty) return;
    setBusy("save");
    try {
      const saved = await saveProfile({
        user, form, oldAvatar: profile.avatar_url || "", avatarFile, removeAvatar,
      });
      const merged = { ...profile, ...saved };
      setProfile(merged);
      setForm(profileToForm(merged));
      setAvatarFile(null);
      setRemoveAvatar(false);
      showSuccess("Profile Updated Successfully!", "update");
    } catch (err) {
      showSuccess(err.message || "Profile update failed.", "error");
    } finally { setBusy(""); }
  }

  function cancelChanges() {
    if (!profile || busy) return;
    setForm(profileToForm(profile));
    setAvatarFile(null);
    setRemoveAvatar(false);
  }

  function visitSection(id) {
    setSelected(id);
    document.getElementById("rdp-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeSecurity() {
    setSecurityPanel("");
    setPassword("");
    setConfirmation("");
    setCode("");
    setCodeSent(false);
    setNewEmail("");
  }

  async function emailChange(event) {
    event.preventDefault();
    if (busy) return;
    if (newEmail.trim().toLowerCase() === user.email?.toLowerCase()) {
      showSuccess("Enter a different email address.", "error");
      return;
    }
    setBusy("email");
    try {
      await requestEmailChange(newEmail);
      closeSecurity();
      showSuccess("Email change requested. Follow the confirmation instructions from Supabase.", "save");
    } catch (err) {
      showSuccess(err.message || "Email change request failed.", "error");
    } finally { setBusy(""); }
  }

  async function passwordCode() {
    if (busy) return;
    setBusy("code");
    try {
      await sendPasswordCode();
      setCodeSent(true);
      showSuccess("Verification code requested. Check your email or phone.", "save");
    } catch (err) {
      showSuccess(err.message || "Unable to request a verification code.", "error");
    } finally { setBusy(""); }
  }

  async function passwordChange(event) {
    event.preventDefault();
    if (busy) return;
    setBusy("password");
    try {
      await changePassword(password, confirmation, code);
      closeSecurity();
      showSuccess("Password Updated Successfully!", "update");
    } catch (err) {
      showSuccess(err.message || "Password update failed.", "error");
    } finally { setBusy(""); }
  }

  async function doSignOut() {
    if (busy || !confirmScope) return;
    const scope = confirmScope;
    setBusy("logout");
    try {
      await signOutProfile(scope);
      setConfirmScope("");
      if (scope === "others") {
        await refreshSessions();
        showSuccess("Other Sessions Signed Out Successfully!", "save");
      } else {
        navigate("/", { replace: true });
      }
    } catch (err) {
      setConfirmScope("");
      showSuccess(err.message || "Unable to sign out.", "error");
    } finally { setBusy(""); }
  }

  const avatar = avatarPreview || (removeAvatar ? "" : form.avatar_url);
  const name = form.full_name.trim() || "Administrator";
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  const role = profile?.role || "Administrator";

  return (
    <>
      <Topbar />
      <Sidebar />

      <main className="main-content">
        <div className="rdp-page" aria-busy={loading}>
          <header className="rdp-header">
            <div><h1>My Profile</h1><p>Manage your personal information and account settings.</p></div>
          </header>

          {loading ? <div className="rdp-card rdp-state">Loading your profile...</div>
            : error ? <div className="rdp-card rdp-state"><p role="alert">{error}</p>
              <button className="rdp-btn" onClick={initialise}><RefreshCw size={16}/> Try Again</button>
            </div>
            : profile && (
              <div className="rdp-layout" inert={!!busy}>
                <aside className="rdp-card rdp-summary">
                  <div className="rdp-avatar-block">
                    <div className="rdp-avatar-frame">
                      {avatar
                        ? <img key={avatar} className="rdp-avatar" src={avatar} alt="Profile photo"
                            onError={event => { event.currentTarget.style.display = "none"; }}/>
                        : <div className="rdp-avatar">{initials}</div>}
                      {avatar && <span className="rdp-avatar-fallback" aria-hidden="true">{initials}</span>}
                      <button type="button" className="rdp-camera" onClick={() => fileInput.current?.click()}
                        disabled={!!busy} aria-label="Change profile photo"><Camera size={19}/></button>
                    </div>
                    <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={changePhoto}/>
                    <h2>{name}</h2>
                    <span className="rdp-role"><ShieldCheck size={15}/>{role}</span>
                    <span className="rdp-active"><i/> Signed in</span>
                    <div className="rdp-photo-actions">
                      <button type="button" className="rdp-text-btn" disabled={!!busy} onClick={() => fileInput.current?.click()}>Change photo</button>
                      {avatar && <button type="button" className="rdp-text-btn rdp-red" disabled={!!busy}
                        onClick={() => { setAvatarFile(null); setRemoveAvatar(true); }}><Trash2 size={14}/> Remove</button>}
                    </div>
                    <small>JPG, PNG or WebP · up to 2 MB<br/>Avatar visible to anyone with its URL.</small>
                  </div>
                  <nav className="rdp-menu" aria-label="Profile sections">
                    {SECTIONS.map(({id,title,icon:Icon}) => (
                      <button type="button" key={id} className={selected === id ? "active" : ""}
                        onClick={() => visitSection(id)}>
                        <Icon size={20}/><span>{title}</span><ChevronRight size={16}/>
                      </button>
                    ))}
                  </nav>
                  <button type="button" className="rdp-btn rdp-danger rdp-aside-logout"
                    disabled={!!busy} onClick={() => setConfirmScope("local")}><LogOut size={19}/> Sign Out</button>
                </aside>

                <div className="rdp-content">
                  <Section id="personal" title="Personal Information" icon={UserRound}>
                    <form className="rdp-form" onSubmit={handleSave}>
                      <Field icon={UserRound} label="Full Name" value={form.full_name} required onChange={e => update("full_name", e.target.value)}/>
                      <Field icon={UserRound} label="Display Name" value={form.displayName} onChange={e => update("displayName", e.target.value)}/>
                      <div className="rdp-email-field">
                        <Field icon={Mail} label="Login Email Address" type="email" value={user?.email} readOnly/>
                        <button type="button" className="rdp-text-btn" onClick={() => {
                          closeSecurity(); setSecurityPanel("email"); visitSection("security");
                        }}>Change email <ChevronRight size={13}/></button>
                      </div>
                      <Field icon={Phone} label="Contact Mobile Number" type="tel" maxLength={20} value={form.mobile}
                        onChange={e => update("mobile", e.target.value)}/>
                      <Field icon={BriefcaseBusiness} label="Designation" value={form.designation} onChange={e => update("designation", e.target.value)}/>
                      <label className="rdp-field"><span>Address</span>
                        <div className="rdp-input-wrap"><MapPin size={18}/>
                          <textarea maxLength={500} rows={2} value={form.address || ""} onChange={e => update("address", e.target.value)}/>
                        </div>
                      </label>
                    </form>
                    <p className="rdp-note">Account role: {role} · Permissions cannot be changed here.</p>
                  </Section>

                  <div className="rdp-card-grid">
                    <div className="rdp-card-column">
                      <Section id="security" icon={LockKeyhole} title="Account Security">
                        <Row icon={KeyRound} title="Change Password" description="Verify your identity to update your password.">
                          <button className="rdp-arrow" aria-label="Change password" onClick={() => {
                            if (securityPanel === "password") closeSecurity();
                            else { closeSecurity(); setSecurityPanel("password"); }
                          }}><ChevronRight size={19}/></button>
                        </Row>
                        <Row icon={ShieldCheck} title="Two-Factor Authentication" description={mfa === true
                          ? "Verified authenticator factor detected."
                          : mfa === false ? "Not enrolled. Requires secure login integration."
                            : "Authenticator status unavailable."}>
                          <button className="rdp-arrow" aria-label="View two-factor authentication information" onClick={() => {
                            if (securityPanel === "mfa") closeSecurity();
                            else { closeSecurity(); setSecurityPanel("mfa"); }
                          }}><ChevronRight size={19}/></button>
                        </Row>
                        <Row icon={Monitor} title="Manage Sessions" description="Review sessions and sign out remotely.">
                          <button className="rdp-arrow" aria-label="Manage sessions" onClick={() => visitSection("activity")}><ChevronRight size={19}/></button>
                        </Row>

                        {securityPanel === "email" && (
                          <form className="rdp-security-form" onSubmit={emailChange}>
                            <h3>Change login email</h3>
                            <Field icon={Mail} label="New email address" type="email" value={newEmail} maxLength={254}
                              required onChange={e => setNewEmail(e.target.value)}/>
                            <p className="rdp-note">Keep access to your existing email while confirmation is pending.</p>
                            <div className="rdp-inline-actions">
                              <button type="button" className="rdp-btn" disabled={!!busy} onClick={closeSecurity}>Cancel</button>
                              <button type="submit" className="rdp-btn rdp-gold" disabled={!!busy}>Request Change</button>
                            </div>
                          </form>
                        )}
                        {securityPanel === "password" && (
                          <form className="rdp-security-form" onSubmit={passwordChange}>
                            <h3>Change password</h3>
                            <label className="rdp-field"><span>New password</span>
                              <div className="rdp-input-wrap"><KeyRound size={16}/><input type="password" autoComplete="new-password" minLength={12}
                                required value={password} onChange={e => setPassword(e.target.value)} /></div>
                            </label>
                            <label className="rdp-field"><span>Confirm password</span>
                              <div className="rdp-input-wrap"><KeyRound size={16}/><input type="password" autoComplete="new-password" minLength={12}
                                required value={confirmation} onChange={e => setConfirmation(e.target.value)}/></div>
                            </label>
                            <button type="button" className="rdp-btn" disabled={!!busy} onClick={passwordCode}>
                              <Mail size={16}/>{codeSent ? "Resend Verification Code" : "Send Verification Code"}
                            </button>
                            <Field icon={ShieldCheck} label="Verification code" maxLength={10} value={code}
                              required onChange={e => setCode(e.target.value.replace(/[^0-9]/g,""))}/>
                            <div className="rdp-inline-actions">
                              <button type="button" className="rdp-btn" disabled={!!busy} onClick={closeSecurity}>Cancel</button>
                              <button type="submit" className="rdp-btn rdp-gold" disabled={!!busy || !codeSent}>Update Password</button>
                            </div>
                          </form>
                        )}
                        {securityPanel === "mfa" && <div className="rdp-security-form">
                          <h3>Authenticator setup</h3>
                          <p className="rdp-note">Turning on MFA securely requires a verification step in Login/App and MFA enforcement on the protected database and API operations. This version only displays your current enrollment status; it does not enroll or remove factors.</p>
                          <button type="button" className="rdp-btn" onClick={closeSecurity}>Close</button>
                        </div>}
                      </Section>

                      <Section id="activity" icon={Monitor} title="Login Activity" action={
                        <button className="rdp-arrow" title="Refresh sessions" aria-label="Refresh sessions"
                          onClick={refreshSessions} disabled={sessionLoading}><RefreshCw size={17}/></button>
                      }>
                        <Row icon={Clock} title="Last login" description={prettyDate(user?.last_sign_in_at, form)}/>
                        <Row icon={UserRound} title="Last profile update" description={prettyDate(profile.rd_profile_updated_at, form)}/>
                        <div className="rdp-session-list">
                          {sessionLoading ? <p className="rdp-note">Loading sessions...</p>
                          : sessionError ? <p className="rdp-note rdp-red">{sessionError}</p>
                          : sessions.length === 0 ? <p className="rdp-note">No recorded sessions available.</p>
                          : sessions.map(session => {
                            const label = deviceLabel(session.user_agent);
                            const Icon = /Android|mobile/i.test(label) ? Smartphone : Monitor;
                            return <Row key={session.session_id} icon={Icon} title={label}
                              description={"Recorded " + prettyDate(session.updated_at || session.created_at, form)}>
                              {session.current_session && <span className="rdp-session-badge">Current Session</span>}
                            </Row>;
                          })}
                        </div>
                        <div className="rdp-inline-actions">
                          <button className="rdp-btn" disabled={!!busy} onClick={() => setConfirmScope("others")}>Sign Out Others</button>
                          <button className="rdp-btn rdp-danger" disabled={!!busy} onClick={() => setConfirmScope("global")}>Sign Out All</button>
                        </div>
                        <p className="rdp-note">Recorded sessions may include inactive browsers. Signed-out devices can retain access until their access token expires.</p>
                      </Section>
                    </div>
                    <div className="rdp-card-column">
                      <Section id="notifications" icon={Bell} title="Notification Preferences">
                        {[
                          ["booking", ClipboardList, "Plot Bookings", "Push alerts for new plot booking requests."],
                          ["site_visit", MapPin, "Site Visits", "Push alerts for new site visit requests."],
                          ["enquiry", MessageSquare, "Customer Enquiries", "Push alerts for new customer enquiries."],
                          ["pushEnabled", Smartphone, "Push Notifications", "Master switch for customer request push alerts."],
                        ].map(([key, Icon, title, description]) => (
                          <Row key={key} icon={Icon} title={title} description={description}>
                            <Toggle label={title} checked={!!form[key]} onChange={value => update(key, value)}/>
                          </Row>
                        ))}
                        <div className="rdp-push-register">
                          <strong>Register this browser</strong>
                          <EnablePushNotifications />
                        </div>
                        <p className="rdp-note">Push preferences apply after the updated sender is deployed. Notification history is retained.</p>
                      </Section>

                      <Section id="preferences" icon={Settings} title="Account Preferences">
                        <Row icon={Globe2} title="Time Zone">
                          <select className="rdp-select" value={form.timezone} onChange={e => update("timezone", e.target.value)}>
                            <option value="Asia/Kolkata">Asia/Kolkata (IST)</option><option value="UTC">UTC</option>
                          </select>
                        </Row>
                        <Row icon={CalendarDays} title="Date Format">
                          <select className="rdp-select" value={form.dateFormat} onChange={e => update("dateFormat", e.target.value)}>
                            <option>DD/MM/YYYY</option><option>DD MMM YYYY</option><option>YYYY-MM-DD</option>
                          </select>
                        </Row>
                        <Row icon={Settings} title="Appearance" description="R Dream navy and gold">
                          <span className="rdp-fixed-value">Dark</span>
                        </Row>
                        <Row icon={Clock} title="Date preview" description={prettyDate(new Date().toISOString(), form)}/>
                        <button className="rdp-text-btn" type="button" onClick={() => navigate("/settings")}>Open CRM Settings <ChevronRight size={16}/></button>
                        <p className="rdp-note">These date and time settings apply to My Profile only.</p>
                      </Section>
                    </div>
                  </div>

                  <footer className={"rdp-footer" + (dirty ? " is-dirty" : "")}>
                    {dirty ? <span className="rdp-unsaved">Unsaved changes</span> : <span className="rdp-saved"><Check size={15}/> No unsaved changes</span>}
                    <div className="rdp-inline-actions">
                      <button className="rdp-btn" disabled={!dirty || !!busy} onClick={cancelChanges}>Cancel</button>
                      <button className="rdp-btn rdp-gold" disabled={!dirty || !!busy} onClick={handleSave}><Save size={18}/>{busy === "save" ? "Saving..." : "Save Changes"}</button>
                    </div>
                  </footer>
                </div>
              </div>
            )}
        </div>
      </main>

      {confirmScope && <ConfirmDialog busy={busy === "logout"}
        title={confirmScope === "global" ? "Sign Out of All Devices?" : confirmScope === "others" ? "Sign Out Other Devices?" : "Sign Out?"}
        description={confirmScope === "global" ? "Your current session and all other sessions will be signed out."
          : confirmScope === "others" ? "Other sessions will be signed out. You will remain signed in here."
          : "You will be signed out of this browser. Your other sessions will remain signed in."}
        onCancel={() => setConfirmScope("")} onConfirm={doSignOut}/>}
    </>
  );
}

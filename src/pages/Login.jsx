import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Mail, LockKeyhole, Eye, EyeOff, LogIn, ShieldCheck,
  House, Handshake, ArrowLeft, KeyRound,
} from "lucide-react";

import { supabase } from "../services/supabase";
import "./Login.css";

const REMEMBER_EMAIL_KEY = "rdream-admin-remembered-email";

function getRememberedEmail() {
  try {
    return localStorage.getItem(REMEMBER_EMAIL_KEY) || "";
  } catch {
    return "";
  }
}

function rememberEmail(email, remember) {
  try {
    if (remember) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
    else localStorage.removeItem(REMEMBER_EMAIL_KEY);
  } catch {
    // The login still works if browser storage is unavailable.
  }
}

function LoginLayout({ title, subtitle, children }) {
  return (
    <main className="rd-login-page">
      <div className="rd-login-overlay" aria-hidden="true" />
      <section className="rd-login-branding">
        <div className="rd-login-brand">
          <div className="rd-login-roof" aria-hidden="true">
            <span className="rd-login-roof-shape" />
            <span className="rd-login-window">
              <i /><i /><i /><i />
            </span>
          </div>
          <div className="rd-login-brand-name">R DREAM</div>
          <div className="rd-login-brand-subtitle">INFRA DEVELOPERS</div>
          <div className="rd-login-brand-tagline">
            <span /> BUILDING DREAMS, CREATING REALITY <span />
          </div>
        </div>

        <div className="rd-login-commitment">
          <p className="rd-login-script">
            Your <em>Dream</em> Property
          </p>
          <p className="rd-login-commitment-line">
            <span /> OUR COMMITMENT <span />
          </p>
          <div className="rd-login-benefits">
            <div><ShieldCheck /><span>Trusted &amp;<br /> Transparent</span></div>
            <div><House /><span>Prime<br /> Locations</span></div>
            <div><Handshake /><span>Long-Term<br /> Value</span></div>
          </div>
        </div>
      </section>

      <section className="rd-login-panel" aria-labelledby="rd-login-title">
        <div className="rd-login-panel-inner">
          <header className="rd-login-heading">
            <h1 id="rd-login-title">{title}</h1>
            <div className="rd-login-heading-sub">
              <span /> <p>{subtitle}</p> <span />
            </div>
          </header>
          {children}
          <footer className="rd-login-security">
            <ShieldCheck size={24} aria-hidden="true" />
            <span>Authorized administrators and employees only</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

function Notice({ error, message }) {
  if (!error && !message) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={`rd-login-notice ${error ? "rd-login-error" : "rd-login-success"}`}
    >
      {error || message}
    </p>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(getRememberedEmail);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(() => Boolean(getRememberedEmail()));
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function switchMode(forgot) {
    setForgotMode(forgot);
    setPassword("");
    setShowPassword(false);
    setError("");
    setMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setMessage("");
    const cleanEmail = email.trim();

    if (!cleanEmail || (!forgotMode && !password)) {
      setError("Please enter your email and password.");
      return;
    }
    setBusy(true);

    try {
      if (forgotMode) {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          cleanEmail,
          { redirectTo: new URL("/reset-password", window.location.origin).href }
        );
        if (resetError) throw resetError;
        setMessage("If an account exists, a password reset link has been sent to your email.");
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (signInError) throw signInError;

      // Verify access on the server, not from editable user metadata.
      const { data: access, error: accessError } = await supabase.rpc(
        "rd_get_my_access"
      );

      if (accessError || access?.authorized !== true || access?.status !== "Active") {
        await supabase.auth.signOut({ scope: "local" });
        setError("Account access is unavailable. Contact your administrator.");
        return;
      }

      // Keep staff access locked until route and backend tests are complete.
      if (access.is_owner !== true) {
        await supabase.auth.signOut({ scope: "local" });
        setError("Employee login is not enabled yet. Contact your administrator.");
        return;
      }

      rememberEmail(cleanEmail, remember);
      setPassword("");
      navigate("/dashboard", { replace: true });
    } catch {
      setError(
        forgotMode
          ? "Unable to send the reset link. Please try again."
          : "Unable to sign in. Check your email and password and try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoginLayout
      title={forgotMode ? <>Reset <em>Password</em></> : <>Welcome <em>Back!</em></>}
      subtitle={forgotMode ? "Request a secure reset link" : "Sign in to your R Dream account"}
    >
      <form className="rd-login-form" onSubmit={handleSubmit}>
        <label className="rd-login-field">
          <span className="rd-login-sr-only">Email address</span>
          <Mail size={25} aria-hidden="true" />
          <input
            type="email"
            placeholder="Email Address"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            disabled={busy}
          />
        </label>

        {!forgotMode && (
          <>
            <div className="rd-login-field">
              <label htmlFor="rd-login-password" className="rd-login-sr-only">Password</label>
              <LockKeyhole size={25} aria-hidden="true" />
              <input
                id="rd-login-password"
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                disabled={busy}
              />
              <button
                type="button"
                className="rd-login-eye"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <Eye size={22} /> : <EyeOff size={22} />}
              </button>
            </div>

            <div className="rd-login-options">
              <label className="rd-login-remember">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setRemember(checked);
                    if (!checked) rememberEmail("", false);
                  }}
                />
                Remember email
              </label>
              <button
                type="button"
                className="rd-login-link"
                disabled={busy}
                onClick={() => switchMode(true)}
              >
                Forgot Password?
              </button>
            </div>
          </>
        )}

        <Notice error={error} message={message} />
        <button className="rd-login-submit" type="submit" disabled={busy}>
          {forgotMode ? <Mail size={23} /> : <LogIn size={25} />}
          {busy
            ? (forgotMode ? "Sending..." : "Signing in...")
            : (forgotMode ? "Send Reset Link" : "Login")}
        </button>

        {forgotMode && (
          <button
            type="button"
            className="rd-login-back rd-login-link"
            onClick={() => switchMode(false)}
            disabled={busy}
          >
            <ArrowLeft size={17} /> Back to login
          </button>
        )}
      </form>
    </LoginLayout>
  );
}

// Public route: /reset-password (add this route in App.jsx).
// The recovery link must establish a valid Supabase user session.
export function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [valid, setValid] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    supabase.auth.getUser()
      .then(({ data, error: userError }) => {
        if (active) setValid(!userError && Boolean(data.user));
      })
      .catch(() => {
        if (active) setValid(false);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, []);

  async function updatePassword(event) {
    event.preventDefault();
    if (!valid || busy) return;
    setError("");
    setMessage("");
    if (password.length < 8) {
      setError("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPassword("");
      setConfirm("");
      setValid(false);
      setMessage("Password updated successfully.");
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (!signOutError) navigate("/", { replace: true });
      else setError("Password saved, but sign-out failed. Please sign out manually.");
    } catch {
      setError("Unable to update your password. Request a new reset link and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoginLayout title={<>New <em>Password</em></>} subtitle="Secure your R Dream account">
      {!ready ? (
        <p className="rd-login-notice" role="status">Checking your recovery link...</p>
      ) : !valid ? (
        <>
          <Notice
            error={error || (!message ? "This recovery link is invalid or expired." : "")}
            message={message}
          />
          <button className="rd-login-submit" type="button" onClick={() => navigate("/", { replace: true })}>
            <ArrowLeft size={20} /> Back to login
          </button>
        </>
      ) : (
        <form className="rd-login-form" onSubmit={updatePassword}>
          <label className="rd-login-field">
            <span className="rd-login-sr-only">New password</span>
            <KeyRound size={23} />
            <input
              type="password"
              placeholder="New Password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
              disabled={busy}
            />
          </label>
          <label className="rd-login-field">
            <span className="rd-login-sr-only">Confirm new password</span>
            <LockKeyhole size={23} />
            <input
              type="password"
              placeholder="Confirm Password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              minLength={8}
              required
              disabled={busy}
            />
          </label>
          <Notice error={error} message={message} />
          <button type="submit" className="rd-login-submit" disabled={busy}>
            <KeyRound size={23} /> {busy ? "Saving..." : "Update Password"}
          </button>
        </form>
      )}
    </LoginLayout>
  );
}

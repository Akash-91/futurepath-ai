'use client';

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const normalizedUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedUsername.length < 3 || normalizedUsername.length > 80) {
      setError("Username must contain between 3 and 80 characters.");
      return;
    }
    if (password.length < 10 || password.length > 128) {
      setError("Password must contain between 10 and 128 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await apiFetch("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          username: normalizedUsername,
          email: normalizedEmail,
          password,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = data.detail;
        throw new Error(
          typeof detail === "string"
            ? detail
            : "Unable to create your account. Check your details and try again.",
        );
      }

      // The API sets the HttpOnly session cookie; JavaScript never reads the JWT.
      router.push("/welcome");
    } catch (registrationError) {
      setError(
        registrationError instanceof Error
          ? registrationError.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="visual-panel" aria-label="FuturePath AI introduction">
        <div className="visual-top">
          <Link className="brand" href="/" aria-label="FuturePath AI home">
            <span className="brand-mark"><span /></span>
            <span>futurepath<span className="brand-ai">.ai</span></span>
          </Link>
          <span className="secure-label"><span className="secure-dot" /> YOUR NEXT CHAPTER</span>
        </div>

        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> CAREER CLARITY, REIMAGINED</div>
          <h1>Make your next<br />move with <em>clarity.</em></h1>
          <p className="hero-description">
            Build a clearer picture of your experience, strengths, and the career
            direction you want to take.
          </p>
          <div className="insight-card">
            <div className="insight-heading">
              <span className="insight-icon">✳</span>
              <span>YOUR CAREER, IN FOCUS</span>
              <span className="live-pill">YOUR JOURNEY</span>
            </div>
            <div className="insight-main">
              <div>
                <span className="small-label">FIRST STEP</span>
                <strong>Start with your story</strong>
                <span className="insight-sub">Your experience is the foundation.</span>
              </div>
              <div className="progress-ring"><span>01</span></div>
            </div>
            <div className="skill-bars" aria-hidden="true">
              {Array.from({ length: 12 }, (_, index) => (
                <span key={index} className={`bar bar-${[
                  "one", "two", "three", "four", "five", "six",
                  "seven", "eight", "nine", "ten", "eleven", "twelve",
                ][index]}`} />
              ))}
            </div>
          </div>
        </div>
        <div className="visual-footer">
          <span>MAKE YOUR NEXT MOVE COUNT.</span>
          <span>01 — YOUR JOURNEY STARTS HERE</span>
        </div>
      </section>

      <section className="form-panel">
        <div className="mobile-brand">
          <span className="brand-mark"><span /></span>
          <span>futurepath<span className="brand-ai">.ai</span></span>
        </div>
        <div className="form-wrap">
          <div className="form-kicker">GET STARTED</div>
          <h2>Create your<br /><span>future path.</span></h2>
          <p className="form-intro">Create an account and take your next career step.</p>

          <div className="separator">
            <span />
            <span className="separator-text">CREATE YOUR ACCOUNT</span>
            <span />
          </div>

          <form onSubmit={handleRegister} className="login-form">
            <label htmlFor="register-username">Username</label>
            <div className="input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
              </svg>
              <input
                id="register-username"
                name="username"
                autoComplete="username"
                minLength={3}
                maxLength={80}
                placeholder="Choose a username"
                value={username}
                onChange={event => setUsername(event.target.value)}
                required
              />
            </div>

            <label htmlFor="register-email" style={{ marginTop: 18 }}>Email address</label>
            <div className="input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m3 7 9 6 9-6" />
              </svg>
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={event => setEmail(event.target.value)}
                required
              />
            </div>

            <label htmlFor="register-password" style={{ marginTop: 18 }}>Password</label>
            <div className="input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input
                id="register-password"
                name="new-password"
                autoComplete="new-password"
                type={showPassword ? "text" : "password"}
                minLength={10}
                maxLength={128}
                placeholder="At least 10 characters"
                value={password}
                onChange={event => setPassword(event.target.value)}
                required
              />
              <button
                className="show-password"
                type="button"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            <label htmlFor="register-confirm-password" style={{ marginTop: 18 }}>Confirm password</label>
            <div className="input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input
                id="register-confirm-password"
                name="confirm-password"
                autoComplete="new-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password again"
                value={confirmPassword}
                onChange={event => setConfirmPassword(event.target.value)}
                required
              />
            </div>

            {error && <p className="error-message" role="alert">{error}</p>}
            <button className="submit-button" type="submit" disabled={busy}>
              <span>{busy ? "Creating account…" : "Create account"}</span>
              {!busy && <span className="submit-arrow">→</span>}
            </button>
          </form>

          <p className="signup-prompt">
            Already have an account? <Link href="/">Sign in <span>↗</span></Link>
          </p>
        </div>
        <footer className="form-footer">
          <span>© 2026 FUTUREPATH AI</span>
          <div><a href="#privacy">PRIVACY</a><span className="footer-dot">·</span><a href="#terms">TERMS</a></div>
        </footer>
      </section>
    </main>
  );
}

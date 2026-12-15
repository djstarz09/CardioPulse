
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase, supabaseConfigured } from "../lib/supabase";

export default function Auth({ mode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const navigate = useNavigate();
  const signup = mode === "signup";

  async function submit(e) {
    e.preventDefault();
    setMessage("");

    if (!supabaseConfigured) {
      setMessage(
        "Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment file first."
      );
      return;
    }

    setBusy(true);

    try {
      const result = signup
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });

      if (result.error) {
        setMessage(result.error.message);
      } else if (signup) {
        setMessage(
          "Account created. Check your email if email confirmation is enabled."
        );
      } else {
        navigate("/profile");
      }
    } catch (error) {
      setMessage(error.message || "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-container">
        <div className="page-heading auth-heading">
          <span className="eyebrow">CardioPulse account</span>

          <h1>{signup ? "Create your account" : "Sign in"}</h1>

          <p>
            {signup
              ? "Sign up to save your assessment history."
              : "Sign in to view your saved assessments."}
          </p>
        </div>

        <form className="form-card auth-card" onSubmit={submit}>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </label>

          <label className="field">
            <span>Password (at least 6 characters)</span>
            <input
              type="password"
              minLength="6"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={signup ? "new-password" : "current-password"}
            />
          </label>

          <button
            className="button button-primary full"
            disabled={busy}
            type="submit"
          >
            {busy
              ? "Please wait..."
              : signup
                ? "Create account"
                : "Sign in"}
          </button>

          {message && (
            <p className="small-note" role="status">
              {message}
            </p>
          )}

          <p className="small-note">
            {signup ? "Already registered? " : "New to CardioPulse? "}
            <Link
              className="text-link"
              to={signup ? "/login" : "/signup"}
            >
              {signup ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </form>
      </div>
    </section>
  );
}

"use client";
import { useEffect, useState } from "react";
import type { PublicUser } from "@/lib/auth";

export function AuthModal({
  open,
  initialMode = "login",
  hasPendingDraft,
  onClose,
  onSuccess,
}: {
  open: boolean;
  initialMode?: "login" | "register";
  hasPendingDraft?: boolean;
  onClose: () => void;
  onSuccess: (user: PublicUser) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError("");
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "register" ? { name, email, password } : { email, password }),
      });
      const data = await response.json() as { user?: PublicUser; error?: string };
      if (!response.ok || !data.user) throw new Error(data.error ?? "Authentication failed.");
      setPassword("");
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete request.");
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="auth-backdrop" role="dialog" aria-modal="true" aria-label={mode === "register" ? "Create account" : "Log in"} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="auth-modal">
      <div className="auth-head">
        <h2>{mode === "register" ? "Create your account" : "Log in to continue"}</h2>
        <button type="button" className="auth-close" aria-label="Close login dialog" onClick={onClose}>×</button>
      </div>
      {/* {hasPendingDraft && <p className="auth-draft-note">Your prompt and attached image are saved and will return to the request box right after you sign in.</p>} */}
      <div className="auth-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>Log in</button>
        <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>Register</button>
      </div>
      <form className="auth-form" onSubmit={(e) => void submit(e)}>
        {mode === "register" && <label>Name<input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" required /></label>}
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required autoFocus /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "register" ? "At least 6 characters" : "Your password"} autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={mode === "register" ? 6 : 1} /></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button type="submit" className="button-primary auth-submit" disabled={submitting}>{submitting ? "Please wait…" : mode === "register" ? "Create account" : "Log in"}</button>
      </form>
    </div>
  </div>;
}

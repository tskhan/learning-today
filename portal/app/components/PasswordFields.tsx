"use client";
import { useEffect, useRef, useState } from "react";
import { MIN_ALLOWED_LENGTH, passwordRules, passwordStrength } from "@/lib/password";

const LABEL = { empty: "", weak: "Weak", average: "Average", strong: "Strong" } as const;
const WIDTH = { empty: "0%", weak: "33%", average: "66%", strong: "100%" } as const;

/**
 * A new password and its confirmation, with a strength bar and a checklist that update as the
 * member types. The strength is advice, not a rule: any password of 8 characters or more is
 * accepted. Only a mismatch between the two boxes holds the form back (and the server checks again).
 */
export function PasswordFields({ label = "Password", confirmLabel = "Confirm password" }: { label?: string; confirmLabel?: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const confirmRef = useRef<HTMLInputElement>(null);
  const strength = passwordStrength(password);
  const rules = passwordRules(password);
  const mismatch = confirm.length > 0 && confirm !== password;

  useEffect(() => {
    confirmRef.current?.setCustomValidity(mismatch ? "The two passwords don't match." : "");
  }, [mismatch]);

  return (
    <>
      <div className="form-row">
        <label htmlFor="password">{label}</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_ALLOWED_LENGTH}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby="password-strength password-rules"
        />
        <div className="strength" data-level={strength} aria-hidden="true">
          <span style={{ inlineSize: WIDTH[strength] }} />
        </div>
        <p id="password-strength" className="strength-text" aria-live="polite">
          {strength === "empty"
            ? `At least ${MIN_ALLOWED_LENGTH} characters. A strong password keeps your account safer:`
            : <>Strength: <b>{LABEL[strength]}</b>{strength === "strong" ? "" : ". Stronger is safer, but it's up to you."}</>}
        </p>
        <ul id="password-rules" className="pw-rules">
          {rules.map((r) => (
            <li key={r.key} className={r.met ? "met" : undefined}>
              <span aria-hidden="true">{r.met ? "✓" : "○"}</span> {r.label}
              <span className="sr-only">{r.met ? " (done)" : " (not yet)"}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="form-row">
        <label htmlFor="confirm">{confirmLabel}</label>
        <input
          ref={confirmRef}
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-describedby="confirm-note"
        />
        <span id="confirm-note" className={mismatch ? "hint error-text" : "hint"} aria-live="polite">
          {mismatch ? "The two passwords don't match." : confirm && confirm === password ? "✓ The passwords match." : "Type it again, to be sure there's no typo."}
        </span>
      </div>
    </>
  );
}

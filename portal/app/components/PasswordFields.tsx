"use client";
import { useEffect, useRef, useState } from "react";
import { passwordRules, passwordStrength, STRONG_PASSWORD_ERROR } from "@/lib/password";

const LABEL = { empty: "", weak: "Weak", average: "Average", strong: "Strong" } as const;
const WIDTH = { empty: "0%", weak: "33%", average: "66%", strong: "100%" } as const;

/**
 * A new password and its confirmation, with a strength bar and a checklist that update as the
 * member types. Only a strong password can be submitted: until then (or while the two differ) the
 * browser holds the form back with a message, and the server checks again (lib/password.ts).
 */
export function PasswordFields({ label = "Password", confirmLabel = "Confirm password" }: { label?: string; confirmLabel?: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const strength = passwordStrength(password);
  const rules = passwordRules(password);
  const mismatch = confirm.length > 0 && confirm !== password;

  useEffect(() => {
    passwordRef.current?.setCustomValidity(strength === "strong" || strength === "empty" ? "" : STRONG_PASSWORD_ERROR);
    confirmRef.current?.setCustomValidity(mismatch ? "The two passwords don't match." : "");
  }, [strength, mismatch]);

  return (
    <>
      <div className="form-row">
        <label htmlFor="password">{label}</label>
        <input
          ref={passwordRef}
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby="password-strength password-rules"
        />
        <div className="strength" data-level={strength} aria-hidden="true">
          <span style={{ inlineSize: WIDTH[strength] }} />
        </div>
        <p id="password-strength" className="strength-text" aria-live="polite">
          {strength === "empty" ? "Use a strong password." : <>Strength: <b>{LABEL[strength]}</b>{strength === "strong" ? "" : ". Only a strong password is accepted."}</>}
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

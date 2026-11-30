/**
 * What counts as a strong password, shared by the strength bar in the browser and the server's
 * check when joining or setting a new password, so the two always agree. Only "strong" is accepted.
 */
export const MIN_PASSWORD_LENGTH = 10;

/** Words that make a password easy to guess, whatever else it has. */
const COMMON = ["password", "passw0rd", "qwerty", "123456", "abc123", "letmein", "welcome", "iloveyou", "admin", "batch91", "piaic", "learning"];

export interface PasswordRule {
  key: string;
  label: string;
  met: boolean;
}

export function passwordRules(password: string): PasswordRule[] {
  const lower = password.toLowerCase();
  return [
    { key: "length", label: `At least ${MIN_PASSWORD_LENGTH} characters`, met: [...password].length >= MIN_PASSWORD_LENGTH },
    { key: "lower", label: "A lowercase letter", met: /\p{Ll}/u.test(password) },
    { key: "upper", label: "An uppercase letter", met: /\p{Lu}/u.test(password) },
    { key: "number", label: "A number", met: /\p{N}/u.test(password) },
    { key: "symbol", label: "A symbol, like ! @ # - or a space", met: /[^\p{L}\p{N}]/u.test(password) },
    {
      key: "common",
      label: "No common words like \"password\", and no long repeats like \"aaaa\" or \"1234\"",
      met: password.length > 0 && !COMMON.some((w) => lower.includes(w)) && !/(.)\1{3}/u.test(password) && !hasRun(lower, 4),
    },
  ];
}

/** True when the text has `n` characters in a row going up or down by one, like "1234" or "dcba". */
function hasRun(text: string, n: number): boolean {
  let up = 1;
  let down = 1;
  for (let i = 1; i < text.length; i++) {
    const d = text.charCodeAt(i) - text.charCodeAt(i - 1);
    up = d === 1 ? up + 1 : 1;
    down = d === -1 ? down + 1 : 1;
    if (up >= n || down >= n) return true;
  }
  return false;
}

export type PasswordStrength = "empty" | "weak" | "average" | "strong";

/** Strong when every rule is met; average when most are; weak otherwise. */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return "empty";
  const met = passwordRules(password).filter((r) => r.met).length;
  if (met === 6) return "strong";
  return met >= 4 ? "average" : "weak";
}

export const isStrongPassword = (password: string) => passwordStrength(password) === "strong";

export const STRONG_PASSWORD_ERROR =
  `Choose a strong password: at least ${MIN_PASSWORD_LENGTH} characters, with uppercase and lowercase letters, a number and a symbol, and no common words like "password".`;

import { isEmail } from "@/lib/email-address";
import { cleanText, LIMITS } from "@/lib/limits";

/** A field people never see on learning-today.com/contact.html. Only a bot fills it in. */
export const TRAP_FIELD = "leave_empty";

/** The visitor's address goes in Reply-To, so only one plain address is allowed: no lists or display names. */
const isPlainAddress = (value: string) => isEmail(value) && !/[,;:<>()[\]\\"]/.test(value);

export interface ContactMessage { name: string; email: string; body: string }
export type ContactResult =
  | { ok: true; message: ContactMessage }
  | { ok: false; field?: "name" | "email" | "message"; error: string };

const text = (fd: FormData, name: string): string => {
  const value = fd.get(name);
  // Forms send line breaks as CRLF, which would count twice against the length limit.
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : "";
};

/** Checks what the contact form sent. The errors are shown to the visitor beside the field. */
export function readContact(fd: FormData): ContactResult {
  if (text(fd, TRAP_FIELD)) return { ok: false, error: "Your message couldn't be sent. Please reload the page and try again." };
  // One line: the name goes in the email's subject.
  const name = cleanText(text(fd, "name").replace(/\s+/g, " "), LIMITS.name);
  if (!name) return { ok: false, field: "name", error: `Enter your name (up to ${LIMITS.name} characters).` };
  const email = text(fd, "email").trim();
  if (!isPlainAddress(email)) return { ok: false, field: "email", error: "Enter an email address like name@example.com." };
  const body = cleanText(text(fd, "message"), LIMITS.body);
  if (!body) return { ok: false, field: "message", error: "Write a message of up to 5,000 characters." };
  return { ok: true, message: { name, email, body } };
}

/** The email the site's owner gets. Pressing Reply answers the visitor. Plain text, so nothing a visitor types can run or hide. */
export function buildContactEmail({ name, email, body }: ContactMessage, to: string) {
  return {
    from: "Learning Today contact form <no-reply@learning-today.com>",
    to: [to],
    reply_to: [email],
    subject: `Message from ${name} (learning-today.com)`,
    text: `${name} (${email}) wrote through the contact form on learning-today.com:\n\n${body}\n\n--\nPress Reply to answer ${name}. The address was typed by the visitor and hasn't been checked.`,
  };
}

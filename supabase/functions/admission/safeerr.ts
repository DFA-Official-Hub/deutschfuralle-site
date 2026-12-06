// Fixed user-facing messages for the admission function. The browser (and the automation scripts) never see raw database / provider text:
// the real error goes to the function log only, as one JSON line per failure ({"ev":"admission_error",action,code,message}).
// Kept free of Deno / Supabase imports so it can be unit-tested.
export const SAFE = {
  save: "Could not save. Try again.",
  load: "Could not load this. Try again.",
  intake: "Could not save this registration. Try again.",
  details: "Could not sync the registration details. Try again.",
  numbers: "Could not update the numbers. Try again.",
  courses: "Could not sync the courses. Try again.",
  exportUsers: "Could not read the accounts. Try again.",
  exportProfiles: "Could not read the profiles. Try again.",
  sending: "Sending failed. Try again in a minute.",
  doc: "Could not create the document. Try again.",
  admissionForm: "Could not create the admission form. Try again.",
  receipt: "Could not create the fee receipt. Try again.",
  certificate: "Could not create the certificate. Try again.",
  certImage: "Could not create the certificate image. Try again.",
  file: "Could not save the file. Try again.",
  purge: "Could not remove the documents. Try again.",
  activate: "Could not activate this student. Try again.",
  certify: "Could not issue the certificate. Try again.",
  revoke: "Could not revoke the certificate. Try again.",
  payment: "Could not save the payment. Try again.",
  paymentUpdate: "Could not update the payment. Try again.",
  plan: "Could not save the instalment plan. Try again.",
  paymentUndo: "This payment would take the total above the fee, but it could not be removed. Reload, check the payments and delete the extra one before doing anything else.",
  paymentReload: "Payment saved; reload and check.",
  paymentNoReceipt: "Payment saved, but the receipt could not be created.",
  dueLost: "Payment saved, but the due date and reminders were not saved. Reload and check the due date.",
  dueNotUpdated: "The due date could not be updated.",
  cleanup: "Could not clean up the old jobs.",
  gateTest: "The check could not be completed.",
  server: "Server error. Try again.",
} as const;
export type SafeKey = keyof typeof SAFE;

/** The message of any thrown value / Supabase error, as text. */
export function errText(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message?: unknown }).message ?? "");
  return String(e ?? "");
}
/** alice@example.com → a***@example.com. Leaves non-address text alone. */
export function maskEmail(text: string): string {
  return String(text).replace(/\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g, (addr) => {
    const at = addr.lastIndexOf("@");
    return (addr.charAt(0) || "*") + "***@" + addr.slice(at + 1);
  });
}
/** Walk strings in a JSON-like value and mask any email addresses. Cycle-safe; never throws. */
export function maskEmailsIn(v: unknown, seen?: WeakSet<object>): unknown {
  if (typeof v === "string") return maskEmail(v);
  if (Array.isArray(v)) {
    if (seen?.has(v)) return "[circular]";
    const s = seen || new WeakSet(); s.add(v);
    return v.map((x) => maskEmailsIn(x, s));
  }
  if (v && typeof v === "object") {
    if (seen?.has(v as object)) return "[circular]";
    const s = seen || new WeakSet(); s.add(v as object);
    const o: Record<string, unknown> = {};
    try { for (const [k, val] of Object.entries(v as Record<string, unknown>)) o[k] = maskEmailsIn(val, s); } catch (_) { return "[unreadable]"; }
    return o;
  }
  return v;
}
/** One JSON line on the function log. Emails in the payload are masked. Never throws. */
export function logServerError(action: string, e: unknown, extra: Record<string, unknown> = {}): void {
  try { console.error(JSON.stringify(maskEmailsIn({ ev: "admission_error", action, code: (e as { code?: unknown } | null)?.code ?? null, message: errText(e).slice(0, 500), ...extra }))); } catch (_) { /* logging must never break a request */ }
}
/** Log the real error, return the fixed text for the browser. */
export function safe(action: string, e: unknown, key: SafeKey, extra: Record<string, unknown> = {}): string {
  logServerError(action, e, extra);
  return SAFE[key];
}
/** A constraint message written for humans in the database ("DFA: …", check violation 23514) is shown as written; anything else becomes the fixed text. */
export function dbMessage(action: string, e: unknown, key: SafeKey): string {
  const m = errText(e);
  if ((e as { code?: unknown } | null)?.code === "23514" && /^DFA: /.test(m) && !/^DFA_/.test(m.slice(5))) return m.replace(/^DFA: /, "");
  return safe(action, e, key);
}

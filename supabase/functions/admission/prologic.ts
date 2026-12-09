// Admin portal upgrade (WD-3): pure helpers, no I/O. Tested by tests/admin-pro.test.ts.
import { next as nextInst, status as instStatus, type Inst } from "./plan.ts";
import { FIELDS, cleanOverrides, effective, isoDob, type Field, type Info } from "./student.ts";

/** Roles that may use the admin portal. */
export type Role = "admin" | "staff";
/** Permission keys stored on public.staff_permissions. Every one defaults to off for a new staff member. */
export const PERM_KEYS = [
  "view_students", "see_contacts", "edit_student_info", "add_students",
  "record_payments", "open_payment_slips", "discounts_refunds", "batches",
  "attendance", "notes_tags", "reminders", "documents_emails", "export", "view_activity",
] as const;
export type PermKey = typeof PERM_KEYS[number];
export type StaffPerms = { [K in PermKey]: boolean } & { disabled: boolean };

export function emptyPerms(): StaffPerms {
  const o = { disabled: false } as StaffPerms;
  for (const k of PERM_KEYS) o[k] = false;
  return o;
}
export function parsePerms(row: any): StaffPerms {
  const o = emptyPerms();
  if (!row || typeof row !== "object") return o;
  for (const k of PERM_KEYS) o[k] = !!row[k];
  o.disabled = !!row.disabled;
  return o;
}
/** Teacher: students, batches, attendance, notes. Front desk: contacts, name/contact edits, adds, payments, slips, docs, reminders, notes.
 *  CNIC, date of birth and address stay admin-only (no separate flag). */
export const STAFF_PRESETS: Record<string, Partial<StaffPerms>> = {
  teacher: { view_students: true, batches: true, attendance: true, notes_tags: true },
  front_desk: {
    view_students: true, see_contacts: true, edit_student_info: true, add_students: true,
    record_payments: true, open_payment_slips: true, notes_tags: true, reminders: true, documents_emails: true,
  },
};
export function applyPreset(name: string): StaffPerms {
  const o = emptyPerms();
  const p = STAFF_PRESETS[name];
  if (p) for (const k of PERM_KEYS) if (p[k]) o[k] = true;
  return o;
}

/** Existing admission actions a staff member may call *if* they have the matching permission.
 *  "any" means a signed-in, not-disabled staff member may call it (portal shell: status).
 *  pro_dashboard uses view_students (not a separate view_fees flag): the dashboard shows fee
 *  totals and named overdue/soon lists, so it is the same student-list permission.
 *  Everything else (activate, plans, corrections, certificates, settings, revoke, test delete,
 *  role changes, staff management…) stays admin only. */
export const ACTION_PERM: Record<string, PermKey | "any"> = {
  status: "any",
  cert_images_status: "any",
  pro_me: "any",
  pro_leads: "view_students",   // website leads of my team (contacts masked without see_contacts)            // owner -> admins -> staff: who am I (team name; an admin also gets their own registration link)
  pro_dashboard: "view_students",
  pro_students: "view_students",
  pro_doc_jobs: "view_students", /* R8: failed file-job errors on the card Files row (same people who can see the row) */
  pro_reveal: "see_contacts",
  student_info_get: "edit_student_info",
  student_info_save: "edit_student_info",
  pro_add_student: "add_students",
  record_payment: "record_payments",
  pro_proof_upload: "record_payments",
  pro_proof_attach: "record_payments",
  pro_payment_ref: "record_payments",
  pro_proof_url: "open_payment_slips",
  pro_adjust: "discounts_refunds",
  pro_adjust_void: "discounts_refunds",
  pro_assign_batch: "batches",
  pro_reminders: "reminders",
  docs_status: "documents_emails",
  cert_file_admin: "documents_emails",
  email_log: "documents_emails",
  resend: "documents_emails",
  pro_email_log: "documents_emails",
  pro_export_log: "export",
  pro_activity: "view_activity",
};
/** @deprecated Kept so older tests/comments still compile. Prefer ACTION_PERM + allowed(). */
export const STAFF_ACTIONS = new Set(Object.keys(ACTION_PERM));
/** What staff see instead of raw provider / document errors (bounce texts usually contain the student's email). */
export const STAFF_MAIL_ERR = "Not delivered (an admin can see the details)";
export const STAFF_DOC_ERR = "Failed (an admin can see the details)";
/** Safe, short last_error for the Files row. Staff never see the raw text (bounce lines often include the student's email). Admins get a truncated line with tokens and stack frames removed. */
export const JOB_ERR_MAX = 180;
export const JOB_KIND_LABEL: Record<string, string> = { admission: "Admission form", receipt: "Fee receipt", welcome: "Welcome email" };
export function sanitizeJobError(raw: unknown, max = JOB_ERR_MAX): string {
  let t = String(raw ?? "").replace(/\r\n/g, "\n");
  t = t.split("\n").filter((ln) => !/^\s*at\s+/.test(ln)).join(" ");
  t = t.replace(/\s+/g, " ").trim();
  t = t.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[token]");
  t = t.replace(/\b(sk_live_|sk_test_|re_)[A-Za-z0-9]+/g, "[redacted]");
  t = t.replace(/\b(api[_-]?key|secret|token|password|authorization)\s*[:=]\s*\S+/gi, "$1: [redacted]");
  if (!t) return "";
  if (t.length > max) {
    const cut = t.slice(0, Math.max(1, max - 1));
    t = (cut.replace(/\s+\S*$/, "") || cut).trimEnd() + "…";
  }
  return t;
}
export type JobErrorView = { kind: string; label: string; status: string; last_error: string };
/** Failed / retrying jobs only, already safe to show. Receipt jobs are omitted without money access. */
export function visibleJobErrors(jobs: unknown, role: string, money = true): JobErrorView[] {
  if (!Array.isArray(jobs)) return [];
  const out: JobErrorView[] = [];
  for (const j of jobs as any[]) {
    if (!j || !j.last_error) continue;
    if (j.status !== "error" && j.status !== "pending") continue;
    if (!money && /receipt/i.test(String(j.kind || ""))) continue;
    const kind = String(j.kind || "");
    out.push({
      kind,
      label: JOB_KIND_LABEL[kind] || "File job",
      status: String(j.status || ""),
      last_error: role === "admin" ? sanitizeJobError(j.last_error) : STAFF_DOC_ERR,
    });
  }
  return out;
}

/** Email log rows for the given role: admins get the raw error, staff only that something failed. */
export function redactMailRows<T extends { error?: unknown }>(rows: T[], role: string): T[] {
  return role === "admin" ? rows : rows.map((x) => ({ ...x, error: x.error ? STAFF_MAIL_ERR : null }));
}
/** docs_status / process_docs / resend answers for the given role: staff never get docs_error, last_error or error texts. */
export function redactDocs<T extends Record<string, any>>(r: T, role: string): T {
  if (role === "admin" || !r || typeof r !== "object") return r;
  const o: Record<string, any> = { ...r };
  if (o.docs_error) o.docs_error = STAFF_DOC_ERR;
  if (typeof o.error === "string" && o.error) o.error = STAFF_DOC_ERR;
  if (Array.isArray(o.jobs)) o.jobs = o.jobs.map((j: any) => ({ ...j, last_error: j?.last_error ? STAFF_DOC_ERR : null }));
  return o as T;
}
/** The payments_refund_guard trigger (migration 20261125140000), recognised by SQLSTATE + hint, not by message text. */
export function isRefundGuard(err: { code?: unknown; hint?: unknown } | null | undefined): boolean {
  return !!err && err.code === "23514" && err.hint === "DFA_REFUND_GUARD";
}
/** Payment-related actions, for deny messages. The global staff_payments flag is no longer used. */
export const STAFF_PAYMENT_ACTIONS = new Set(["record_payment", "pro_proof_upload", "pro_proof_attach", "pro_payment_ref", "pro_proof_url"]);
export function allowed(role: string | null | undefined, action: string, perms?: StaffPerms | null): boolean {
  if (role === "admin") return true;
  if (role !== "staff") return false;
  if (perms?.disabled) return false;
  const need = ACTION_PERM[action];
  if (!need) return false;
  if (need === "any") return true;
  if (!(perms && perms[need])) return false;
  // F2/F3: reminders (balances, dues, pauses) and opening payment slips are money; the flag alone is not enough.
  if (needsMoney(action) && !canSeeMoney(role, perms)) return false;
  return true;
}
/** Actions that also need money access (record_payments or discounts_refunds) on top of their own flag. */
export const MONEY_GATED_ACTIONS = new Set(["pro_proof_url"]);
export function needsMoney(action: string): boolean {
  return MONEY_GATED_ACTIONS.has(action) || ACTION_PERM[action] === "reminders";
}
export const NEEDS_MONEY_MSG = "This needs payment access (Record payments or Discounts & refunds). Ask an admin.";
export function denyMessage(action: string, perms?: StaffPerms | null): string {
  if (perms?.disabled) return "Your staff access is switched off. Please contact an admin.";
  const need = ACTION_PERM[action];
  if (need && need !== "any" && perms && perms[need] && needsMoney(action) && !canSeeMoney("staff", perms)) return NEEDS_MONEY_MSG;
  if (need === "record_payments") return "Recording payments is switched off for you. Ask an admin.";
  if (need === "open_payment_slips") return "Opening payment slips is switched off for you. Ask an admin.";
  return "You do not have permission to do this. Ask an admin.";
}

// ---- staff privacy (B2): staff never get raw contacts or student details from the server ------------
export function maskEmail(v: unknown): string {
  const s = String(v || ""); const i = s.indexOf("@"); if (i < 1) return s ? "•••" : "";
  const dom = s.slice(i + 1), dot = dom.lastIndexOf(".");
  return s[0] + "•••@" + (dot > 0 ? dom[0] + "•••" + dom.slice(dot) : "•••");
}
export function maskPhone(v: unknown): string { const s = String(v || "").replace(/\s+/g, ""); if (!s) return ""; return s.length < 5 ? "•••" : s.slice(0, 3) + "•••" + s.slice(-2); }
/** CNIC, DOB and address (plus city/state/country, which are part of the address) stay admin-only. No separate flag. */
export const ADMIN_ONLY_INFO_FIELDS = ["dob", "cnic", "address", "city", "state", "country"] as const;
/** Contact fields on the student-details form. Staff need see_contacts to receive the raw values. */
export const CONTACT_INFO_FIELDS = ["email", "phone"] as const;
const ADMIN_ONLY_INFO_SET = new Set<string>(ADMIN_ONLY_INFO_FIELDS);
const CONTACT_INFO_SET = new Set<string>(CONTACT_INFO_FIELDS);
const KNOWN_INFO_SET = new Set<string>(FIELDS);
/** Case-insensitive match to a known student-info field, or "" if the key is not one. */
export function canonicalInfoKey(k: string): Field | "" {
  const s = String(k || "").trim().toLowerCase();
  return KNOWN_INFO_SET.has(s) ? s as Field : "";
}
export function isAdminOnlyInfo(k: string) { const c = canonicalInfoKey(k) || String(k || "").trim().toLowerCase(); return ADMIN_ONLY_INFO_SET.has(c); }
export function isContactInfo(k: string) { const c = canonicalInfoKey(k) || String(k || "").trim().toLowerCase(); return CONTACT_INFO_SET.has(c); }
/** Masked values from the staff form (bullet placeholder). Treated as "unchanged" on save. */
export function isMaskedInfoValue(v: unknown): boolean { return String(v ?? "").includes("•••"); }
/** Keep only known info fields (allowlist, case-insensitive). Drop admin-only keys. Mask contacts unless see_contacts is on. */
export function redactInfoRecord(obj: Record<string, any> | null | undefined, seeContacts: boolean): Record<string, any> {
  const out: Record<string, any> = {};
  if (!obj || typeof obj !== "object") return out;
  for (const [rawK, rawV] of Object.entries(obj)) {
    const k = canonicalInfoKey(rawK);
    if (!k || isAdminOnlyInfo(k)) continue;
    let v = rawV;
    if (isContactInfo(k) && !seeContacts && v) v = k === "email" ? maskEmail(v) : maskPhone(v);
    out[k] = v;
  }
  return out;
}
/** enrollment_audit old/new for staff: keys only (values redacted), admin-only and unknown fields omitted. Same idea as pro_activity. */
export function redactInfoHistoryValues(v: Record<string, any> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!v || typeof v !== "object") return out;
  for (const rawK of Object.keys(v)) {
    const k = canonicalInfoKey(rawK);
    if (!k || isAdminOnlyInfo(k)) continue;
    out[k] = "•••";
  }
  return out;
}
export function redactInfoHistory<T extends { old_values?: any; new_values?: any }>(hist: T[] | null | undefined, role: string): T[] {
  if (role === "admin") return hist || [];
  return (hist || []).map((h) => ({ ...h, old_values: redactInfoHistoryValues(h.old_values), new_values: redactInfoHistoryValues(h.new_values) }));
}
/** Shape student_info_get for the caller. Admin gets the raw payload; staff get contacts only with see_contacts, and never CNIC/DOB/address. */
export function shapeStudentInfoGet(raw: { fields: { key: string; label: string }[]; registration: any; overrides: any; effective: any; login_email?: string | null; history?: any[]; [k: string]: any }, role: string, perms?: StaffPerms | null) {
  if (role === "admin") return raw;
  const see = !!(perms && perms.see_contacts && !perms.disabled);
  const fields = (raw.fields || []).filter((f) => { const k = canonicalInfoKey(f.key); return !!k && !isAdminOnlyInfo(k); });
  const login = raw.login_email ? (see ? raw.login_email : maskEmail(raw.login_email)) : raw.login_email;
  return {
    ...raw,
    fields,
    registration: redactInfoRecord(raw.registration, see),
    overrides: redactInfoRecord(raw.overrides, see),
    effective: redactInfoRecord(raw.effective, see),
    login_email: login,
    // F4: without money access only student-details edits; payment corrections/voids stay out
    history: redactInfoHistory((raw.history || []).filter((h: any) => canSeeMoney(role, perms) || h?.kind === "student_info"), role),
    contacts_shown: see,
  };
}
/** Staff save answers use the same shaping as GET so `effective` never returns CNIC/DOB/address or raw contacts. */
export function shapeStudentInfoSave<T extends { effective?: any }>(payload: T, role: string, perms?: StaffPerms | null): T & { contacts_shown?: boolean } {
  if (role === "admin") return payload;
  const shaped = shapeStudentInfoGet({ fields: [], registration: {}, overrides: {}, effective: payload.effective, history: [] }, role, perms);
  return { ...payload, effective: shaped.effective, contacts_shown: shaped.contacts_shown };
}
export const STUDENT_INFO_CONFLICT = "Record changed, reload";
export const STUDENT_INFO_LOCK_RPC = "student_info_lock_update";
/** Call the lock RPC. 0 rows means a concurrent change. */
export function studentInfoLockUpdate(db: { rpc: (name: string, args: Record<string, unknown>) => any }, id: number, expect: unknown, patch: Record<string, unknown>) {
  return db.rpc(STUDENT_INFO_LOCK_RPC, { p_id: id, p_expect: expect ?? null, p_patch: patch });
}
/** True when the optimistic lock matched no row (someone else changed student_info). */
export function studentInfoWriteConflict(up: { data?: unknown; error?: unknown } | null | undefined): boolean {
  if (!up || up.error) return false;
  const d = up.data;
  if (d == null) return true;
  if (Array.isArray(d) && d.length === 0) return true;
  return false;
}
function normInfoCompare(k: Field, v: string): string {
  const s = v.replace(/\s+/g, " ").trim();
  if (k === "email") return s.toLowerCase();
  if (k === "dob") return isoDob(s) || s;
  return s;
}
/** Load current student_info and merge only the keys this staff member is allowed to change.
 *  Omitted keys and masked values (•••) stay as they are. Admin-only keys, and contact keys when
 *  see_contacts is off, always keep their current values. A real attempt to change a forbidden
 *  field returns an error (403). */
export function mergeStaffStudentInfo(
  current: Info | null | undefined,
  input: Record<string, unknown> | null | undefined,
  opts: { seeContacts: boolean },
  reg: Info,
  e: { full_name?: string | null; email?: string | null; phone?: string | null },
): { info: Info | null; error?: string } {
  const cur: Info = {};
  for (const [rawK, rawV] of Object.entries(current || {})) {
    const k = canonicalInfoKey(rawK);
    if (k && rawV != null && String(rawV).trim()) (cur as any)[k] = String(rawV);
  }
  const eff = effective(reg, cur, e);
  const forbidden = new Set<string>(ADMIN_ONLY_INFO_FIELDS);
  if (!opts.seeContacts) for (const k of CONTACT_INFO_FIELDS) forbidden.add(k);

  for (const [rawK, rawV] of Object.entries(input || {})) {
    const k = canonicalInfoKey(rawK);
    if (!k || !forbidden.has(k)) continue;
    if (isMaskedInfoValue(rawV)) continue;
    const v = String(rawV ?? "").replace(/\s+/g, " ").trim();
    const curV = String((cur as any)[k] ?? "").trim();
    const effV = String((eff as any)[k] ?? "").trim();
    if (!v) {
      if (curV) return { info: null, error: isContactInfo(k) ? "You cannot change contact details. Ask an admin." : "You cannot change the CNIC, date of birth or address. Ask an admin." };
      continue;
    }
    const nv = normInfoCompare(k, v);
    if (nv !== normInfoCompare(k, curV) && nv !== normInfoCompare(k, effV)) {
      return { info: null, error: isContactInfo(k) ? "You cannot change contact details. Ask an admin." : "You cannot change the CNIC, date of birth or address. Ask an admin." };
    }
  }

  const merged: Record<string, unknown> = {};
  for (const f of FIELDS) if ((cur as any)[f] != null) merged[f] = (cur as any)[f];
  for (const [rawK, rawV] of Object.entries(input || {})) {
    const k = canonicalInfoKey(rawK);
    if (!k || forbidden.has(k) || isMaskedInfoValue(rawV)) continue;
    merged[k] = rawV;
  }
  return cleanOverrides(merged, reg, e);
}
/** Server-side save guard for staff. login_email may never change. Info-field rules are in mergeStaffStudentInfo. */
export function staffInfoSaveError(body: any, role: string | null | undefined, currentEmail?: string | null): string | null {
  if (role !== "staff") return null;
  if (!body || (body.login_email === undefined && body.loginEmail === undefined)) return null;
  const v = body.login_email !== undefined ? body.login_email : body.loginEmail;
  if (isMaskedInfoValue(v)) return null;
  const s = String(v ?? "").trim().toLowerCase();
  const cur = String(currentEmail || "").trim().toLowerCase();
  if (!s || s === cur) return null;
  return "You cannot change the login email.";
}

/** Columns of enrollments a staff list may carry. No student_info (CNIC, DOB, address), notes, raw email/phone or files. */
export const STAFF_ENR_COLS = "id,full_name,student_id,course_code,course_label,batch_id,batch_code,status,payment_plan,fee_total,amount_paid,balance_due,due_date,created_at,start_date,end_date,activated_at,invoice_no,installment_plan,reminder_stage,source,last_docs_sent_at,last_docs_sent_items,certificate_no,certificate_issued_at,certificate_revoked_at,certificate_hold,docs_error,email,phone";
export const STAFF_PAY_COLS = "id,enrollment_id,invoice_no,installment_no,installments,is_final,amount,paid_on,method,installment_label,voided_at,revision,reference,proof_file,proof_url,created_at";
export function staffRow(e: any) {
  const o: any = {}; for (const k of STAFF_ENR_COLS.split(",")) if (k !== "email" && k !== "phone") o[k] = e[k] ?? null;
  o.email = maskEmail(e.email); o.phone = maskPhone(e.phone); o.has_email = !!e.email; o.has_phone = !!e.phone; o.masked = true;
  // docs_error can contain the student's email (provider bounce text); staff only see that it failed
  o.docs_error = e.docs_error ? STAFF_DOC_ERR : null;
  return o;
}
/* ---- money gate (R5): fees, payments, balances, dues and refunds -----------------------------------------
 * Admins, and staff with record_payments OR discounts_refunds, see money. Everyone else (Teacher, view-only
 * staff) gets responses WITHOUT these fields (omitted, not blanked), so nothing reaches the browser. No new flag. */
export function canSeeMoney(role: string | null | undefined, perms?: StaffPerms | null): boolean {
  if (role === "admin") return true;
  if (role !== "staff" || !perms || perms.disabled) return false;
  return !!(perms.record_payments || perms.discounts_refunds);
}
/** Enrollment columns that are money: the fee, what was paid, the balance, the due date, the plan and the reminder stage. */
export const MONEY_ENR_FIELDS = ["fee_total", "amount_paid", "balance_due", "due_date", "installment_plan", "payment_plan", "reminder_stage"] as const;
/** List filters / sorts that would reveal who owes money. Refused (filter) or ignored (sort) without money access. */
export const MONEY_FILTERS = new Set(["fee pending", "overdue"]);
export const MONEY_SORTS = new Set(["due_date.asc", "balance_due.desc"]);
export function stripMoney<T extends Record<string, any>>(row: T): T {
  const o: Record<string, any> = { ...row };
  for (const k of MONEY_ENR_FIELDS) delete o[k];
  // F5: invoice numbers and "Fee receipt N" items say that (and when) someone paid; has_docs keeps the documents buttons working
  if ("invoice_no" in o) o.has_docs = !!o.invoice_no;
  delete o.invoice_no;
  if (typeof o.last_docs_sent_items === "string") o.last_docs_sent_items = mailItemsNoMoney(o.last_docs_sent_items.split(/,\s*/)).join(", ") || null;
  return o as T;
}
/** Dashboard for staff without money access: only the head counts (no totals, months, methods, overdue/soon lists). */
export function dashboardNoMoney(out: { pending: number; active: number; new_month: number }) {
  return { money: false, pending: out.pending, active: out.active, new_month: out.new_month };
}
/** Reminder rows without money: no balance, no due date, no stage. */
export function reminderRowNoMoney<T extends Record<string, any>>(r: T): T {
  const o: Record<string, any> = { ...r }; delete o.balance; delete o.due; delete o.stage; delete o.next; return o as T;
}
/** Activity rows about money (payments, activations, corrections, discounts, refunds, plans) are left out without money access. */
export const MONEY_ACTIVITY = /^(record_payment|payment|activate|adjust|set_plan|set_due|refund|discount|reminder)/;
/** F4: also the reminder pause/resume rows ("Fee reminders paused until …: reason") and anything naming a receipt or invoice. */
export const MONEY_ACTIVITY_SUMMARY = /^(Fee reminders (paused|resumed)|Payment |Fee receipt|Receipt |Exported (payments|discounts|adjustments|refunds))/i;
/** email_resent rows name what went out: "Email sent again (reminder-manual: reminder)", "(payment: receipt)", "(welcome: admission, receipt)". */
export const MONEY_RESENT_SUMMARY = /^Email sent again \([^)]*\b(receipt|reminder|payment|adjustment|adj:)/i;
export function isMoneyActivity(action: unknown, summary?: unknown): boolean {
  const a = String(action || ""), t = String(summary || "");
  return MONEY_ACTIVITY.test(a) || MONEY_ACTIVITY_SUMMARY.test(t) || (a === "email_resent" && MONEY_RESENT_SUMMARY.test(t))
    || (a === "export" && /^Exported (payments|discounts)/i.test(t));
}
/** Email kinds that are about money: payment receipts, reminders, adjustment (discount/refund) mails. */
export const MONEY_MAIL_KIND = /^(payment|receipt|reminder|adjust|refund|discount)/;
/** Email items that are about money: fee receipts (receipt, receipt:INV…, "Fee receipt N", "Receipt N"), reminders, adjustments. */
export const MONEY_MAIL_ITEM = /^(receipt|reminder|adj|fee receipt|payment)/i;
export function mailItemsNoMoney(items: unknown): string[] {
  return (Array.isArray(items) ? items : []).map(String).filter((x) => x.trim() && !MONEY_MAIL_ITEM.test(x.trim()));
}
/** F4/F5: email log rows for staff without money access: money kinds are left out, receipt/reminder items removed from the rest. */
export function mailRowsNoMoney<T extends { kind?: unknown; items?: unknown }>(rows: T[]): T[] {
  return (rows || []).filter((x) => !MONEY_MAIL_KIND.test(String(x?.kind || ""))).map((x) => ({ ...x, items: mailItemsNoMoney(x.items) }));
}
/** F5: docs_status / process_docs / resend answers without money: no invoice number, no receipt state, no receipt names. */
export function docsNoMoney<T extends Record<string, any>>(r: T): T {
  if (!r || typeof r !== "object") return r;
  const o: Record<string, any> = { ...r };
  delete o.invoice_no; delete o.receipt;
  if ("ready" in o) o.ready = !!o.admission;
  if (o.built !== undefined && !["admission", "certificate"].includes(String(o.built))) o.built = "document";
  if (Array.isArray(o.items)) o.items = mailItemsNoMoney(o.items);
  if (Array.isArray(o.jobs)) o.jobs = o.jobs.filter((j: any) => !/receipt/i.test(String(j?.kind || "")));
  return o as T;
}
/** F5: resend items that need money access (a receipt or a fee reminder). */
export function resendNeedsMoney(items: unknown): boolean {
  return (Array.isArray(items) ? items : []).some((x) => MONEY_MAIL_ITEM.test(String(x)));
}
export function staffPay(p: any) {
  const o: any = {}; for (const k of STAFF_PAY_COLS.split(",")) o[k] = p[k] ?? null;
  if (o.proof_url && !/^https:\/\/drive\.google\.com\//.test(String(o.proof_url))) o.proof_url = null;
  return o;
}
/** PostgREST or-filter for the student search. Partial match on name, student ID, batch, invoice and certificate no.
 *  Staff: email/phone only on an exact full email or a full phone number (10+ digits), so masked contacts can't be
 *  rebuilt character by character through the search. Admins keep partial matching (they can read the table anyway). */
export function searchOr(v: string, role: string, money = true): string {
  const parts = ["full_name", "student_id", "batch_code", ...(money || role === "admin" ? ["invoice_no"] : []), "certificate_no"].map((k) => `${k}.ilike.*${v}*`);
  if (role === "admin") return [...parts, `email.ilike.*${v}*`, `phone.ilike.*${v}*`].join(",");
  const em = v.trim().toLowerCase();
  if (/^[^@\s"]+@[^@\s"]+\.[a-z]{2,}$/.test(em)) parts.push(`email.eq.${em}`);
  const d = v.replace(/\D/g, "");
  if (d.length >= 10 && d.length <= 15 && !/[a-z@]/i.test(v)) {
    const local = d.startsWith("92") ? "0" + d.slice(2) : d.startsWith("0") ? d : null, intl = d.startsWith("0") ? "92" + d.slice(1) : d;
    const vs = [...new Set([d, "+" + d, intl, "+" + intl, ...(local ? [local] : [])])];
    parts.push(`phone.in.(${vs.map((x) => `"${x}"`).join(",")})`);
  }
  return parts.join(",");
}
/** Whitelist for pro_add_student: email, name, course, phone, source. Returns the row or an error. */
export function addStudentRow(b: any): { row?: Record<string, unknown>; error?: string } {
  const email = String(b?.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return { error: "Enter a valid email address." };
  const name = String(b?.full_name ?? b?.name ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120);
  if (name.length < 2) return { error: "Enter the student's name." };
  const course = String(b?.course_code ?? b?.course ?? "").trim();
  if (!/^[a-z0-9-]{1,40}$/.test(course)) return { error: "Pick a course." };
  const ph = String(b?.phone || "").replace(/[^\d+]/g, "").slice(0, 20);
  if (ph && ph.replace(/\D/g, "").length < 10) return { error: "The phone number looks too short." };
  const src = ["manual", "walk-in", "whatsapp", "phone", "referral", "other"].includes(String(b?.source || "")) ? String(b.source) : "manual";
  return { row: { email, full_name: name, course_code: course, phone: ph || null, source: src } };
}
/** Typed confirmation words the server requires (UI asks for the same word). */
export const CONFIRM_WORDS: Record<string, string> = { pro_revoke: "REVOKE", pro_remove: "DELETE", cert_revoke: "REVOKE" };
export function confirmOk(action: string, body: any): boolean {
  const w = CONFIRM_WORDS[action]; if (!w) return true;
  if (action === "cert_revoke" && body?.undo) return true;
  return String(body?.confirm || "").trim().toUpperCase() === w;
}

// ---- QA round 2 ---------------------------------------------------------------------------------
/** TEST mark/unmark: the admin must type the Student ID (or TEST when the record has no ID yet). */
export function testConfirmWord(studentId: unknown): string { const s = String(studentId || "").trim(); return s || "TEST"; }
export function testConfirmOk(studentId: unknown, confirm: unknown): boolean {
  return String(confirm || "").replace(/\s+/g, "").toUpperCase() === testConfirmWord(studentId).toUpperCase();
}
/** The card the admin clicked must still be the student the server is about to change. */
export function expectSidOk(e: { student_id?: string | null } | null, expect: unknown): boolean {
  if (expect === undefined || expect === null || expect === "") return true;
  return !!e && String(e.student_id || "") === String(expect);
}
/** Who-column label: the login name, never the brand name in full_name. */
export function actorLabel(p: { username?: string | null; full_name?: string | null } | null | undefined): string | null {
  return p ? (p.username || p.full_name || "Staff") : null;
}
/** Activity filter: most kinds are prefixes, a few are groups. */
export function activityKind(kind: unknown): { like?: string; in?: string[] } | null {
  const k = String(kind || "").replace(/[^a-z_]/g, ""); if (!k) return null;
  const groups: Record<string, string[]> = { marked_test: ["marked_test", "unmarked_test"], test_deleted: ["test_deleted"] };
  return groups[k] ? { in: groups[k] } : { like: k + "%" };
}
/** Smallest file we accept as a payment slip, and a magic-byte check for the claimed type. */
export const PROOF_MIN = 200;
export function proofBytesOk(type: string, head: Uint8Array, size: number): string | null {
  if (!(size >= PROOF_MIN)) return "This file is empty or too small to be a payment slip. Pick the photo or PDF of the slip.";
  const b = (i: number) => head[i] ?? -1;
  const ok = type === "image/png" ? b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47
    : type === "image/jpeg" ? b(0) === 0xff && b(1) === 0xd8
    : type === "image/webp" ? b(0) === 0x52 && b(1) === 0x49 && b(8) === 0x57 && b(9) === 0x45
    : type === "application/pdf" ? b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46
    : false;
  if (!ok) return "This file is not a real JPG, PNG, WebP or PDF. Pick the photo or PDF of the slip.";
  if (type === "image/png" && head.length >= 24) {
    const w = (b(16) << 24) | (b(17) << 16) | (b(18) << 8) | b(19), h = (b(20) << 24) | (b(21) << 16) | (b(22) << 8) | b(23);
    if (w < 10 || h < 10) return "This image is too small to read (" + w + "×" + h + " pixels). Pick a clear photo of the slip.";
  }
  return null;
}
/** Email log row -> what "Resend" sends again. null when the kind can't be resent. */
export function resendPlan(row: { kind?: string | null; items?: unknown } | null): { kind: string; items: string[] } | null {
  if (!row) return null;
  const k = String(row.kind || ""), it = (Array.isArray(row.items) ? row.items : []).map(String);
  if (k === "welcome") return { kind: "welcome", items: ["admission", "receipt"] };
  if (k === "payment") return { kind: "payment", items: ["receipt"] };
  if (/^reminder/.test(k)) return { kind: k, items: ["reminder"] };
  if (k === "certificate") return { kind: "certificate", items: ["certificate"] };
  if (k === "adjustment") return { kind: "adjustment", items: it.filter((x) => /^ADJ:\d+$/.test(x)).slice(0, 1) };
  if (k === "resend" || k === "docs") { const ok = it.filter((x) => ["admission", "receipt", "certificate"].includes(x)); return ok.length ? { kind: "resend", items: ok } : null; }
  return null;
}
/** Plain email for a discount / scholarship / refund (the PDF receipt stays in the portal). */
export function adjustmentMail(e: { full_name?: string | null; student_id?: string | null }, adj: { kind: string; amount: number; receipt_no?: string | null; reason?: string | null; adj_date?: string | null }, balance: number): { subject: string; text: string } {
  const k = adj.kind === "refund" ? "Refund" : adj.kind === "scholarship" ? "Scholarship" : "Discount";
  const amt = "PKR " + Number(adj.amount || 0).toLocaleString("en-US");
  const subject = `${k} receipt${adj.receipt_no ? " " + adj.receipt_no : ""} – Deutsch Für Alle`;
  const text = [`Hello ${e.full_name || "student"},`, "",
    `${k} of ${amt} has been recorded on your enrollment${e.student_id ? " " + e.student_id : ""}${adj.adj_date ? " on " + adj.adj_date : ""}.`,
    adj.receipt_no ? `Receipt number: ${adj.receipt_no}` : "", `Balance now: PKR ${Number(balance || 0).toLocaleString("en-US")}`, "",
    "If something looks wrong, reply to this email or write to contact.deutschfuralle@gmail.com.", "", "Deutsch Für Alle"].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
  return { subject, text };
}

// ---- reminders ---------------------------------------------------------------------------------
export const DEFAULT_OFFSETS: [number, number, number] = [-3, 0, 3];
/** "-3,0,3" → [-3,0,3]. Three whole days between -30 and +60, strictly increasing; anything else → default. */
export function parseOffsets(v: unknown): [number, number, number] {
  const a = String(v ?? "").split(",").map((x) => x.trim()).filter((x) => x !== "").map(Number);
  if (a.length !== 3 || a.some((x) => !Number.isInteger(x) || x < -30 || x > 60) || !(a[0] < a[1] && a[1] < a[2])) return [...DEFAULT_OFFSETS];
  return [a[0], a[1], a[2]];
}
export function offsetsError(v: unknown): string | null {
  const a = String(v ?? "").split(",").map((x) => x.trim()).map(Number);
  if (a.length !== 3 || a.some((x) => !Number.isInteger(x))) return "Enter three whole numbers of days, for example -3, 0, 3.";
  if (a.some((x) => x < -30 || x > 60)) return "Each reminder must be between 30 days before and 60 days after the due date.";
  if (!(a[0] < a[1] && a[1] < a[2])) return "Put the reminders in order: first, second, third.";
  return null;
}
const addD = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
/** Which reminder (1-3) is due today for this due date, 0 = none yet. */
export function stageFor(today: string, due: string, offs: number[] = DEFAULT_OFFSETS): number {
  return today >= addD(due, offs[2]) ? 3 : today >= addD(due, offs[1]) ? 2 : today >= addD(due, offs[0]) ? 1 : 0;
}
/** Next reminder after the one already sent (stage), or null when all three went out. */
export function nextReminder(due: string | null, stage: number, today: string, offs: number[] = DEFAULT_OFFSETS): { stage: number; date: string } | null {
  if (!due) return null;
  for (let s = Math.max(stage, 0) + 1; s <= 3; s++) { const dt = addD(due, offs[s - 1]); return { stage: s, date: dt < today ? today : dt }; }
  return null;
}
export function isPaused(meta: { reminders_paused?: boolean; reminders_paused_until?: string | null } | null | undefined, today: string): boolean {
  if (!meta?.reminders_paused) return false;
  return !meta.reminders_paused_until || String(meta.reminders_paused_until).slice(0, 10) >= today;
}

// ---- discounts / scholarships -------------------------------------------------------------------
export function planDue(plan: Inst[] | null | undefined, paid: number): string | null { const n = Array.isArray(plan) && plan.length ? nextInst(plan, paid) : null; return n ? n.due : null; }
/** Lowers the total fee by `cut`. With a plan, open installments shrink from the last one backwards (paid parts never change);
 *  installments that drop to 0 are removed. A plan left with fewer than 2 installments is dropped (the due date stays). */
export function applyDiscount(o: { fee: number; paid: number; plan: Inst[] | null; cut: number }): { fee: number; plan: Inst[] | null; error?: string } {
  const fee = Math.round(o.fee || 0), paid = Math.max(Math.round(o.paid || 0), 0), cut = Math.round(o.cut || 0);
  if (!(cut > 0)) return { fee, plan: o.plan, error: "Enter the amount in whole rupees." };
  if (!fee) return { fee, plan: o.plan, error: "This student has no total fee yet. Use Payment received first." };
  if (fee - cut < paid) return { fee, plan: o.plan, error: `That is more than the open balance (PKR ${(fee - paid).toLocaleString("en-US")}). If money must go back to the student, record a refund instead.` };
  if (!Array.isArray(o.plan) || !o.plan.length) return { fee: fee - cut, plan: null };
  const st = instStatus(o.plan, paid);
  const rows = o.plan.map((r, i) => ({ amount: Number(r.amount) || 0, due: r.due, open: st[i].left }));
  let left = cut;
  for (let i = rows.length - 1; i >= 0 && left > 0; i--) { const take = Math.min(rows[i].open, left); rows[i].amount -= take; rows[i].open -= take; left -= take; }
  const kept = rows.filter((r) => r.amount > 0).map((r, i) => ({ no: i + 1, amount: r.amount, due: r.due }));
  return { fee: fee - cut, plan: kept.length >= 2 ? kept : null };
}
/** Undo of a discount: the amount goes back onto the last installment. */
export function undoDiscount(o: { fee: number; plan: Inst[] | null; add: number }): { fee: number; plan: Inst[] | null } {
  const add = Math.round(o.add || 0);
  if (!Array.isArray(o.plan) || !o.plan.length) return { fee: (o.fee || 0) + add, plan: null };
  const p = o.plan.map((r) => ({ ...r })); p[p.length - 1].amount += add;
  return { fee: (o.fee || 0) + add, plan: p };
}

// ---- payment proof upload ------------------------------------------------------------------------
export const PROOF_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
export const PROOF_MAX = 5 * 1024 * 1024;
export function proofPath(enrollmentId: number, paymentId: number, type: string, now = Date.now()): string | null {
  const ext = PROOF_TYPES[type]; if (!ext || !(enrollmentId > 0) || !(paymentId > 0)) return null;
  return `payment-proofs/${enrollmentId}/${paymentId}-${now}.${ext}`;
}
export function proofPathOk(p: unknown, enrollmentId: number, paymentId: number): boolean {
  return new RegExp(`^payment-proofs/${enrollmentId}/${paymentId}-\\d{10,14}\\.(jpg|png|webp|pdf)$`).test(String(p || ""));
}
export function cleanRef(v: unknown): string | null { const s = String(v ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80); return s || null; }

// ---- Resend webhook (Svix signature) -------------------------------------------------------------
function b64(s: string): Uint8Array<ArrayBuffer> { const bin = atob(s); const u = new Uint8Array(new ArrayBuffer(bin.length)); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
/** Verifies a Svix-signed webhook (Resend). secret = "whsec_…". Rejects messages older/newer than 5 minutes. */
/** Constant-time compare of two byte arrays (length is not secret: Svix signatures are always 32 bytes). */
export function safeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
/** Verifies a Svix-signed webhook (Resend). secret = "whsec_…". Rejects messages older/newer than 5 minutes.
 *  Never throws: a malformed secret or signature just fails verification (the caller answers a plain 403). */
export async function verifySvix(secret: string, id: string, ts: string, body: string, sigHeader: string, nowSec = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!secret || !id || !ts || !sigHeader) return false;
  const t = Number(ts); if (!Number.isFinite(t) || Math.abs(nowSec - t) > 300) return false;
  let mac: Uint8Array;
  try {
    const key = await crypto.subtle.importKey("raw", b64(secret.replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  } catch (_) { return false; }
  let ok = false;
  for (const p of sigHeader.split(" ")) {
    const [v, s] = p.split(","); if (v !== "v1" || !s) continue;
    let got: Uint8Array; try { got = b64(s); } catch (_) { continue; }
    if (safeEqual(got, mac)) ok = true; // no early exit
  }
  return ok;
}
export function deliveryFrom(type: string): "delivered" | "bounced" | "complained" | "delayed" | null {
  return ({ "email.delivered": "delivered", "email.bounced": "bounced", "email.complained": "complained", "email.delivery_delayed": "delayed" } as Record<string, any>)[type] || null;
}

// ---- dashboard ----------------------------------------------------------------------------------
export type Pay = { enrollment_id: number; amount: number; paid_on: string; method?: string | null; voided_at?: string | null };
export type Adj = { enrollment_id: number; kind: string; amount: number; adj_date: string; voided_at?: string | null };
export type Enr = { id: number; status: string; fee_total: number | null; amount_paid: number; balance_due: number | null; due_date: string | null; created_at: string; full_name?: string | null; installment_plan?: Inst[] | null };
/** Fee figures for the dashboard. Test records (testIds) are left out. Dates are PKT calendar days (YYYY-MM-DD). */
export function dashboard(o: { today: string; enr: Enr[]; pays: Pay[]; adjs: Adj[]; testIds?: Set<number> }) {
  const test = o.testIds || new Set<number>(), t = o.today, month = t.slice(0, 7);
  const prevMonth = (() => { const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 2, 1)); return d.toISOString().slice(0, 7); })();
  const in7 = addD(t, 7);
  const live = o.pays.filter((p) => !p.voided_at && !test.has(p.enrollment_id));
  const refunds = o.adjs.filter((a) => a.kind === "refund" && !a.voided_at && !test.has(a.enrollment_id));
  const sumBy = (k: string) => live.filter((p) => String(p.paid_on).slice(0, 7) === k).reduce((s, p) => s + (Number(p.amount) || 0), 0) - refunds.filter((a) => String(a.adj_date).slice(0, 7) === k).reduce((s, a) => s + a.amount, 0);
  const months: { month: string; net: number }[] = [];
  { const [y, m] = month.split("-").map(Number); for (let i = 5; i >= 0; i--) { const k = new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7); months.push({ month: k, net: sumBy(k) }); } }
  const byMethod: Record<string, number> = {};
  for (const p of live) if (String(p.paid_on).slice(0, 7) === month) { const k = p.method || "not set"; byMethod[k] = (byMethod[k] || 0) + (Number(p.amount) || 0); }
  const owing = o.enr.filter((e) => !test.has(e.id) && (e.status === "active" || e.status === "expired") && (e.balance_due || 0) > 0);
  const overdue = owing.filter((e) => e.due_date && e.due_date < t).map((e) => ({ id: e.id, days: Math.round((Date.parse(t) - Date.parse(String(e.due_date))) / 864e5) })).sort((a, b) => b.days - a.days);
  const soon = owing.filter((e) => e.due_date && e.due_date >= t && e.due_date <= in7).map((e) => ({ id: e.id, due: e.due_date as string })).sort((a, b) => a.due.localeCompare(b.due));
  const real = o.enr.filter((e) => !test.has(e.id));
  return {
    collected_month: sumBy(month), collected_prev: sumBy(prevMonth), refunds_month: refunds.filter((a) => String(a.adj_date).slice(0, 7) === month).reduce((s, a) => s + a.amount, 0),
    outstanding: owing.reduce((s, e) => s + (e.balance_due || 0), 0), overdue_total: overdue.reduce((s, x) => s + (o.enr.find((e) => e.id === x.id)?.balance_due || 0), 0),
    overdue, soon, months, by_method: byMethod,
    pending: real.filter((e) => e.status === "pending").length, active: real.filter((e) => e.status === "active").length,
    new_month: real.filter((e) => new Date(Date.parse(e.created_at) + 5 * 3600e3).toISOString().slice(0, 7) === month).length,
  };
}

/** Same JSON value (key order of objects ignored; null, undefined and [] count as "no plan"). */
export function sameJson(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => v == null || (Array.isArray(v) && !v.length) ? null : Array.isArray(v) ? v.map(norm) : typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, norm((v as any)[k])])) : v;
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** Activity row for a whole-class attendance save: batch code + how many students were marked (no names). */
export function batchLabel(row: { summary?: string; details?: any }, codes: Map<number, string>): { code: string; n: number; text: string } {
  const d = row.details || {};
  const code = codes.get(Number(d.batch_id)) || /^Attendance \w+ for ([A-Z0-9-]+) on /.exec(String(row.summary || ""))?.[1] || "";
  const n = ["present", "late", "absent", "excused"].reduce((t, k) => t + (Number(d[k]) || 0), 0);
  return { code, n, text: `Batch: ${code || "(deleted)"} (${n} ${n === 1 ? "student" : "students"})` };
}

/* ---- R4: staff invite email (our own mailer, our own link) and fixed user-facing errors ---- */
/** The public contact address is the only address written in the invite body. Reply-To follows the student mailer (admission@mail.deutschfuralle.com on the Resend path; see FREEMAIL_FORGED_REPLYTO). */
export const INVITE_CONTACT = "contact.deutschfuralle@gmail.com";
/** At most one invite email per account in this window (first send or resend). Enforced in the database (public.invite_send_claim), atomically. */
export const INVITE_RESEND_MS = 5 * 60 * 1000;
/** The link opens our own account page. The page cleans the address bar, then exchanges the token (verifyOtp), so it works in any browser (no PKCE verifier) and a mail scanner that only fetches the page cannot use the token up. */
export function inviteLink(site: string, tokenHash: string): string {
  return `${site}/account.html?mode=invite&token_hash=${encodeURIComponent(tokenHash)}&type=invite`;
}
export function staffInviteMail(name: string, link: string, site = "https://www.deutschfuralle.com", opts: { again?: boolean } = {}): { subject: string; text: string } {
  const first = String(name || "").replace(/[\r\n<>]/g, " ").trim().split(/\s+/)[0] || "there";
  if (opts.again) {
    return {
      subject: "A new link for your Deutsch Für Alle staff login",
      text: `Hi ${first},\n\nHere's a new link to choose your password for the Deutsch Für Alle admin portal:\n\n${link}\n\nThis replaces the previous link, which will no longer work. The link is just for you, so please don't forward it. Once your password is saved you'll go straight to the portal. The first time you sign in on a new device, we email you a short code to check it's really you.\n\nIf you weren't expecting this email, you can ignore it. Nothing happens unless the link is opened.\n\nQuestions? Write to ${INVITE_CONTACT}.\n\nKind regards,\nDeutsch Für Alle\n${site}`,
    };
  }
  return {
    subject: "Your Deutsch Für Alle staff login is ready",
    text: `Hi ${first},\n\nWe've set you up with a staff login for the Deutsch Für Alle admin portal. To start, choose your own password here:\n\n${link}\n\nThe link is just for you, so please don't forward it. Once your password is saved you'll go straight to the portal. The first time you sign in on a new device, we email you a short code to check it's really you.\n\nWhat you can see and do in the portal is set by our team and can be changed at any time, so just ask if something looks missing.\n\nIf you weren't expecting this email, you can ignore it. Nothing happens unless the link is opened.\n\nQuestions? Write to ${INVITE_CONTACT}.\n\nKind regards,\nDeutsch Für Alle\n${site}`,
  };
}
/** One plain message per failure (the raw database text is logged on the server only). */
export const FIXED_ERR = {
  role: "Could not change the role. Try again.",
  del: "Could not delete the login. Try again.",
  perms: "Could not save the permissions. Try again.",
  disable: "Could not save. Try again.",
  mark: "Could not save. Try again.",
  invite: "Could not create the invite. Try again.",
  inviteMail: "The invite email could not be sent, so nothing was created. Try again in a minute.",
  resend: "Could not send a new invite. Try again.",
  resendMail: "The invite email could not be sent, and the earlier link may no longer work. Press Resend invite again in a minute to send a fresh one.",
  resendWait: "Please wait a few minutes before sending another invite to this person. Nothing was sent, and the earlier link still works.",
  resendLink: "A new invite link could not be created, so nothing was sent and the earlier link still works. Try again in a minute.",
  resendCheck: "Could not check this invite. Try again.",
  resendDone: "This person has already opened their invite or signed in, so there is nothing to resend. They can use Forgot your password if they need a new link.",
  load: "Could not load this. Try again.",
  add: "Could not add the student. Try again.",
  batch: "Could not assign the batch. Try again.",
  remind: "Could not save the reminder schedule. Try again.",
  pay: "Could not save the payment. Try again.",
  proof: "Could not prepare the upload. Try again.",
  proofUrl: "Could not open the payment slip. Try again.",
  slip: "The slip was not saved. Try again.",
  remove: "Could not remove the registration. Try again.",
  delTest: "Could not delete the TEST records. Try again.",
  revoke: "Could not save. Reload and try again.",
} as const;

/* ---- F8: the daily reminder run reads the TEST marks and the pauses before it sends anything -------------------
 * If either read fails, the run ABORTS (logged, nothing sent): a failed read must never mean "no pauses / no TEST rows".
 * One exception, for the deploy order (code ships before migration 20261126100000): student_fee_pause not existing yet
 * (Postgres 42P01 or PostgREST PGRST205, naming that table) counts as "no pauses". Before the deploy we check that
 * 0 students are paused, so nothing changes in that window. Any other error on that table still aborts. */
export function isMissingTable(err: { code?: unknown; message?: unknown } | null | undefined, table: string): boolean {
  if (!err) return false;
  const code = String(err.code || ""), msg = String(err.message || "");
  return (code === "42P01" || code === "PGRST205") && msg.includes(table);
}
export type ReminderInputs = { abort: null | "test_query" | "pause_query"; error?: unknown; pauseTableMissing: boolean; metas: Map<number, any>; pauses: Map<number, any> };
export function reminderInputs(metaRes: { data?: any[] | null; error?: any } | null, pauseRes: { data?: any[] | null; error?: any } | null): ReminderInputs {
  const empty = { metas: new Map<number, any>(), pauses: new Map<number, any>() };
  if (!metaRes || metaRes.error) return { abort: "test_query", error: metaRes?.error ?? "no answer", pauseTableMissing: false, ...empty };
  const missing = !!pauseRes?.error && isMissingTable(pauseRes.error, "student_fee_pause");
  if (!pauseRes || (pauseRes.error && !missing)) return { abort: "pause_query", error: pauseRes?.error ?? "no answer", pauseTableMissing: false, ...empty };
  return {
    abort: null, pauseTableMissing: missing,
    metas: new Map((metaRes.data || []).map((m: any) => [m.enrollment_id, m])),
    pauses: new Map((missing ? [] : pauseRes.data || []).map((m: any) => [m.enrollment_id, m])),
  };
}

/** R6: Resend only counts when the stored invite token really changed (the old link no longer works).
 *  before/after are one-way fingerprints from public.invite_token_fingerprint (never the token). */
export function inviteRotated(before: unknown, after: unknown): boolean {
  return typeof after === "string" && after.length > 0 && after !== before;
}
/** R6: seconds until the next invite email may go out for this account (0 = now). sentAt from staff_invite_sends. */
export function inviteWaitSeconds(sentAt: string | null | undefined, nowMs: number, windowMs = INVITE_RESEND_MS): number {
  if (!sentAt) return 0;
  const t = Date.parse(String(sentAt)); if (isNaN(t)) return 0;
  return Math.max(0, Math.ceil((t + windowMs - nowMs) / 1000));
}

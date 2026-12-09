// Owner -> admins -> staff (Ali, Dec 2026). Migration 20261207090000_owner_admin_branches.sql.
// Scope of the signed-in person, the scoped service-role client, and the owner's admin-management actions.
// Every caller is already signed in, confirmed, and checked by index.ts (role + allowed() + owner-only list).
import { parsePerms, emptyPerms, actorLabel, maskPhone, maskEmail, type StaffPerms } from "./prologic.ts";

/** Tables that carry branch_id. Every service-role read/update/delete of them is limited to the caller's branches. */
export const SCOPED_TABLES = new Set([
  "enrollments", "payments", "fee_adjustments", "student_fee_pause", "student_meta", "student_notes", "attendance",
  "class_sessions", "batches", "doc_jobs", "email_log", "enrollment_audit", "admin_activity", "staff_permissions", "registration_leads",
]);
/** Owner only: global settings, website accounts, roles, and everything about admins/branches. */
export const OWNER_ONLY_ACTIONS = new Set([
  "set_emails", "cert_images", "pro_reminder_settings", "pro_role_set", "pro_account_test", "pro_account_delete",
  "pro_branches", "pro_admin_invite", "pro_admin_resend", "pro_admin_disable", "pro_admin_remove", "pro_branch_save", "pro_branch_code",
  "pro_reassign", "pro_reg_form", "pro_lead_assign",
  // permanently deleting students is the owner's alone (admins revoke; refunds/discounts stay per flag, scoped and logged)
  "pro_remove", "pro_delete_test",
  // B27-1: marking a record TEST and rebuilding documents are the owner's too (team admins resolve to role admin, so the role check alone lets them through)
  "pro_mark_test", "regen_docs",
]);
/** Staff-management actions on one account (body.user_id): the target must be in the caller's own team. */
export const TEAM_ACTIONS = new Set(["pro_staff_invite_resend", "pro_staff_perms", "pro_staff_disable"]);

export type Scope = {
  owner: boolean;                 // Ali (profiles.role 'admin'): everything
  branches: number[] | null;      // null = all (owner); [] = nothing
  branch: number | null;          // the caller's home branch (new students/staff/batches land here)
  adminOf?: number | null;        // set when the caller is the admin of that branch
  name?: string | null;           // branch name (admins see their own)
};
export const OWNER_SCOPE: Scope = { owner: true, branches: null, branch: null };
/** Fail closed: when no scope was resolved (missing/undefined), the caller gets nothing. Owner is ONLY an explicitly resolved OWNER_SCOPE. */
export const NO_ACCESS_SCOPE: Scope = { owner: false, branches: [], branch: null };

/** x-dfa-branches header for the database guard (null = owner, no header). An empty scope sends "0", which matches nothing. */
export function scopeHeader(scope: Scope | null | undefined): string | null {
  if (!scope) return "0";   // missing scope: matches nothing (fail closed)
  if (scope.owner) return null;
  if (scope.branches === null) return "0";   // "all" without being the owner is not allowed
  return scope.branches.length ? scope.branches.join(",") : "0";
}

/** Wraps a supabase-js client: select/update/delete on SCOPED_TABLES get `.in("branch_id", branches)`.
 *  Inserts/upserts are not filtered here: the database fills branch_id from the student (or the header) and refuses
 *  anything outside the header. rpc/storage/auth pass through unchanged. `branches === null` returns the client as is. */
export function scopeDb<T>(db: T, branches: number[] | null): T {
  if (branches === null) return db;
  const list = branches.length ? branches.slice() : [0];
  const wrapQb = (qb: any) => new Proxy(qb, {
    get(t, k) {
      const v = t[k];
      if (k === "select" || k === "update" || k === "delete") return (...args: unknown[]) => v.apply(t, args).in("branch_id", list);
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  return new Proxy(db as any, {
    get(t, k) {
      if (k === "from") return (table: string) => { const qb = t.from(table); return SCOPED_TABLES.has(table) ? wrapQb(qb) : qb; };
      if (k === "__dfaScope") return list;
      const v = t[k];
      return typeof v === "function" ? v.bind(t) : v;
    },
  }) as T;
}

/** Works out role + permissions + scope for a signed-in portal user. `profileRole` is profiles.role. */
export async function resolveScope(db: any, uid: string, profileRole: string | null | undefined): Promise<{ role: "admin" | "staff" | null; perms: StaffPerms | null; scope: Scope }> {
  if (profileRole === "admin") return { role: "admin", perms: null, scope: OWNER_SCOPE };
  if (profileRole !== "staff") return { role: null, perms: null, scope: { owner: false, branches: [], branch: null } };
  const [mine, spR, unR] = await Promise.all([
    db.from("branches").select("id,kind,name,disabled").eq("admin_user", uid).maybeSingle(),
    db.from("staff_permissions").select("*").eq("user_id", uid).maybeSingle(),
    db.from("branches").select("id").eq("kind", "unassigned").maybeSingle(),
  ]);
  const b = mine?.data;
  if (b) {
    if (b.kind === "admin" && !b.disabled) return { role: "admin", perms: null, scope: { owner: false, branches: [Number(b.id)], branch: Number(b.id), adminOf: Number(b.id), name: b.name } };
    return { role: "staff", perms: { ...emptyPerms(), disabled: true }, scope: { owner: false, branches: [], branch: null } };   // switched-off admin
  }
  const perms = parsePerms(spR?.data);
  const bid = Number(spR?.data?.branch_id) || 0;
  const home = bid ? (await db.from("branches").select("id,kind,name,disabled").eq("id", bid).maybeSingle()).data : null;
  if (!home || home.disabled || spR?.error || mine?.error) return { role: "staff", perms: { ...perms, disabled: true }, scope: { owner: false, branches: [], branch: null } };
  const un = Number(unR?.data?.id) || 0;
  const branches = home.kind === "owner" && un ? [bid, un] : [bid];
  return { role: "staff", perms, scope: { owner: false, branches, branch: bid, name: home.name } };
}

export const CODE_RE = /^[a-z0-9]{10,24}$/;
/** A link code as typed or forwarded (trimmed, lower case) or null. Format only; never resolved in the browser. */
export function cleanCode(v: unknown): string | null { const s = String(v ?? "").trim().toLowerCase(); return CODE_RE.test(s) ? s : null; }
export function regLink(site: string, code: string | null | undefined): string | null { return code && CODE_RE.test(code) ? `${site}/registration.html?a=${code}` : null; }
/** Google Form prefill base, e.g. https://docs.google.com/forms/d/e/<id>/viewform?usp=pp_url&entry.123456= (the code is appended). */
export const PREFILL_RE = /^https:\/\/docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]{20,}\/viewform\?usp=pp_url&entry\.\d{5,12}=$/;
export function formLink(prefill: string | null | undefined, code: string | null | undefined): string | null {
  return prefill && PREFILL_RE.test(prefill) && code && CODE_RE.test(code) ? prefill + code : null;
}
/** The Google Form link is shown in the portal only when a prefill is saved AND the owner has ticked that the form's sync script
 *  (tools/registration-branch-code.gs, onRegistration) passes branch_code. Saving the prefill alone is not enough: without the script
 *  the code never reaches the site and the registration would land in Unassigned. Stored as site_settings 'reg_form_sync_ready' = 'true'. */
export const FORM_SYNC_KEY = "reg_form_sync_ready";
export function formLinkReady(prefill: string | null | undefined, syncReady: unknown): string | null {
  return syncReady === "true" && prefill && PREFILL_RE.test(prefill) ? prefill : null;
}
export function adminInviteMail(name: string, link: string, site = "https://www.deutschfuralle.com", opts: { again?: boolean } = {}): { subject: string; text: string } {
  const first = String(name || "").replace(/[\r\n<>]/g, " ").trim().split(/\s+/)[0] || "there";
  if (opts.again) return {
    subject: "A new link for your Deutsch Für Alle admin login",
    text: `Hi ${first},\n\nHere's a new link to choose your password for the Deutsch Für Alle admin portal:\n\n${link}\n\nThis replaces the previous link, which will no longer work. The link is just for you, so please don't forward it. Once your password is saved you'll land in the admin portal, where you can add your own teachers and staff.\n\nIf you weren't expecting this, you can ignore this email.\n\nDeutsch Für Alle\n${site}`,
  };
  return {
    subject: "Your Deutsch Für Alle admin login is ready",
    text: `Hi ${first},\n\nWe've set you up as an admin in the Deutsch Für Alle admin portal. To start, choose your own password here:\n\n${link}\n\nThe link is just for you, so please don't forward it. Once your password is saved you'll land in the admin portal. You'll see your own students there, and you can add your own teachers and staff from the Accounts tab.\n\nIf you weren't expecting this, you can ignore this email.\n\nDeutsch Für Alle\n${site}`,
  };
}
export function branchNameOk(v: unknown): string | null { const s = String(v ?? "").replace(/[\r\n<>]/g, " ").replace(/\s+/g, " ").trim(); return s.length >= 2 && s.length <= 80 ? s : null; }

/** Staff actions on one account: is that account in my team? Returns an error response body or null.
 *  Owner: any staff member (admins are managed with the pro_admin_* actions, except resend, which passes adminTarget). */
export async function teamGuard(db: any, scope: Scope | undefined, target: string, self: string, opts: { adminTarget?: boolean } = {}): Promise<{ status: number; body: Record<string, unknown> } | null> {
  if (!target) return null;   // the action itself answers "pick the account"
  const s = scope || NO_ACCESS_SCOPE;
  const adm = (await db.from("branches").select("id,kind").eq("admin_user", target).maybeSingle()).data;
  if (opts.adminTarget) return s.owner && adm && adm.kind === "admin" ? null : { status: 404, body: { error: "Admin not found." } };
  if (adm) return { status: 400, body: { error: s.owner ? "This account is an admin. Use the Admins tab." : "That account is not in your team." } };
  if (s.owner) return null;
  if (target === self) return { status: 400, body: { error: "That's your own account." } };
  const sp = (await db.from("staff_permissions").select("user_id,branch_id").eq("user_id", target).maybeSingle()).data;
  if (!sp || !(s.branches || []).includes(Number(sp.branch_id))) return { status: 404, body: { error: "That account is not in your team." } };
  return null;
}

type Json = (b: unknown, s?: number) => Response;
type Log = (db: any, uid: string | null, enrollmentId: number | null, action: string, summary: string, details?: Record<string, unknown>) => Promise<void>;
function logErr(action: string, uid: string | null, target: string | null, e: unknown) {
  const x = (e || {}) as { code?: string; message?: string; status?: number };
  try { console.error(JSON.stringify({ ev: "pro_error", action, by: uid, target, code: x.code || x.status || null, message: String(x.message || e || "").slice(0, 400) })); } catch (_) { /* never break the action */ }
}

/** Names for actor ids in a history list. A non-owner sees names only for their own team and the owner; anyone else
 *  (e.g. the team a moved student came from) shows as "Earlier team". `db` is the caller's scoped client. */
export async function actorNames(db: any, scope: Scope, ids: string[], label: (p: any) => string | null): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (!ids.length) return m;
  let show = ids;
  if (!scope.owner) {
    const team = new Set<string>((((await db.from("staff_permissions").select("user_id").in("user_id", ids)).data) || []).map((r: any) => String(r.user_id)));
    const own = new Set<string>((((await db.from("profiles").select("id").in("id", ids).eq("role", "admin")).data) || []).map((r: any) => String(r.id)));
    show = ids.filter((i) => team.has(i) || own.has(i));
    for (const i of ids) if (!show.includes(i)) m.set(i, "Earlier team");
  }
  const ps = show.length ? ((await db.from("profiles").select("id,username,full_name").in("id", show)).data || []) : [];
  for (const p of ps) m.set(p.id, label(p) || "Admin");
  return m;
}

/** Website registration leads of my team(s) (the database put each in the team of its link code). */
export async function listLeads(db: any, scope: Scope, perms: StaffPerms | null | undefined, body: any, json: Json): Promise<Response> {
  let q = db.from("registration_leads").select("id,created_at,name,phone,email,course,timing,message,branch_id,enrollment_id,is_test").order("created_at", { ascending: false }).limit(200);
  if (body.open) q = q.is("enrollment_id", null);
  const r = await q;
  if (r.error) { logErr("pro_leads", null, null, r.error); return json({ error: "Could not load the website leads. Try again." }, 500); }
  const rows = r.data || [];
  const contacts = scope.owner || !!scope.adminOf || !!(perms && perms.see_contacts && !perms.disabled);
  const eids = rows.map((x: any) => x.enrollment_id).filter(Boolean);
  const sids = new Map<number, string>(eids.length ? ((((await db.from("enrollments").select("id,student_id").in("id", eids)).data) || []) as any[]).map((e) => [Number(e.id), e.student_id]) : []);
  const bn = scope.owner ? new Map<number, string>(((((await db.from("branches").select("id,kind,name")).data) || []) as any[]).map((b) => [Number(b.id), b.kind === "owner" ? "You" : b.kind === "unassigned" ? "Unassigned" : b.name])) : null;
  return json({ ok: true, contacts, rows: rows.map((x: any) => ({
    id: x.id, created_at: x.created_at, name: x.name, course: x.course, timing: x.timing, message: x.message, is_test: !!x.is_test,
    phone: contacts ? x.phone : maskPhone(x.phone), email: x.email ? (contacts ? x.email : maskEmail(x.email)) : null,
    enrollment_id: x.enrollment_id || null, student_id: x.enrollment_id ? (sids.get(Number(x.enrollment_id)) || null) : null,
    ...(bn ? { branch_id: x.branch_id, branch_name: bn.get(Number(x.branch_id)) || null } : {}),
  })) });
}

/** Who am I (portal header + Accounts tab): owner flag, my branch, and for an admin their own link. */
/** The browser decides what a team admin may do from the explicit is_team_admin flag (never from the role string): true only for a staff login that owns a team row. */
/** The saved prefill and whether the owner confirmed the sync script passes the code (both site_settings rows). */
async function formSettings(db: any): Promise<{ pre: string | null; sync: boolean }> {
  const rows = ((await db.from("site_settings").select("key,value").in("key", ["reg_form_prefill", FORM_SYNC_KEY])).data || []) as { key: string; value: string }[];
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? null;
  return { pre: get("reg_form_prefill"), sync: get(FORM_SYNC_KEY) === "true" };
}

export async function branchMe(db: any, scope: Scope, site: string, json: Json): Promise<Response> {
  if (scope.owner) {
    const own = (await db.from("branches").select("id,code").eq("kind", "owner").maybeSingle()).data;
    const fs = await formSettings(db), pre = formLinkReady(fs.pre, fs.sync ? "true" : null);
    return json({ ok: true, owner: true, is_team_admin: false, branch: own ? { id: own.id, name: "Owner", kind: "owner", link: regLink(site, own.code), form_link: formLink(pre, own.code) } : null });
  }
  if (scope.adminOf) {
    const b = (await db.from("branches").select("id,name,code").eq("id", scope.adminOf).maybeSingle()).data;
    const fs = await formSettings(db), pre = formLinkReady(fs.pre, fs.sync ? "true" : null);
    return json({ ok: true, owner: false, admin: true, is_team_admin: true, branch: b ? { id: b.id, name: b.name, kind: "admin", link: regLink(site, b.code), form_link: formLink(pre, b.code) } : null });
  }
  return json({ ok: true, owner: false, admin: false, is_team_admin: false, branch: scope.branch ? { id: scope.branch, name: scope.name || null } : null });
}

/** Owner actions on admins/branches. Returns null when the action is not one of these. */
export async function handleBranch(db: any, body: any, uid: string, scope: Scope, ctx: { json: Json; site: string; log: Log; pingSheets?: () => void; perms?: StaffPerms | null }): Promise<Response | null> {
  const a = String(body.action || ""), { json } = ctx;
  // pro_admin_invite / pro_admin_resend reuse the staff invite steps in pro.ts
  if (a === "pro_admin_invite" || a === "pro_admin_resend") return null;
  if (!a.startsWith("pro_branch") && !a.startsWith("pro_admin_") && !["pro_reassign", "pro_reg_form", "pro_me", "pro_leads", "pro_lead_assign"].includes(a)) return null;
  if (a === "pro_me") return branchMe(db, scope, ctx.site, json);
  if (a === "pro_leads") return listLeads(db, scope, ctx.perms, body, json);
  if (!scope.owner) return json({ error: "Only the owner can do this." }, 403);

  if (a === "pro_branches") {
    const [brR, spR, enR, preR, pendR] = await Promise.all([
      db.from("branches").select("id,kind,name,admin_user,code,disabled,created_at").order("id"),
      db.from("staff_permissions").select("user_id,branch_id"),
      db.from("enrollments").select("branch_id,status").limit(20000),
      formSettings(db),
      db.rpc("invite_pending_ids"),
    ]);
    if (brR.error) { logErr(a, uid, null, brR.error); return json({ error: "Could not load. Try again." }, 500); }
    const brs = brR.data || [];
    const adminIds = new Set(brs.map((b: any) => b.admin_user).filter(Boolean));
    const team: Record<string, number> = {}, studs: Record<string, number> = {}, active: Record<string, number> = {};
    for (const s of spR.data || []) if (!adminIds.has(s.user_id)) team[s.branch_id] = (team[s.branch_id] || 0) + 1;
    for (const e of enR.data || []) { studs[e.branch_id] = (studs[e.branch_id] || 0) + 1; if (e.status === "active") active[e.branch_id] = (active[e.branch_id] || 0) + 1; }
    const ids = [...adminIds] as string[];
    const prof = new Map<string, any>(((ids.length ? (await db.from("profiles").select("id,username,full_name,role").in("id", ids)).data : []) || []).map((p: any) => [p.id, p]));
    const pending = new Set<string>(((pendR?.data as unknown[]) || []).map((x) => String(x)));
    const sends = new Map<string, string>(pending.size ? ((((await db.from("staff_invite_sends").select("user_id,sent_at").in("user_id", [...pending])).data) || []) as any[]).map((x) => [String(x.user_id), String(x.sent_at)]) : []);
    const pre = formLinkReady(preR?.pre, preR?.sync ? "true" : null);
    const rows = brs.map((b: any) => {
      const p = b.admin_user ? prof.get(b.admin_user) : null;
      return {
        id: b.id, kind: b.kind, name: b.name, disabled: !!b.disabled, created_at: b.created_at,
        admin: b.kind === "admin" ? (p ? { id: p.id, label: actorLabel(p), username: p.username, full_name: p.full_name, active: p.role === "staff", invite_pending: pending.has(p.id), invite_sent_at: sends.get(p.id) || null } : null) : null,
        team: team[b.id] || 0, students: studs[b.id] || 0, active: active[b.id] || 0,
        link: b.kind === "unassigned" ? null : regLink(ctx.site, b.code), form_link: b.kind === "unassigned" ? null : formLink(pre, b.code),
      };
    });
    return json({ ok: true, rows, form_prefill: preR?.pre || null, form_sync_ready: !!preR?.sync });
  }

  const bid = Number(body.branch_id);
  const loadBranch = async () => bid > 0 ? (await db.from("branches").select("*").eq("id", bid).maybeSingle()).data : null;

  if (a === "pro_branch_save") {
    const name = branchNameOk(body.name); if (!name) return json({ error: "Enter a name (2 to 80 letters)." }, 400);
    const b = await loadBranch(); if (!b || b.kind !== "admin") return json({ error: "Admin not found." }, 404);
    const up = await db.from("branches").update({ name, updated_at: new Date().toISOString() }).eq("id", bid).select("id").maybeSingle();
    if (up.error || !up.data) { logErr(a, uid, String(bid), up.error); return json({ error: "Could not save. Try again." }, 500); }
    await ctx.log(db, uid, null, "branch_renamed", `Admin branch "${b.name}" renamed to "${name}"`, { branch_id: bid });
    return json({ ok: true, name });
  }
  if (a === "pro_branch_code") {
    // new link code: the old link stops routing (its registrations go to Unassigned)
    const b = await loadBranch(); if (!b || (b.kind !== "admin" && b.kind !== "owner")) return json({ error: "Not found." }, 404);
    if (body.confirm !== "NEW LINK") return json({ error: "Type NEW LINK to confirm.", code: "confirm" }, 400);
    const code = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const up = await db.from("branches").update({ code, updated_at: new Date().toISOString() }).eq("id", bid).select("id,code").maybeSingle();
    if (up.error || !up.data) { logErr(a, uid, String(bid), up.error); return json({ error: "Could not make a new link. Try again." }, 500); }
    await ctx.log(db, uid, null, "branch_link_new", `New registration link for ${b.kind === "owner" ? "the owner" : b.name} (the old link no longer routes)`, { branch_id: bid });
    return json({ ok: true, link: regLink(ctx.site, up.data.code) });
  }
  if (a === "pro_admin_disable") {
    const b = await loadBranch(); if (!b || b.kind !== "admin") return json({ error: "Admin not found." }, 404);
    const on = !!body.on;
    const up = await db.from("branches").update({ disabled: on, updated_at: new Date().toISOString() }).eq("id", bid).select("id").maybeSingle();
    if (up.error || !up.data) { logErr(a, uid, String(bid), up.error); return json({ error: "Could not save. Try again." }, 500); }
    await ctx.log(db, uid, null, on ? "admin_disabled" : "admin_enabled", `Admin ${b.name} ${on ? "switched off (they and their team can't use the portal; their link sends registrations to Unassigned)" : "switched on"}`, { branch_id: bid });
    return json({ ok: true, disabled: on });
  }
  if (a === "pro_admin_remove") {
    // The login stays (as a website user); admin access ends; students and team stay in the branch for the owner to move.
    const b = await loadBranch(); if (!b || b.kind !== "admin") return json({ error: "Admin not found." }, 404);
    if (body.confirm !== "REMOVE") return json({ error: "Type REMOVE to confirm.", code: "confirm" }, 400);
    const who = b.admin_user;
    if (who) {
      const pr = (await db.from("profiles").update({ role: "user" }).eq("id", who).eq("role", "staff").select("id").maybeSingle());
      if (pr.error) { logErr(a, uid, who, pr.error); return json({ error: "Could not remove the admin. Try again." }, 500); }
    }
    const up = await db.from("branches").update({ admin_user: null, disabled: true, updated_at: new Date().toISOString() }).eq("id", bid).select("id").maybeSingle();
    if (up.error || !up.data) { logErr(a, uid, String(bid), up.error); return json({ error: "Could not remove the admin. Try again." }, 500); }
    await ctx.log(db, uid, null, "admin_removed", `Admin removed from ${b.name}${body.reason ? ". Reason: " + String(body.reason).slice(0, 300) : ""} (students and team stay in the branch until you move them)`, { branch_id: bid, user_id: who });
    return json({ ok: true });
  }
  if (a === "pro_reassign") {
    const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(Number).filter((x: number) => x > 0).slice(0, 500);
    if (!ids.length) return json({ error: "Pick at least one student." }, 400);
    const to = Number(body.to_branch); if (!(to > 0)) return json({ error: "Pick an admin (or yourself)." }, 400);
    const r = await db.rpc("enrollment_reassign", { p_ids: ids, p_branch: to, p_actor: uid, p_reason: body.reason ? String(body.reason).slice(0, 300) : null });
    if (r.error) {
      logErr(a, uid, null, r.error);
      const m = String(r.error.message || "");
      return /^DFA: /.test(m) ? json({ error: m.replace(/^DFA: /, "") }, 400) : json({ error: "Could not move the students. Nothing was changed." }, 500);
    }
    ctx.pingSheets?.();
    return json({ ok: true, moved: Number(r.data?.moved) || 0 });
  }
  if (a === "pro_lead_assign") {
    // give a website lead (usually from Unassigned) to a team; a lead that is already a student moves with the student instead
    const lid = String(body.lead_id || ""); if (!/^[0-9a-f-]{36}$/.test(lid)) return json({ error: "Lead not found." }, 404);
    const to = Number(body.to_branch);
    const tb = to > 0 ? (await db.from("branches").select("id,kind,name,disabled").eq("id", to).maybeSingle()).data : null;
    if (!tb || tb.kind === "unassigned" || tb.disabled) return json({ error: "Pick an active admin (or yourself)." }, 400);
    const ld = (await db.from("registration_leads").select("id,name,enrollment_id").eq("id", lid).maybeSingle()).data;
    if (!ld) return json({ error: "Lead not found." }, 404);
    if (ld.enrollment_id) return json({ error: "This lead is already a student. Move the student instead." }, 409);
    const up = await db.from("registration_leads").update({ branch_id: to, assigned_at: new Date().toISOString(), assigned_by: uid }).eq("id", lid).select("id").maybeSingle();   // explicit owner assignment: the only thing a later Google Form registration (same email/phone, no code) may inherit
    if (up.error || !up.data) { logErr(a, uid, lid, up.error); return json({ error: "Could not save. Try again." }, 500); }
    await ctx.log(db, uid, null, "lead_assigned", `Website lead ${ld.name} given to ${tb.kind === "owner" ? "your team" : tb.name}`, { lead_id: lid, branch_id: to });
    return json({ ok: true });
  }
  if (a === "pro_reg_form") {
    // the Google Form prefill base for the branch-code question (see tools/registration-branch-code.gs)
    const v = String(body.prefill || "").trim();
    if (v && !PREFILL_RE.test(v)) return json({ error: "Paste the prefilled form link that ends with entry.NUMBER= (see the setup note)." }, 400);
    const r = v ? await db.from("site_settings").upsert({ key: "reg_form_prefill", value: v, updated_at: new Date().toISOString() }) : await db.from("site_settings").delete().eq("key", "reg_form_prefill");
    if (r.error) { logErr(a, uid, null, r.error); return json({ error: "Could not save. Try again." }, 500); }
    // the sync-ready tick: only an explicit true turns the Google Form links on (missing = off); removing the prefill also turns them off
    const sync = body.sync_ready === true && !!v;
    const r2 = sync ? await db.from("site_settings").upsert({ key: FORM_SYNC_KEY, value: "true", updated_at: new Date().toISOString() }) : await db.from("site_settings").delete().eq("key", FORM_SYNC_KEY);
    if (r2.error) { logErr(a, uid, null, r2.error); return json({ error: "Could not save. Try again." }, 500); }
    await ctx.log(db, uid, null, "reg_form_prefill", (v ? "Google Form link for admin codes saved" : "Google Form link for admin codes removed") + (sync ? "; sync script passes the code: yes" : "; sync script passes the code: no (Google Form links hidden)"));
    return json({ ok: true, form_prefill: v || null, form_sync_ready: sync });
  }
  return json({ error: "unknown action" }, 400);
}

// deno test tests/staff-invite-r3.test.ts — QA round 3: the staff invite path (P0 "permission denied for schema private"), presets, batch attendance rows.
import { assert, assertEquals, assertFalse, assertMatch } from "jsr:@std/assert@1";
import { allowed, applyPreset, emptyPerms, PERM_KEYS, STAFF_PRESETS, batchLabel } from "../supabase/functions/admission/prologic.ts";
import { handlePro, setInviteMailer } from "../supabase/functions/admission/pro.ts";
import { OWNER_SCOPE } from "../supabase/functions/admission/branch.ts";

const src = (p: string) => Deno.readTextFileSync(new URL("../" + p, import.meta.url));
type Call = { table: string; op: string; args: unknown[]; chain: [string, unknown[]][] };
/** Fake service-role client. `answer` decides each table call; `auth` fakes auth.admin. */
function fakeDb(answer: (c: Call) => any, auth: Record<string, any> = {}) {
  const calls: Call[] = [], authCalls: { fn: string; args: unknown[] }[] = [];
  const rpc = (_fn: string, _args: unknown = {}) => Promise.resolve({ data: null, error: null });   // R4: invite_is_pending / invite_send_claim (the R4 file tests them)
  const builder = (table: string) => {
    const c: Call = { table, op: "", args: [], chain: [] };
    const run = () => Promise.resolve(answer(c));
    const b: any = new Proxy({}, { get(_t, k: string) {
      if (k === "then") return (res: any, rej: any) => run().then(res, rej);
      return (...args: unknown[]) => {
        if (["select", "insert", "update", "upsert", "delete"].includes(k) && !c.op) { c.op = k; c.args = args; calls.push(c); } else c.chain.push([k, args]);
        if (k === "maybeSingle" || k === "single") return run();
        return b;
      };
    } });
    return b;
  };
  const admin = new Proxy({}, { get: (_t, fn: string) => (...args: unknown[]) => { authCalls.push({ fn, args }); return Promise.resolve(auth[fn] ? auth[fn](...args) : { data: null, error: null }); } });
  return { calls, authCalls, from: builder, rpc, auth: { admin } };
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const ctx = { json, today: () => "2026-12-06", scope: OWNER_SCOPE };   // these tests act as the owner: explicit owner scope (a missing scope is no access)
const admin = { id: "admin-1" };
setInviteMailer(async () => "sent");   // R4: invites go out through our own mailer; the R4 file tests what is sent
const NEWID = "00000000-0000-0000-0000-0000000000aa";
const okAuth = { listUsers: () => ({ data: { users: [] } }), generateLink: () => ({ data: { user: { id: NEWID }, properties: { hashed_token: "HASHEDTOKEN" } }, error: null }), deleteUser: () => ({ error: null }) };
const answerOk = (c: Call) => c.table === "profiles" && c.op === "select" ? { data: { full_name: "Admin" } } : { data: null, error: null };
const upserts = (db: ReturnType<typeof fakeDb>) => db.calls.filter((c) => c.table === "staff_permissions" && c.op === "upsert");
const acts = (db: ReturnType<typeof fakeDb>) => db.calls.filter((c) => c.table === "admin_activity" && c.op === "insert").map((c) => c.args[0] as any);

Deno.test("R3 invite: auth user is created, profile promoted to staff as service role, nothing secret returned; default preset writes no permissions", async () => {
  const db = fakeDb(answerOk, okAuth);
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "TEST QA Staff", email: "Contact.DeutschFuralle+qastaff@gmail.com" }, admin, "admin", ctx);
  assertEquals(r!.status, 200); const b = await r!.json();
  assertEquals([b.ok, b.invited, b.id, b.preset], [true, true, NEWID, "none"]);
  assertEquals(db.authCalls.map((c) => c.fn), ["listUsers", "generateLink"]);
  assertEquals((db.authCalls[1].args[0] as any).email, "contact.deutschfuralle+qastaff@gmail.com", "email is lower-cased");
  const upd = db.calls.find((c) => c.table === "profiles" && c.op === "update")!;
  assertEquals(upd.args[0], { role: "staff", full_name: "TEST QA Staff" });
  assertEquals(upserts(db).length, 0, "no preset: the DB trigger already gave an all-off row");
  assertFalse(/link|token|password|otp/i.test(JSON.stringify(b)), "response carries no link, token or password");
  assertMatch(acts(db)[0].summary, /^Invited TEST QA Staff as staff \(preset: none, all permissions off\)$/);
});
function upers(db: ReturnType<typeof fakeDb>) { return upserts(db); }

Deno.test("R3 invite: Teacher and Front desk write exactly the server preset values (and nothing else), admin recorded as updated_by", async () => {
  for (const k of ["teacher", "front_desk"]) {
    const db = fakeDb(answerOk, okAuth);
    const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Preset Person", email: "p@example.com", preset: k, perms: { export: true, discounts_refunds: true } }, admin, "admin", ctx);
    const b = await r!.json(); assertEquals(r!.status, 200); assertEquals(b.preset, k);
    const u = upserts(db); assertEquals(u.length, 1);
    const row = u[0].args[0] as any, want = applyPreset(k);
    assertEquals(row.user_id, NEWID); assertEquals(row.updated_by, "admin-1"); assertEquals(row.disabled, false);
    for (const p of PERM_KEYS) assertEquals(row[p], want[p], `${k}.${p}`);
    assertFalse(row.export || row.discounts_refunds, "a forged perms field in the request is ignored");
    assertEquals(b.perms, want);
  }
});
Deno.test("R3 invite: unknown preset, bad name or bad email are refused before anything is created", async () => {
  for (const body of [{ preset: "admin" }, { preset: "__proto__" }, { preset: "constructor" }, { full_name: "x" }, { email: "nope" }]) {
    const db = fakeDb(answerOk, okAuth);
    const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Valid Name", email: "v@example.com", ...body }, admin, "admin", ctx);
    assertEquals(r!.status, 400, JSON.stringify(body)); assertEquals(db.authCalls.length, 0); assertEquals(db.calls.filter((c) => c.op !== "select").length, 0);
  }
});
Deno.test("R3 invite: an email that already has a login is refused (409) and never invited twice", async () => {
  const db = fakeDb(answerOk, { ...okAuth, listUsers: () => ({ data: { users: [{ id: "u9", email: "Dup@Example.com" }] } }) });
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Dup Person", email: "dup@example.com" }, admin, "admin", ctx);
  assertEquals(r!.status, 409); assertFalse(db.authCalls.some((c) => c.fn === "generateLink"));
});
Deno.test("R3 invite: if promoting fails, the login this call created is removed, the error is plain, and the failure is logged", async () => {
  const db = fakeDb((c) => c.table === "profiles" && c.op === "update" ? { error: { code: "42501", message: "permission denied for schema private" } } : answerOk(c), okAuth);
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Half Made", email: "half@example.com", preset: "teacher" }, admin, "admin", ctx);
  assertEquals(r!.status, 500); const b = await r!.json();
  assertFalse(/private|permission denied|schema/i.test(b.error), "no SQL text reaches the browser");
  assertEquals(db.authCalls.filter((c) => c.fn === "deleteUser").map((c) => c.args[0]), [NEWID]);
  assertEquals(upserts(db).length, 0); assertEquals(acts(db)[0].action, "staff_invite_failed"); assertMatch(acts(db)[0].summary, /nothing was kept/);
});
Deno.test("R3 invite: if the cleanup also fails the admin is told a login was left behind", async () => {
  const db = fakeDb((c) => c.table === "profiles" && c.op === "update" ? { error: { message: "x" } } : answerOk(c), { ...okAuth, deleteUser: () => ({ error: { message: "nope" } }) });
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Half Made", email: "half@example.com" }, admin, "admin", ctx);
  assertEquals(r!.status, 500); assertMatch((await r!.json()).error, /left behind/);
});
Deno.test("R3 invite: a failed preset write still invites (all off) and says so", async () => {
  const db = fakeDb((c) => c.table === "staff_permissions" && c.op === "upsert" ? { error: { message: "x" } } : answerOk(c), okAuth);
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Preset Fail", email: "pf@example.com", preset: "front_desk" }, admin, "admin", ctx);
  const b = await r!.json(); assertEquals(r!.status, 200); assertEquals(b.preset, "none"); assertEquals(b.perms, emptyPerms()); assertMatch(b.warning, /preset could not be saved/);
});
Deno.test("R3 presets action: returns the server values; staff can never call invite or presets", async () => {
  const db = fakeDb(answerOk);
  const r = await handlePro(db, { action: "pro_staff_presets" }, admin, "admin", ctx); const b = await r!.json();
  assertEquals(b.presets.none, emptyPerms()); for (const k of Object.keys(STAFF_PRESETS)) assertEquals(b.presets[k], applyPreset(k)); assertEquals(b.keys, [...PERM_KEYS]);
  for (const a of ["pro_staff_invite", "pro_staff_presets"]) { const all = { ...emptyPerms() }; for (const k of PERM_KEYS) all[k] = true; assertFalse(allowed("staff", a, all), a + " stays admin-only"); assert(allowed("admin", a)); }
});
Deno.test("R3 root cause guard: edge-function code never touches schema private; migrations never grant it to API roles; the guard checks the caller first", () => {
  const fn = ["index", "pro", "prologic"].map((f) => src(`supabase/functions/admission/${f}.ts`)).join("\n");
  assertFalse(/schema\(\s*["']private["']\s*\)|rpc\(\s*["']private\./.test(fn), "service role never needs schema private");
  for (const f of [...Deno.readDirSync(new URL("../supabase/migrations/", import.meta.url))].map((e) => e.name).filter((n) => n.endsWith(".sql"))) {
    const sql = src("supabase/migrations/" + f);
    assertFalse(/grant\s+(usage|all)[^;]*on\s+schema\s+private\s+to\s+[^;]*\b(anon|authenticated|service_role|public)\b/i.test(sql), f + " grants schema private");
  }
  const mig = src("supabase/migrations/20261125220000_staff_invite_fix.sql");
  assertMatch(mig, /if new\.role is distinct from old\.role and current_user = 'authenticated' then\s+if not private\.is_admin\(\)/);
  assertFalse(/\bgrant\b/i.test(mig.replace(/--.*$/gm, "")), "the fix grants nothing");
});
Deno.test("R3 activity: a whole-class attendance save shows 'Batch: CODE (N students)', no student names", () => {
  const row = { summary: "Attendance saved for A1N-2611 on 24 Nov 2026: 3 present, 1 late, 1 absent, 1 excused", details: { batch_id: 4, present: 3, late: 1, absent: 1, excused: 1 } };
  assertEquals(batchLabel(row, new Map([[4, "A1N-2611"]])).text, "Batch: A1N-2611 (6 students)");
  assertEquals(batchLabel({ ...row, details: { ...row.details, batch_id: 99, present: 1, late: 0, absent: 0, excused: 0 } }, new Map()).text, "Batch: A1N-2611 (1 student)", "falls back to the code in the summary if the batch was deleted");
  assertEquals(batchLabel({ summary: "x", details: {} }, new Map()).text, "Batch: (deleted) (0 students)");
});
Deno.test("R3 pro_activity: the batch label is added to attendance_saved rows only", async () => {
  const rows = [
    { id: 1, enrollment_id: null, actor: null, actor_name: "T", action: "attendance_saved", summary: "Attendance saved for A1N-2611 on 24 Nov 2026: 2 present, 0 late, 0 absent", details: { batch_id: 4, present: 2, late: 0, absent: 0, excused: 0 }, created_at: "2026-11-24T10:00:00Z" },
    { id: 2, enrollment_id: 7, actor: null, actor_name: "T", action: "note", summary: "Note added", details: {}, created_at: "2026-11-24T09:00:00Z" },
  ];
  const db = fakeDb((c) => c.table === "admin_activity" ? { data: rows } : c.table === "batches" ? { data: [{ id: 4, code: "A1N-2611" }] } : c.table === "enrollments" ? { data: [{ id: 7, full_name: "Ali", student_id: "DFA-1" }] } : { data: [], error: null });
  const r = await handlePro(db, { action: "pro_activity", kind: "attendance", limit: 50 }, admin, "admin", ctx); const b = await r!.json();
  assertEquals(b.rows[0].batch.text, "Batch: A1N-2611 (2 students)"); assertEquals(b.rows[0].student, null); assertEquals(b.rows[1].batch, undefined); assertEquals(b.rows[1].student.student_id, "DFA-1");
});

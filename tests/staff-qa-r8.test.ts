// deno test tests/staff-qa-r8.test.ts — R8: safe file-job errors on the Files row; Cancel during Save must not close the dialog.
import { assert, assertEquals, assertFalse, assertMatch } from "jsr:@std/assert@1";
import { allowed, applyPreset, sanitizeJobError, visibleJobErrors, STAFF_DOC_ERR, JOB_ERR_MAX, ACTION_PERM } from "../supabase/functions/admission/prologic.ts";
import { handlePro } from "../supabase/functions/admission/pro.ts";
import { OWNER_SCOPE } from "../supabase/functions/admission/branch.ts";

const src = (p: string) => Deno.readTextFileSync(new URL("../" + p, import.meta.url));
const TEACHER = applyPreset("teacher");
const DESK = applyPreset("front_desk");
type Call = { table: string; op: string; args: unknown[]; chain: [string, unknown[]][] };
function fakeDb(answer: (c: Call) => any) {
  const calls: Call[] = [];
  const builder = (table: string) => {
    const c: Call = { table, op: "", args: [], chain: [] };
    const run = () => Promise.resolve(answer(c));
    const b: any = new Proxy({}, { get(_t, k: string) {
      if (k === "then") return (res: any, rej: any) => run().then(res, rej);
      return (...args: unknown[]) => {
        if (["select", "insert", "update", "upsert", "delete"].includes(k) && !c.op) { c.op = k; c.args = args; calls.push(c); }
        else c.chain.push([k, args]);
        if (k === "maybeSingle" || k === "single") return run();
        return b;
      };
    } });
    return b;
  };
  return { calls, from: builder, rpc: () => Promise.resolve({ data: null }) };
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const ctx = { json, today: () => "2026-12-07", perms: TEACHER };
const admin = { id: "00000000-0000-0000-0000-00000000000a" };
const staff = { id: "00000000-0000-0000-0000-00000000000b" };
const JOBS = [
  { enrollment_id: 7, kind: "admission", status: "error", last_error: "Sending failed: 550 ali.khan@gmail.com\n    at send (mailer.ts:10)\n    at run (index.ts:40)" },
  { enrollment_id: 7, kind: "receipt", status: "error", last_error: "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.aaaaaaaabb.cccccccccc sk_live_ABCDEFdeadbeef" },
  { enrollment_id: 7, kind: "welcome", status: "done", last_error: null },
  { enrollment_id: 8, kind: "welcome", status: "pending", last_error: "temporary timeout" },
  { enrollment_id: 8, kind: "admission", status: "skipped", last_error: "emails off" },
];

Deno.test("R8: sanitizeJobError drops stacks and secrets, and truncates", () => {
  const s = sanitizeJobError("Sending failed: 550 ali.khan@gmail.com\n    at send (mailer.ts:10)\n    at run (index.ts:40)");
  assertFalse(/ at send /.test(s));
  assert(s.includes("550"));
  const tok = sanitizeJobError("Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.aaaaaaaabb.cccccccccc and sk_live_ABCDEFdeadbeef");
  assertFalse(/eyJ/.test(tok));
  assertFalse(/sk_live_/.test(tok));
  assertMatch(tok, /\[token\]|\[redacted\]/);
  const long = "word ".repeat(80);
  const cut = sanitizeJobError(long);
  assert(cut.length <= JOB_ERR_MAX && cut.endsWith("…"));
  assertEquals(sanitizeJobError(""), "");
  assertEquals(sanitizeJobError(null), "");
});

Deno.test("R8: visibleJobErrors — staff get the fixed sentence; no receipt without money; skipped jobs stay hidden", () => {
  const raw = JOBS.filter((j) => j.enrollment_id === 7);
  const staffView = visibleJobErrors(raw, "staff", false);
  assertEquals(staffView.map((j) => j.kind), ["admission"]);
  assertEquals(staffView[0].last_error, STAFF_DOC_ERR);
  assertFalse(JSON.stringify(staffView).includes("ali.khan"));
  const adminView = visibleJobErrors(raw, "admin", true);
  assertEquals(adminView.map((j) => j.kind).sort(), ["admission", "receipt"]);
  assert(adminView.find((j) => j.kind === "admission")!.last_error.includes("550"));
  assertFalse(/eyJ|sk_live_/.test(JSON.stringify(adminView)));
  assertEquals(visibleJobErrors(JOBS.filter((j) => j.enrollment_id === 8), "admin").map((j) => j.kind), ["welcome"]);
});

Deno.test("R8: pro_doc_jobs is allowed for anyone who can already see the student row", () => {
  assertEquals(ACTION_PERM.pro_doc_jobs, "view_students");
  assert(allowed("admin", "pro_doc_jobs", null));
  assert(allowed("staff", "pro_doc_jobs", TEACHER));
  assertFalse(allowed("staff", "pro_doc_jobs", { ...TEACHER, view_students: false }));
  assertFalse(allowed("staff", "pro_doc_jobs", { ...TEACHER, disabled: true }));
});

Deno.test("R8: pro_doc_jobs returns sanitised errors, keyed by enrollment, and hides receipt jobs without money", async () => {
  const db = fakeDb((c) => c.table === "doc_jobs" ? { data: JOBS } : { data: null });
  const r = await handlePro(db, { action: "pro_doc_jobs", ids: [7, 8] }, admin, "admin", { ...ctx, scope: OWNER_SCOPE });
  assert(r); const b = await r.json();
  assertEquals(r.status, 200); assert(b.ok);
  assertEquals(b.jobs["7"].map((j: any) => j.kind).sort(), ["admission", "receipt"]);
  assertEquals(b.jobs["7"].find((j: any) => j.kind === "admission").label, "Admission form");
  assertFalse(JSON.stringify(b).includes("eyJ") || JSON.stringify(b).includes("sk_live_"));
  assertEquals(b.jobs["8"].map((j: any) => j.kind), ["welcome"]);
  const r2 = await handlePro(db, { action: "pro_doc_jobs", ids: [7] }, staff, "staff", { ...ctx, perms: TEACHER });
  const b2 = await r2!.json();
  assertEquals(b2.jobs["7"].map((j: any) => j.kind), ["admission"]);
  assertEquals(b2.jobs["7"][0].last_error, STAFF_DOC_ERR);
  const r3 = await handlePro(db, { action: "pro_doc_jobs", ids: [7] }, staff, "staff", { ...ctx, perms: DESK });
  const b3 = await r3!.json();
  assert(b3.jobs["7"].some((j: any) => j.kind === "receipt"));
  assertEquals(b3.jobs["7"].find((j: any) => j.kind === "receipt").last_error, STAFF_DOC_ERR);
  const empty = await (await handlePro(db, { action: "pro_doc_jobs", ids: [] }, admin, "admin", { ...ctx, scope: OWNER_SCOPE }))!.json();
  assertEquals(empty, { ok: true, jobs: {} });
});

Deno.test("R8c: pro_staff_perms is idempotent and returns the stored flags", async () => {
  const teacher = applyPreset("teacher");
  let upserts = 0;
  const dbSame = fakeDb((c) => {
    if (c.table === "profiles" && c.op === "select") return { data: { role: "staff", username: "sara", full_name: "Sara" } };
    if (c.table === "staff_permissions" && c.op === "select") return { data: { user_id: "t-3", ...teacher } };
    if (c.table === "staff_permissions" && c.op === "upsert") { upserts++; return { data: null, error: null }; }
    return { data: null, error: null };
  });
  const r1 = await handlePro(dbSame, { action: "pro_staff_perms", user_id: "t-3", perms: teacher, disabled: false }, admin, "admin", { ...ctx, scope: OWNER_SCOPE });
  const b1 = await r1!.json();
  assertEquals(r1!.status, 200);
  assert(b1.ok);
  assertEquals(b1.disabled, false);
  assertEquals(b1.perms.view_students, true);
  assertEquals(b1.perms.batches, true);
  assertEquals(b1.perms.record_payments, false);
  assertEquals(upserts, 0, "a matching save does not write again");

  const stored = { user_id: "t-3", ...teacher };
  const dbWrite = fakeDb((c) => {
    if (c.table === "profiles" && c.op === "select") return { data: { role: "staff", username: "sara", full_name: "Sara" } };
    if (c.table === "staff_permissions" && c.op === "select") {
      const wrote = dbWrite.calls.some((x) => x.table === "staff_permissions" && x.op === "upsert");
      return { data: wrote ? stored : { user_id: "t-3" } };
    }
    if (c.table === "staff_permissions" && c.op === "upsert") return { data: null, error: null };
    return { data: null, error: null };
  });
  const r2 = await handlePro(dbWrite, { action: "pro_staff_perms", user_id: "t-3", perms: teacher, disabled: false }, admin, "admin", { ...ctx, scope: OWNER_SCOPE });
  const b2 = await r2!.json();
  assertEquals(r2!.status, 200);
  assert(b2.ok);
  assertEquals(b2.perms.view_students, true);
  assertEquals(b2.perms.attendance, true);
  assertEquals(b2.disabled, false);
  assert(dbWrite.calls.some((c) => c.table === "staff_permissions" && c.op === "upsert"), "a real change is written");
  assert(dbWrite.calls.filter((c) => c.table === "staff_permissions" && c.op === "select").length >= 2, "the stored row is re-read after the write");
});

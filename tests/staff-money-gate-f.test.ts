// deno test tests/staff-money-gate-f.test.ts — money gate follow-ups F1–F5 (Head of Tech, round 18).
// The key staff profile here has EVERY non-money flag ON and the two money flags (record_payments, discounts_refunds) OFF.
import { assert, assertEquals, assertFalse, assertMatch } from "jsr:@std/assert@1";
import {
  allowed, applyPreset, canSeeMoney, denyMessage, docsNoMoney, emptyPerms, isMoneyActivity, mailItemsNoMoney, mailRowsNoMoney, needsMoney,
  NEEDS_MONEY_MSG, PERM_KEYS, resendNeedsMoney, reminderInputs, isMissingTable, searchOr, shapeStudentInfoGet, stripMoney, type PermKey, type StaffPerms,
} from "../supabase/functions/admission/prologic.ts";
import { handlePro } from "../supabase/functions/admission/pro.ts";

const src = (p: string) => Deno.readTextFileSync(new URL("../" + p, import.meta.url));
const IDX = src("supabase/functions/admission/index.ts"), PRO = src("supabase/functions/admission/pro.ts");
const MIG = src("supabase/migrations/20261126100000_student_fee_pause.sql");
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
  return { calls, from: builder, rpc: () => Promise.resolve({ data: null }), storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: { signedUrl: "https://x" } }) }) } };
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const staff = { id: "00000000-0000-0000-0000-00000000000b" };
const ctxFor = (perms: StaffPerms | null) => ({ json, today: () => "2026-12-06", perms });
const on = (...ks: PermKey[]) => { const p = emptyPerms(); for (const k of ks) p[k] = true; return p; };
/** every non-money flag ON, money flags OFF */
const NOMONEY = on(...PERM_KEYS.filter((k) => k !== "record_payments" && k !== "discounts_refunds"));
const DESK = applyPreset("front_desk"), TEACHER = applyPreset("teacher");

Deno.test("F0: the test profile has every non-money flag on and no money access", () => {
  assertEquals(PERM_KEYS.filter((k) => !NOMONEY[k]).sort(), ["discounts_refunds", "record_payments"]);
  assertFalse(canSeeMoney("staff", NOMONEY)); assert(canSeeMoney("staff", DESK));
});

// ---- F1 -------------------------------------------------------------------------------------------
Deno.test("F1: the pause moves to student_fee_pause with money-gated RLS; old columns dropped only after the copy", () => {
  assertMatch(MIG, /create table if not exists public\.student_fee_pause/);
  assertMatch(MIG, /private\.is_admin\(\) or private\.staff_can\('record_payments'\) or \(private\.staff_can\('reminders'\) and private\.can_see_money\(\)\)/);
  for (const p of ["fee_pause_select", "fee_pause_ins", "fee_pause_upd"]) assertMatch(MIG, new RegExp(`create policy ${p} on public\\.student_fee_pause .*can_fee_pause`));
  const copy = MIG.indexOf("insert into public.student_fee_pause"), drop = MIG.indexOf("alter table public.student_meta drop column if exists reminders_paused");
  assert(copy > 0 && drop > copy, "copy first, then drop");
  // student_meta_guard no longer mentions the pause; the pause guard lives on the new table
  const guard = MIG.slice(MIG.indexOf("create or replace function private.student_meta_guard"), MIG.indexOf("create or replace function private.student_meta_activity"));
  assertFalse(/reminders_paused|pause_reason/.test(guard)); assertMatch(MIG, /student_fee_pause_guard[\s\S]*not private\.can_fee_pause_write\(\)/);
});
Deno.test("F1: readers and writers use student_fee_pause (cron, pro_reminders, UI); nothing reads the pause from student_meta", async () => {
  assertMatch(IDX, /db\.from\("student_meta"\)\.select\("enrollment_id,is_test"\)/);
  assertMatch(IDX, /db\.from\("student_fee_pause"\)\.select\("enrollment_id,reminders_paused,reminders_paused_until"\)/);
  assertMatch(IDX, /isPaused\(pauses\.get\(e\.id\), t\)/);
  for (const f of [IDX, PRO, src("assets/dfa-admin-pro.js"), src("assets/dfa-admin.js")]) assertFalse(/student_meta[^\n]{0,120}reminders_paused/.test(f), "no student_meta pause read/write left");
  const db = fakeDb((c) => {
    if (c.table === "enrollments") return { data: [{ id: 1, full_name: "TEST A", student_id: "DFA-2026-0001", status: "active", balance_due: 5000, due_date: "2026-12-20", reminder_stage: 0 }] };
    if (c.table === "site_settings") return { data: { value: "on" } };
    if (c.table === "student_fee_pause") return { data: [{ enrollment_id: 1, reminders_paused: true, reminders_paused_until: null, pause_reason: "Salary on 5th" }] };
    if (c.table === "student_meta") return { data: [{ enrollment_id: 1, is_test: false, tags: [] }] };
    return { data: [] };
  });
  const r = await (await handlePro(db, { action: "pro_reminders" }, staff, "staff", ctxFor(DESK)))!.json();
  assertEquals(r.rows[0].paused, true); assertEquals(r.rows[0].pause_reason, "Salary on 5th"); assertEquals(r.rows[0].next, null);
  assert(db.calls.some((c) => c.table === "student_fee_pause" && c.op === "select"));
});

// ---- F2 / F3 --------------------------------------------------------------------------------------
Deno.test("F2: reminders need money access too (server); F3: payment slips need money access on top of open_payment_slips", () => {
  for (const a of ["pro_reminders", "pro_proof_url"]) {
    assert(needsMoney(a), a);
    assertFalse(allowed("staff", a, NOMONEY), a + ": every non-money flag on is not enough");
    assertEquals(denyMessage(a, NOMONEY), NEEDS_MONEY_MSG);
    assert(allowed("staff", a, DESK), a + ": Front desk (record_payments) keeps it");
    assert(allowed("admin", a, null));
    assertFalse(allowed("staff", a, { ...DESK, disabled: true }));
  }
  assert(allowed("staff", "pro_reminders", on("reminders", "discounts_refunds")));
  assertFalse(allowed("staff", "pro_reminders", on("reminders")));
  assert(allowed("staff", "pro_proof_url", on("open_payment_slips", "discounts_refunds")));
  assertFalse(allowed("staff", "pro_proof_url", on("open_payment_slips")));
  assertFalse(allowed("staff", "pro_reminders", TEACHER));
  // other NOMONEY actions are unaffected
  for (const a of ["pro_students", "pro_email_log", "docs_status", "student_info_get", "pro_activity"]) assert(allowed("staff", a, NOMONEY), a);
  assertMatch(IDX, /if \(!allowed\(role, String\(body\.action \|\| ""\), perms\)\) return json\(\{ error: role === "staff" \? denyMessage/);
});

// ---- F4 -------------------------------------------------------------------------------------------
Deno.test("F4: student_info_get history is kind='student_info' only without money", () => {
  const raw = { ok: true, fields: [], registration: {}, overrides: {}, effective: {}, history: [
    { kind: "student_info", old_values: { name: "A" }, new_values: { name: "B" } },
    { kind: "payment_correct", old_values: { amount: 1 }, new_values: { amount: 2 } },
    { kind: "payment_void", old_values: { amount: 1 }, new_values: { voided: true } },
  ] };
  assertEquals(shapeStudentInfoGet(raw, "staff", NOMONEY).history.map((h: any) => h.kind), ["student_info"]);
  assertEquals(shapeStudentInfoGet(raw, "staff", on("edit_student_info")).history.map((h: any) => h.kind), ["student_info"]);
  assertEquals(shapeStudentInfoGet(raw, "staff", DESK).history.length, 3);
  assertEquals(shapeStudentInfoGet(raw, "admin", null).history.length, 3);
});
Deno.test("F4: MONEY_ACTIVITY also catches 'Fee reminders paused/resumed' rows; pro_activity drops them without money", async () => {
  assert(isMoneyActivity("reminders_paused")); assert(isMoneyActivity("reminders_resumed")); assert(isMoneyActivity("reminder_schedule"));
  assert(isMoneyActivity("tags", "Fee reminders paused until 05 Dec 2026: owes 40000 promised friday"), "caught by the summary too");
  assert(isMoneyActivity("other", "Fee reminders resumed"));
  assertFalse(isMoneyActivity("batch_assigned", "Batch A1N-2612")); assertFalse(isMoneyActivity("note_added", "Note added"));
  const rows = [
    { id: 1, enrollment_id: 1, action: "reminders_paused", summary: "Fee reminders paused: owes 40000 promised friday", created_at: "2026-12-06T10:00:00Z" },
    { id: 2, enrollment_id: 1, action: "reminders_resumed", summary: "Fee reminders resumed", created_at: "2026-12-06T09:00:00Z" },
    { id: 3, enrollment_id: 1, action: "batch_assigned", summary: "Batch A1N-2612", created_at: "2026-12-06T08:00:00Z" },
  ];
  const mk = () => fakeDb((c) => c.table === "admin_activity" ? { data: rows } : { data: [] });
  const st = await (await handlePro(mk(), { action: "pro_activity", kind: "x" }, staff, "staff", ctxFor(NOMONEY)))!.json();
  assertEquals(st.rows.map((r: any) => r.action), ["batch_assigned"]); assertFalse(JSON.stringify(st).includes("40000"));
  const dk = await (await handlePro(mk(), { action: "pro_activity", kind: "x" }, staff, "staff", ctxFor(DESK)))!.json();
  assertEquals(dk.rows.length, 3);
});
Deno.test("F4: pro_email_log hides receipt, reminder and adjustment mails (and receipt items) without money", async () => {
  const log = [
    { id: 1, enrollment_id: 1, kind: "payment", items: ["receipt"], status: "sent", created_at: "2026-12-06T10:00:00Z" },
    { id: 2, enrollment_id: 1, kind: "reminder-2", items: ["reminder"], status: "sent", created_at: "2026-12-06T09:00:00Z" },
    { id: 3, enrollment_id: 1, kind: "reminder-manual", items: ["reminder"], status: "sent", created_at: "2026-12-06T08:00:00Z" },
    { id: 4, enrollment_id: 1, kind: "adjustment", items: ["adj:5"], status: "sent", created_at: "2026-12-06T07:00:00Z" },
    { id: 5, enrollment_id: 1, kind: "welcome", items: ["admission", "receipt"], status: "sent", created_at: "2026-12-06T06:00:00Z" },
    { id: 6, enrollment_id: 1, kind: "certificate", items: ["certificate"], status: "sent", created_at: "2026-12-06T05:00:00Z" },
  ];
  const mk = () => fakeDb((c) => c.table === "email_log" ? { data: log } : { data: [] });
  const st = await (await handlePro(mk(), { action: "pro_email_log" }, staff, "staff", ctxFor(NOMONEY)))!.json();
  assertEquals(st.rows.map((r: any) => r.kind), ["welcome", "certificate"]);
  assertEquals(st.rows[0].items, ["admission"], "the receipt item is removed from the welcome mail");
  const dk = await (await handlePro(mk(), { action: "pro_email_log" }, staff, "staff", ctxFor(DESK)))!.json();
  assertEquals(dk.rows.length, 6); assertEquals(dk.rows[4].items, ["admission", "receipt"]);
  // the legacy per-student email_log action does the same
  assertMatch(IDX, /return json\(\{ log: money \? rows : mailRowsNoMoney\(rows\) \}\);/);
  assertEquals(mailRowsNoMoney(log).length, 2);
});

// ---- F5 -------------------------------------------------------------------------------------------
Deno.test("F5: invoice_no and 'Receipt N' items are hidden from non-money staff", async () => {
  const s = stripMoney({ id: 1, full_name: "TEST A", invoice_no: "INV-2026-0001", last_docs_sent_items: "admission, receipt, Fee receipt INV-2026-0002, Receipt 2, certificate" });
  assertFalse("invoice_no" in s); assertEquals(s.last_docs_sent_items, "admission, certificate");
  assertEquals(s.has_docs, true, "documents buttons still know the student has documents"); assertEquals(stripMoney({ invoice_no: null }).has_docs, false);
  assertEquals(stripMoney({ last_docs_sent_items: "receipt" }).last_docs_sent_items, null);
  assertEquals(mailItemsNoMoney(["Receipt 1", "receipt:INV-1", "admission", "reminder"]), ["admission"]);
  const d = docsNoMoney({ ok: true, invoice_no: "INV-2026-0001", admission: true, receipt: true, ready: true, jobs: [{ kind: "admission" }, { kind: "receipt" }], built: "INV-2026-0002", items: ["admission", "receipt"] });
  assertFalse("invoice_no" in d); assertFalse("receipt" in d); assertEquals(d.jobs.map((j: any) => j.kind), ["admission"]); assertEquals(d.built, "document"); assertEquals(d.items, ["admission"]);
  assertFalse(JSON.stringify(d).includes("INV-"));
  assert(resendNeedsMoney(["admission", "receipt"])); assert(resendNeedsMoney(["reminder"])); assertFalse(resendNeedsMoney(["admission", "certificate"]));
  // search: no partial invoice match without money (it would tell who paid)
  assertFalse(searchOr("INV-2026", "staff", false).includes("invoice_no")); assert(searchOr("INV-2026", "staff", true).includes("invoice_no"));
  // wiring in index.ts: docs_status / resend / email_log
  assertMatch(IDX, /const money = canSeeMoney\(role, perms\), noMoney = \(r: any\) => money \? r : docsNoMoney\(r\);/);
  assertMatch(IDX, /if \(!money && resendNeedsMoney\(items\)\) return json\(\{ error: NEEDS_MONEY_MSG \}, 403\);/);
  // pro_students rows for NOMONEY: no invoice_no
  const db = fakeDb((c) => c.table === "enrollments" ? (c.chain.some(([k]) => k === "range") ? { data: [{ id: 1, full_name: "TEST A", invoice_no: "INV-2026-0001", last_docs_sent_items: "admission, receipt" }], count: 1 } : { data: [] }) : { data: [] });
  const st = await (await handlePro(db, { action: "pro_students", filter: "all", page: 0, size: 25, q: "INV" }, staff, "staff", ctxFor(NOMONEY)))!.json();
  assertFalse(JSON.stringify(st.rows).includes("INV-")); assertEquals(st.rows[0].last_docs_sent_items, "admission");
});

// ---- round 19: F6–F9 + activity ------------------------------------------------------------------------
Deno.test("F6: pause writes are admin OR (reminders AND money); record_payments alone only reads", () => {
  assertMatch(MIG, /create or replace function private\.can_fee_pause_write\(\)[\s\S]*select private\.is_admin\(\) or \(private\.staff_can\('reminders'\) and private\.can_see_money\(\)\)/);
  assertMatch(MIG, /create policy fee_pause_ins on public\.student_fee_pause for insert to authenticated with check \(\(select private\.can_fee_pause_write\(\)\)\);/);
  assertMatch(MIG, /create policy fee_pause_upd on public\.student_fee_pause for update to authenticated using \(\(select private\.can_fee_pause_write\(\)\)\) with check \(\(select private\.can_fee_pause_write\(\)\)\);/);
  assertMatch(MIG, /create policy fee_pause_select on public\.student_fee_pause for select to authenticated using \(\(select private\.can_fee_pause\(\)\)\);/, "reads unchanged");
  assertMatch(MIG, /not private\.can_fee_pause_write\(\) then\s+raise exception 'You cannot change reminder pauses\.'/, "the guard trigger uses the write rule too");
  // the UI only offers pause/resume with reminders AND money (same rule)
  assertMatch(src("assets/dfa-admin-pro.js"), /if\(!can\('reminders'\)\|\|!money\(\)\)hide\.push\('\[data-p=pause\]','\[data-p=resume\]'\);/);
});
Deno.test("F7: student_meta insert/update policies no longer accept reminders", () => {
  const f7 = MIG.slice(MIG.indexOf("-- F7:"), MIG.indexOf("-- Only after the copy above"));
  assertMatch(f7, /create policy meta_staff_ins on public\.student_meta for insert to authenticated\s+with check \(\(select private\.is_admin\(\)\) or \(select private\.staff_can\('notes_tags'\)\)\);/);
  assertMatch(f7, /create policy meta_staff_upd on public\.student_meta for update to authenticated\s+using \(\(select private\.is_admin\(\)\) or \(select private\.staff_can\('notes_tags'\)\)\)\s+with check \(\(select private\.is_admin\(\)\) or \(select private\.staff_can\('notes_tags'\)\)\);/);
  assertFalse(/reminders/.test(f7.replace(/^--.*$/gm, "")), "no reminders in the F7 policies");
});
Deno.test("F8: the reminder run aborts (logged, nothing sent) when the TEST or pause read fails; a not-yet-created pause table is 'no pauses'", () => {
  const ok = { data: [{ enrollment_id: 1, is_test: true }], error: null }, pz = { data: [{ enrollment_id: 2, reminders_paused: true }], error: null };
  const a = reminderInputs(ok, pz); assertEquals(a.abort, null); assert(a.metas.get(1).is_test); assert(a.pauses.get(2).reminders_paused); assertFalse(a.pauseTableMissing);
  assertEquals(reminderInputs({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } }, pz).abort, "test_query");
  assertEquals(reminderInputs(null, pz).abort, "test_query");
  assertEquals(reminderInputs(ok, { data: null, error: { code: "57014", message: "timeout" } }).abort, "pause_query");
  assertEquals(reminderInputs(ok, { data: null, error: { code: "42501", message: "permission denied for table student_fee_pause" } }).abort, "pause_query", "permission errors still abort");
  assertEquals(reminderInputs(ok, null).abort, "pause_query");
  assertEquals(reminderInputs(ok, { data: null, error: { code: "42P01", message: "relation \"public.other_table\" does not exist" } }).abort, "pause_query", "only the pause table may be missing");
  for (const err of [{ code: "42P01", message: 'relation "public.student_fee_pause" does not exist' }, { code: "PGRST205", message: "Could not find the table 'public.student_fee_pause' in the schema cache" }]) {
    assert(isMissingTable(err, "student_fee_pause"));
    const m = reminderInputs(ok, { data: null, error: err }); assertEquals(m.abort, null); assert(m.pauseTableMissing); assertEquals(m.pauses.size, 0); assert(m.metas.get(1).is_test, "TEST marks still apply");
  }
  // wiring: abort returns before the send loop, logs to the function log and the activity log, sends nothing
  const run = IDX.slice(IDX.indexOf("async function runReminders"), IDX.indexOf("function textToHtml"));
  const ab = run.indexOf("if (inp.abort)"), loop = run.indexOf("for (const e of rows)");
  assert(ab > 0 && loop > ab, "abort check comes before the send loop");
  assertMatch(run, /logServerError\("reminders", inp\.error, \{ step: inp\.abort, aborted: true/);
  assertMatch(run, /logActivity\(db, null, null, "reminders_aborted"/);
  assertMatch(run, /return \{ ok: false, aborted: true, step: inp\.abort, today: t, sent: \[\] \};/);
  assertFalse(/\.data\) \|\| \[\]\)\.map\(\(m: any\) => \[m\.enrollment_id/.test(run), "no more silent `.data || []` for TEST/pause reads");
  assert(isMoneyActivity("reminders_aborted"), "the abort row is a money row too");
});
Deno.test("F9: supabase/.temp is untracked and ignored", async () => {
  assertMatch(src(".gitignore"), /^supabase\/\.temp\/$/m);
  const r = await new Deno.Command("git", { args: ["ls-files", "supabase/.temp"], cwd: new URL("..", import.meta.url) }).output();
  assertEquals(new TextDecoder().decode(r.stdout).trim(), "", "nothing under supabase/.temp is tracked");
});
Deno.test("Activity: email_resent reminder/receipt rows and 'Exported payments' are money rows", () => {
  assert(isMoneyActivity("email_resent", "Email sent again (reminder-manual: reminder)"));
  assert(isMoneyActivity("email_resent", "Email sent again (reminder-2: reminder)"));
  assert(isMoneyActivity("email_resent", "Email sent again (payment: receipt)"));
  assert(isMoneyActivity("email_resent", "Email sent again (welcome: admission, receipt)"));
  assert(isMoneyActivity("email_resent", "Email sent again (adjustment: adj:5)"));
  assertFalse(isMoneyActivity("email_resent", "Email sent again (certificate: certificate)"));
  assertFalse(isMoneyActivity("email_resent", "Email sent again (resend: admission)"));
  assert(isMoneyActivity("export", "Exported Payments (12 rows) (2026-11-01 to 2026-11-30)"));
  assert(isMoneyActivity("export", "Exported Discounts, scholarships and refunds (3 rows)"));
  assertFalse(isMoneyActivity("export", "Exported Students (40 rows)")); assertFalse(isMoneyActivity("export", "Exported Attendance (9 rows)"));
});

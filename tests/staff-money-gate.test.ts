// deno test tests/staff-money-gate.test.ts — R5 money gate (Head of Tech, after the R17 deploy): money figures are for
// admins and staff with record_payments OR discounts_refunds. Everyone else gets responses WITHOUT those fields.
import { assert, assertEquals, assertFalse } from "jsr:@std/assert@1";
import { applyPreset, canSeeMoney, emptyPerms, MONEY_ENR_FIELDS, STAFF_PRESETS, stripMoney, isMoneyActivity, type StaffPerms } from "../supabase/functions/admission/prologic.ts";
import { handlePro } from "../supabase/functions/admission/pro.ts";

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
  return { calls, from: builder, rpc: () => Promise.resolve({ data: null }), storage: { from: () => ({}) } };
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const staff = { id: "00000000-0000-0000-0000-00000000000b" }, admin = { id: "00000000-0000-0000-0000-00000000000a" };
const TEACHER = applyPreset("teacher"), DESK = applyPreset("front_desk");
const ctxFor = (perms: StaffPerms | null) => ({ json, today: () => "2026-12-06", perms });
// every key that is a money figure, anywhere in a response
const MONEY_KEYS = [...MONEY_ENR_FIELDS, "collected_month", "collected_prev", "refunds_month", "outstanding", "overdue_total", "overdue", "soon", "months", "by_method", "balance", "due", "stage", "fee pending"];
function moneyKeysIn(v: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => moneyKeysIn(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if ((MONEY_KEYS as readonly string[]).includes(k)) out.add(k); moneyKeysIn(x, out); }
  return out;
}
const ENR = { id: 1, full_name: "TEST A", student_id: "DFA-2026-0001", status: "active", email: "a@b.com", phone: "03001234567", fee_total: 25000, amount_paid: 10000, balance_due: 15000, due_date: "2026-12-01", installment_plan: [{ amount: 10000, due: "2026-11-01" }, { amount: 15000, due: "2026-12-01" }], payment_plan: "custom", reminder_stage: 1, created_at: "2026-12-01T00:00:00Z", invoice_no: "INV-2026-0001" };
function db1() {
  return fakeDb((c) => {
    if (c.table === "enrollments" && c.op === "select") {
      if ((c.args[1] as any)?.head) return { count: 1 };
      return c.chain.some(([k]) => k === "range") ? { data: [ENR], count: 1 } : { data: [ENR] };
    }
    if (c.table === "payments") return { data: [{ id: 9, enrollment_id: 1, amount: 10000, paid_on: "2026-12-01", installment_no: 1 }] };
    if (c.table === "fee_adjustments") return { data: [{ enrollment_id: 1, kind: "refund", amount: 500, adj_date: "2026-12-02" }] };
    if (c.table === "student_meta") return (c.args[1] as any)?.head ? { count: 0 } : { data: [] };
    if (c.table === "site_settings") return { data: { value: "on" } };
    if (c.table === "email_log") return { data: [] };
    if (c.table === "admin_activity") return { data: [
      { id: 1, enrollment_id: 1, action: "record_payment", summary: "Installment payment PKR 3,000 (INV-2026-0002)", created_at: "2026-12-06T10:00:00Z" },
      { id: 2, enrollment_id: 1, action: "adjust_refund", summary: "Refund PKR 500 (RF-2026-0001)", created_at: "2026-12-06T09:00:00Z" },
      { id: 3, enrollment_id: 1, action: "activate", summary: "Payment received: activated", created_at: "2026-12-06T08:00:00Z" },
      { id: 4, enrollment_id: 1, action: "batch_assigned", summary: "Batch A1N-2612", created_at: "2026-12-06T07:00:00Z" },
    ] };
    if (c.table === "enrollment_audit") return { data: [{ id: 5, enrollment_id: 1, kind: "payment_correct", reason: "typo", old_values: { amount: 1 }, new_values: { amount: 2 }, changed_by: null, changed_at: "2026-12-06T06:00:00Z" }] };
    return { data: [] };
  });
}
const call = async (body: any, perms: StaffPerms | null, role: "staff" | "admin" = "staff") => {
  const db = db1(); const r = await handlePro(db, body, role === "admin" ? admin : staff, role, ctxFor(perms));
  return { status: r!.status, body: await r!.json(), db };
};

Deno.test("money gate: who sees money (no new flag)", () => {
  assert(canSeeMoney("admin", null));
  assertFalse(canSeeMoney("staff", TEACHER), "Teacher preset: no money");
  assert(canSeeMoney("staff", DESK), "Front desk preset keeps record_payments, so it sees money");
  assert(canSeeMoney("staff", { ...emptyPerms(), view_students: true, discounts_refunds: true }));
  assertFalse(canSeeMoney("staff", { ...DESK, disabled: true }), "disabled staff see nothing");
  assertFalse(canSeeMoney("staff", emptyPerms())); assertFalse(canSeeMoney("staff", null)); assertFalse(canSeeMoney("user", DESK));
  assertEquals(Object.keys(emptyPerms()).length, 15, "still 14 flags + disabled: no money flag was added");
});
Deno.test("money gate: preset sweep (Teacher has no money flag; Front desk keeps record_payments)", () => {
  assertFalse(!!STAFF_PRESETS.teacher.record_payments || !!STAFF_PRESETS.teacher.discounts_refunds || !!STAFF_PRESETS.teacher.open_payment_slips);
  assert(DESK.record_payments && DESK.open_payment_slips); assertFalse(DESK.discounts_refunds);
});
Deno.test("money gate: stripMoney omits the keys (not null)", () => {
  const s = stripMoney(ENR);
  for (const k of MONEY_ENR_FIELDS) assertFalse(k in s, k);
  assertEquals(s.full_name, "TEST A"); assertFalse("invoice_no" in s, "F5: invoice_no is money too");
});

Deno.test("money gate: Teacher pro_students rows have no money fields and no payments are read", async () => {
  const { status, body, db } = await call({ action: "pro_students", filter: "all", page: 0, size: 25 }, TEACHER);
  assertEquals(status, 200); assertEquals(body.rows.length, 1);
  assertEquals([...moneyKeysIn(body.rows)], []); assertEquals(body.pays, []); assertEquals(body.flags.money, false);
  assertFalse(db.calls.some((c) => c.table === "payments"), "payments table not queried for a Teacher");
  assertFalse(JSON.stringify(body).includes("25000") || JSON.stringify(body).includes("15000"));
});
Deno.test("money gate: record_payments staff (Front desk) get fee/paid/balance and payments", async () => {
  const { status, body } = await call({ action: "pro_students", filter: "all", page: 0, size: 25 }, DESK);
  assertEquals(status, 200); assertEquals(body.rows[0].fee_total, 25000); assertEquals(body.rows[0].amount_paid, 10000); assertEquals(body.rows[0].balance_due, 15000);
  assertEquals(body.rows[0].due_date, "2026-12-01"); assertEquals(body.pays.length, 1); assertEquals(body.flags.money, true);
});
Deno.test("money gate: discounts_refunds staff also see money", async () => {
  const { body } = await call({ action: "pro_students", filter: "all" }, { ...emptyPerms(), view_students: true, discounts_refunds: true });
  assertEquals(body.rows[0].balance_due, 15000);
});
Deno.test("money gate: Teacher can't use the fee filters, and money sorts fall back to newest first", async () => {
  for (const f of ["fee pending", "overdue"]) assertEquals((await call({ action: "pro_students", filter: f }, TEACHER)).status, 403);
  const { db } = await call({ action: "pro_students", filter: "all", sort: "balance_due.desc" }, TEACHER);
  const sel = db.calls.find((c) => c.table === "enrollments")!; const ord = sel.chain.filter(([k]) => k === "order").map(([, a]) => a[0]);
  assertEquals(ord[0], "created_at"); assertFalse(ord.includes("balance_due"));
  const d = await call({ action: "pro_students", filter: "all", sort: "balance_due.desc" }, DESK);
  assertEquals(d.db.calls.find((c) => c.table === "enrollments")!.chain.find(([k]) => k === "order")![1][0], "balance_due");
});
Deno.test("money gate: Teacher list counts have no fee pending / overdue", async () => {
  const t = await call({ action: "pro_students", mode: "counts" }, TEACHER);
  assertFalse("fee pending" in t.body.counts); assertFalse("overdue" in t.body.counts); assertEquals(t.body.money, false);
  const d = await call({ action: "pro_students", mode: "counts" }, DESK);
  assert("fee pending" in d.body.counts && "overdue" in d.body.counts);
});
Deno.test("money gate: Teacher dashboard has only head counts; money data is not even read", async () => {
  const { status, body, db } = await call({ action: "pro_dashboard" }, TEACHER);
  assertEquals(status, 200); assertEquals(body.money, false);
  assertEquals([...moneyKeysIn(body)], []);
  assertEquals(typeof body.active, "number"); assertEquals(typeof body.pending, "number"); assertEquals(typeof body.new_month, "number");
  assertFalse(db.calls.some((c) => c.table === "payments" || c.table === "fee_adjustments"));
  const sel = String(db.calls.find((c) => c.table === "enrollments")!.args[0]);
  for (const k of ["fee_total", "amount_paid", "balance_due", "due_date", "installment_plan"]) assertFalse(sel.includes(k), k);
});
Deno.test("money gate: record_payments staff and admins get the full dashboard", async () => {
  for (const [perms, role] of [[DESK, "staff"], [null, "admin"]] as const) {
    const { body } = await call({ action: "pro_dashboard" }, perms, role);
    assertEquals(body.money, true); assert("collected_month" in body && "outstanding" in body && "overdue" in body && "months" in body && "by_method" in body);
    assertEquals(body.outstanding, 15000);
  }
});
Deno.test("money gate: reminders without money have no balance / due; with money they do", async () => {
  const r = await call({ action: "pro_reminders" }, { ...emptyPerms(), reminders: true });
  assertEquals(r.status, 200); assertEquals(r.body.money, false); assertEquals([...moneyKeysIn(r.body.rows)], []);
  const d = await call({ action: "pro_reminders" }, DESK);
  assertEquals(d.body.rows[0].balance, 15000); assertEquals(d.body.rows[0].due, "2026-12-01");
});
Deno.test("money gate: activity without money leaves out payments, refunds, activations and corrections", async () => {
  assert(isMoneyActivity("record_payment") && isMoneyActivity("adjust_refund") && isMoneyActivity("payment_correct") && isMoneyActivity("activate") && isMoneyActivity("set_plan"));
  assertFalse(isMoneyActivity("batch_assigned") || isMoneyActivity("attendance_saved") || isMoneyActivity("contact_shown"));
  const t = await call({ action: "pro_activity", id: 1 }, { ...TEACHER, view_activity: true });
  assertEquals(t.body.rows.map((x: any) => x.action), ["batch_assigned"]);
  assertFalse(JSON.stringify(t.body).includes("PKR"));
  const d = await call({ action: "pro_activity", id: 1 }, { ...DESK, view_activity: true });
  assertEquals(d.body.rows.length, 5);
});

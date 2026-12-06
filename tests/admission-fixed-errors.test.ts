// deno test tests/admission-fixed-errors.test.ts — the admission function never sends raw database / provider text to the browser or the automation scripts.
import { assert, assertEquals, assertFalse, assertMatch, assertStringIncludes } from "jsr:@std/assert@1";
import { SAFE, dbMessage, errText, logServerError, maskEmail, maskEmailsIn, safe } from "../supabase/functions/admission/safeerr.ts";

const src = Deno.readTextFileSync(new URL("../supabase/functions/admission/index.ts", import.meta.url));
const RAW = 'duplicate key value violates unique constraint "enrollments_email_key" (relation "public.enrollments", column "email")';
function captured<T>(fn: () => T): { out: T; lines: any[] } {
  const orig = console.error, lines: string[] = [];
  console.error = (...a: unknown[]) => { lines.push(a.map(String).join(" ")); };
  try { const out = fn(); return { out, lines: lines.map((l) => JSON.parse(l)) }; } finally { console.error = orig; }
}

Deno.test("fixed messages: none of them carries SQL, provider or internal wording", () => {
  for (const [k, v] of Object.entries(SAFE)) {
    assertFalse(/relation|column|violates|constraint|permission denied|schema|syntax|duplicate key|PGRST|JWT|Resend|supabase|auth\.|stack|\bat \w+\.|undefined|\[object/i.test(v), k + ": " + v);
    assert(v.length > 10 && /[.]$/.test(v), k + " is a sentence");
  }
});
Deno.test("safe(): logs the real error as one JSON line, returns only the fixed text", () => {
  const { out, lines } = captured(() => safe("intake", { code: "23505", message: RAW }, "intake"));
  assertEquals(out, SAFE.intake); assertFalse(out.includes("duplicate") || out.includes("enrollments"));
  assertEquals(lines.length, 1);
  assertEquals([lines[0].ev, lines[0].action, lines[0].code, lines[0].message], ["admission_error", "intake", "23505", RAW]);
  const { lines: l2 } = captured(() => safe("export", new Error("boom"), "exportUsers", { step: "users" }));
  assertEquals([l2[0].message, l2[0].step, l2[0].code], ["boom", "users", null]);
  const { lines: l3 } = captured(() => safe("x", "a plain string", "save")); assertEquals(l3[0].message, "a plain string");
  const { lines: l4 } = captured(() => safe("x", { message: "y".repeat(2000) }, "save")); assertEquals(l4[0].message.length, 500, "log lines are bounded");
});
Deno.test("logging can never break a request (circular objects, null)", () => {
  const c: any = {}; c.self = c; c.message = "m";
  captured(() => { logServerError("a", c); logServerError("a", null); logServerError("a", undefined); });
  const extra: any = { email: "ali.khan@gmail.com" }; extra.self = extra;
  const { lines } = captured(() => logServerError("a", "x", extra));
  assertEquals(lines[0].email, "a***@gmail.com");
  assertEquals(lines[0].self, { email: "a***@gmail.com", self: "[circular]" });
  assertEquals(errText(null), ""); assertEquals(errText({ message: "z" }), "z");
});
Deno.test("dbMessage(): a human 'DFA: …' check message (23514) is kept without the prefix; everything else is the fixed text", () => {
  const keep = captured(() => dbMessage("activate", { code: "23514", message: "DFA: Refund is more than was paid" }, "activate"));
  assertEquals(keep.out, "Refund is more than was paid"); assertEquals(keep.lines.length, 0, "a mapped message is not an error");
  for (const e of [{ code: "23505", message: RAW }, { code: "23514", message: 'new row violates check constraint "x"' }, { code: "42501", message: "DFA: sneaky" }, { code: "23514", message: "DFA_REFUND_GUARD" }, null, new Error("DFA: thrown, not from the database")]) {
    const r = captured(() => dbMessage("activate", e, "activate"));
    assertEquals(r.out, SAFE.activate, JSON.stringify(e)); assertEquals(r.lines.length, 1);
  }
});

// ---- source locks on index.ts: no raw text can come back
const returnsToBrowser = src.split("\n").map((l, i) => ({ l, n: i + 1 })).filter(({ l }) => /json\(|warnings\.push\(|return \{ error|error: /.test(l));
Deno.test("index.ts: no json / warning / returned error carries error.message, a caught value or a 'Sending failed: ' + text", () => {
  const bad: string[] = [];
  for (const { l, n } of returnsToBrowser) {
    const reaches = /json\(\{[^\n]*error:|warnings\.push\(|return \{ error:|warning:|error: [a-z]/.test(l);
    if (!reaches) continue;
    const stripped = l.replace(/safe\([^)]*\)|dbMessage\([^)]*\)|\/duplicate\|unique\/i\.test\(ins\.error\.message \|\| ""\)/g, "");   // the two helpers are the only places a raw error may be an argument
    if (/\.message|\(x as Error\)|\(e as Error\)|String\(x\)|Server error: |Sending failed: "\s*\+|users: "|profiles: "|generateLink: "|verifyOtp/.test(stripped)) {
      // allowed: internal writes (email_log / docs_error / doc_jobs), never the response
      if (/logMail\(|docs_error|last_error|console\.error/.test(stripped) && !/json\(\{[^\n]*error: [^\n]*(\.message|\(x as Error\))/.test(stripped)) continue;
      bad.push(n + ": " + l.trim().slice(0, 160));
    }
  }
  assertEquals(bad, [], bad.join("\n"));
});
Deno.test("index.ts: the catch-all returns the fixed server message and logs the real one", () => {
  assertStringIncludes(src, 'return json({ error: safe("unhandled", e, "server") }, 500);');
  assertFalse(/"Server error: "/.test(src));
});
Deno.test("index.ts: the previously leaking actions all go through safe() / dbMessage() with their own action name", () => {
  const want: [string, RegExp][] = [
    ["intake", /safe\("intake", ins\.error, "intake"\)/], ["details_sync", /safe\("details_sync"/], ["numbers", /safe\("numbers"/], ["sync_courses", /safe\("sync_courses"/],
    ["export", /safe\("export", ue, "exportUsers"\)[\s\S]*safe\("export", pr\.error, "exportProfiles"\)/], ["deliverability_test", /safe\("deliverability_test"/], ["build_doc", /safe\("build_doc", x, "doc"\)/],
    ["put_internal_file", /safe\("put_internal_file"/], ["purge_docs", /safe\("purge_docs"/], ["admin_gate_test", /safe\("admin_gate_test", created\.error[\s\S]*safe\("admin_gate_test", link\.error[\s\S]*safe\("admin_gate_test", v\.error/],
    ["my_cert_file", /safe\("my_cert_file"/], ["activate", /dbMessage\("activate", up\.error, "activate"\)/], ["welcome", /safe\("welcome", x, "sending"\)/],
    ["certify", /dbMessage\("certify"/], ["doc_file_admin", /safe\("doc_file_admin", x, "receipt"\)[\s\S]*safe\("doc_file_admin", x, "doc"\)/], ["cert_file_admin", /safe\("cert_file_admin"/],
    ["cert_hold", /dbMessage\("cert_hold"/], ["cert_revoke", /dbMessage\("cert_revoke"/], ["record_payment", /dbMessage\("record_payment", ins\.error, "payment"\)/],
    ["set_plan", /dbMessage\("set_plan"/], ["student_info_save", /dbMessage\("student_info_save"/], ["regen_docs", /safe\("regen_docs"/], ["payment_correct", /safe\("payment_correct", u1\.error, "paymentUpdate"\)/],
    ["cleanup_doc_jobs", /safe\("cleanup_doc_jobs"/], ["resend_docs", /safe\("resend_docs"/], ["mailer", /logServerError\("mailer", x\)[^\n]*SAFE\.sending/],
  ];
  for (const [name, re] of want) assertMatch(src, re, name);
});
Deno.test("index.ts: the refund guard keeps its 409 and the duplicate-payment message keeps its 409", () => {
  assertMatch(src, /if \(isRefundGuard\(u1\.error\)\) return json\(\{ error: "This payment has refunds against it\. Void the refund first\.", code: "refund_guard" \}, 409\);/);
  assertMatch(src, /Another payment was just saved for this student\. Reload the page and check before adding it again\."[^\n]*dup \? 409 : 400/);
  assertMatch(src, /This payment was changed by someone else just now/);
});
Deno.test("index.ts: payment warnings are fixed sentences; the 'could not be removed' error keeps the invoice but not the database text", () => {
  assertMatch(src, /warnings\.push\(safe\("record_payment", du\.error, "dueLost"/);
  assertMatch(src, /safe\("record_payment", x, "paymentNoReceipt"/);
  assertMatch(src, /warnings\.push\(safe\("payment_correct", w\.error, "dueNotUpdated"/);
  assertMatch(src, /logServerError\("record_payment", del\.error/);
  assertFalse(/del\.error\.message/.test(src));
});
Deno.test("index.ts: email_log and doc_jobs.last_error may keep the raw text; enrollments.docs_error (student-readable) only gets a fixed sentence", () => {
  assertMatch(src, /logMail\(db, e, kind, items, "error", by, String\(\(x as Error\)\.message \|\| x\)\)/);
  assertMatch(src, /last_error: err/);
  assertFalse(/docs_error:\s*(m|err)\b/.test(src), "docs_error must not be written from the raw catch value");
  assertMatch(src, /docs_error: SAFE\.doc/);
  assertMatch(src, /docs_error: SAFE\[kind === "receipt" \? "receipt" : "admissionForm"\]/);
});

Deno.test("maskEmail: first letter + *** + domain, leaves other text alone", () => {
  assertEquals(maskEmail("ali.khan@gmail.com"), "a***@gmail.com");
  assertEquals(maskEmail("A@x.co"), "A***@x.co");
  assertEquals(maskEmail("contact.deutschfuralle+qastaff@gmail.com"), "c***@gmail.com");
  assertEquals(maskEmail("Sending failed: 550 5.1.1 <ali.khan@gmail.com>: mailbox unknown"), "Sending failed: 550 5.1.1 <a***@gmail.com>: mailbox unknown");
  assertEquals(maskEmail("to bob@school.edu and ann@school.edu"), "to b***@school.edu and a***@school.edu");
  assertEquals(maskEmail("no address here, or a @ b.c, or user@localhost"), "no address here, or a @ b.c, or user@localhost");
  assertEquals(maskEmail(""), "");
});
Deno.test("maskEmailsIn walks strings in objects and arrays", () => {
  assertEquals(maskEmailsIn("x"), "x");
  assertEquals(maskEmailsIn({ to: "Ali.Khan@Example.COM", n: 1, nested: { m: "cc: ali.khan@gmail.com" }, list: ["ok", "ann@x.co.uk"] }), { to: "A***@Example.COM", n: 1, nested: { m: "cc: a***@gmail.com" }, list: ["ok", "a***@x.co.uk"] });
});
Deno.test("logServerError masks emails in the message and in extra fields, and never logs the raw address", () => {
  const { lines } = captured(() => logServerError("resend_docs", { code: 550, message: "Resend 422: ali.khan@gmail.com bounced" }, { email: "ali.khan@gmail.com", step: "send" }));
  assertEquals(lines.length, 1);
  assertEquals(lines[0].message, "Resend 422: a***@gmail.com bounced");
  assertEquals(lines[0].email, "a***@gmail.com");
  assertEquals(lines[0].step, "send");
  assertEquals(lines[0].action, "resend_docs");
  const raw = JSON.stringify(lines[0]);
  assertFalse(/ali\.khan/i.test(raw), raw);
  // safe() uses the same logger
  const r = captured(() => safe("welcome", new Error("Sending failed: 550 <sara.khan@example.com>"), "sending"));
  assertEquals(r.out, SAFE.sending);
  assertEquals(r.lines[0].message, "Sending failed: 550 <s***@example.com>");
  assertFalse(/sara\.khan/i.test(JSON.stringify(r.lines)));
});

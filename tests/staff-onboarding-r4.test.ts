// deno test tests/staff-onboarding-r4.test.ts — R4: our own staff invite email (link, sender, wording, rollback) and fixed user-facing errors
// for pro_role_set / pro_account_delete / pro_staff_perms (+ pro_account_test, pro_staff_disable) with the real text logged on the server only.
import { assert, assertEquals, assertFalse, assertMatch, assertStringIncludes } from "jsr:@std/assert@1";
import { handlePro, setInviteMailer } from "../supabase/functions/admission/pro.ts";
import { inviteLink, staffInviteMail, INVITE_REPLY_TO, FIXED_ERR } from "../supabase/functions/admission/prologic.ts";

const src = (p: string) => Deno.readTextFileSync(new URL("../" + p, import.meta.url));
type Call = { table: string; op: string; args: unknown[]; chain: [string, unknown[]][] };
/** Fake service-role client. `answer` decides each table call; `auth` fakes auth.admin. */
function fakeDb(answer: (c: Call) => any, auth: Record<string, any> = {}) {
  const calls: Call[] = [], authCalls: { fn: string; args: unknown[] }[] = [];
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
  return { calls, authCalls, from: builder, auth: { admin } };
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const ctx = { json, today: () => "2026-12-06" };
const admin = { id: "admin-1" };
const NEWID = "00000000-0000-0000-0000-0000000000bb";
const TOKEN = "pkce_HASHED_TOKEN_abc123";
const okAuth = (over: Record<string, any> = {}) => ({ listUsers: () => ({ data: { users: [] } }), generateLink: () => ({ data: { user: { id: NEWID }, properties: { hashed_token: TOKEN } }, error: null }), deleteUser: () => ({ error: null }), ...over });
const answerOk = (c: Call) => c.table === "profiles" && c.op === "select" ? { data: { full_name: "Admin" } } : { data: null, error: null };
const acts = (db: ReturnType<typeof fakeDb>) => db.calls.filter((c) => c.table === "admin_activity" && c.op === "insert").map((c) => c.args[0] as any);
/** Captures console.error JSON lines while fn runs. */
async function withLog<T>(fn: () => Promise<T>): Promise<{ out: T; logs: any[]; raw: string }> {
  const orig = console.error, lines: string[] = [];
  console.error = (...a: unknown[]) => { lines.push(a.map(String).join(" ")); };
  try { const out = await fn(); return { out, logs: lines.map((l) => { try { return JSON.parse(l); } catch { return l; } }), raw: lines.join("\n") }; } finally { console.error = orig; }
}
const mails: { to: string; subject: string; text: string }[] = [];
const goodMailer = async (to: string, subject: string, text: string) => { mails.push({ to, subject, text }); return "sent"; };
const invite = (db: ReturnType<typeof fakeDb>, extra: Record<string, unknown> = {}) => handlePro(db, { action: "pro_staff_invite", full_name: "Sara Khan", email: "Sara.Khan@Example.com", preset: "teacher", ...extra }, admin, "admin", ctx);

// ---------- 1 + 3: the invite email ----------
Deno.test("R4 invite: one email goes out through our mailer to the lower-cased address, with our own account-page link", async () => {
  mails.length = 0; setInviteMailer(goodMailer);
  const db = fakeDb(answerOk, okAuth());
  const r = await invite(db); assertEquals(r!.status, 200); const b = await r!.json();
  assertEquals([b.ok, b.invited, b.emailed, b.id], [true, true, true, NEWID]);
  assertEquals(mails.length, 1, "exactly one email");
  assertEquals(mails[0].to, "sara.khan@example.com");
  assertEquals(mails[0].subject, "Your Deutsch Für Alle staff login is ready");
  assertStringIncludes(mails[0].text, "https://www.deutschfuralle.com/account.html?mode=invite&token_hash=" + TOKEN + "&type=invite");
  assertEquals(db.authCalls.map((c) => c.fn), ["listUsers", "generateLink"], "the Supabase default email is never triggered (no inviteUserByEmail)");
  const gl = db.authCalls[1].args[0] as any;
  assertEquals([gl.type, gl.email, gl.options.data.full_name], ["invite", "sara.khan@example.com", "Sara Khan"]);
  assertFalse(JSON.stringify(b).includes(TOKEN) || /token_hash|account\.html/.test(JSON.stringify(b)), "the link never goes back to the browser");
  assertFalse(acts(db).some((a) => JSON.stringify(a).includes(TOKEN)), "the link is not written to the activity log");
  assertMatch(acts(db)[0].summary, /^Invited Sara Khan as staff \(preset: Teacher\)$/);
});
Deno.test("R4 invite email: DFA wording, only the public contact address, no provider text, no secrets", () => {
  const link = inviteLink("https://www.deutschfuralle.com", "ab/cd+ef=");
  assertEquals(link, "https://www.deutschfuralle.com/account.html?mode=invite&token_hash=ab%2Fcd%2Bef%3D&type=invite");
  const m = staffInviteMail("Sara Khan", link);
  assertStringIncludes(m.text, "Hi Sara,"); assertStringIncludes(m.text, "Kind regards,\nDeutsch Für Alle\nhttps://www.deutschfuralle.com");
  const emails = m.text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [];
  assertEquals([...new Set(emails)], ["contact.deutschfuralle@gmail.com"], "the contact address is the only address in the email");
  assertFalse(/deutschfuraalle|admission|supabase|\+92|wa\.me|whatsapp/i.test(m.subject + m.text), "no private address, number or provider name");
  assertFalse(/password:|temporary password|one-time password/i.test(m.text), "no password in the email");
  assertFalse(/dear user|valued customer|kindly|do the needful|you have been invited to create an account/i.test(m.text), "natural wording, not template speak");
  assertMatch(m.text, /don't forward it/); assertMatch(m.text, /you weren't expecting this email, you can ignore it/);
  assertFalse(/[<>]/.test(staffInviteMail("  \n<b>x</b> Roe", link).text.split("\n")[0]), "markup in a name never reaches the greeting");
  assertEquals(staffInviteMail("", link).text.split("\n")[0], "Hi there,");
});
Deno.test("R4 invite email: sender, Reply-To and the always-send rule are wired in index.ts", () => {
  const idx = src("supabase/functions/admission/index.ts");
  assertEquals(INVITE_REPLY_TO, "admission.deutschfuralle@gmail.com");
  assertMatch(idx, /RESEND_FROM = \(\) => env\("RESEND_FROM"\) \|\| "Deutsch Für Alle <admission@mail\.deutschfuralle\.com>"/);
  assertMatch(idx, /setInviteMailer\(async \(to, subject, text\) => \{\s*try \{ return await send\(to, subject, text, \[\], \{ replyTo: INVITE_REPLY_TO, always: true \}\)/);
  assertMatch(idx, /reply_to: opts\.replyTo \|\| RESEND_REPLY\(\)/); assertMatch(idx, /replyTo: opts\.replyTo \|\| user/);
  assertMatch(idx, /if \(!opts\.always && !\(await sendingOn\(\)\)\) return "off"/);
});
Deno.test("R4 invite: if the email cannot be sent (error, switched off, no mailer) nothing is kept and the answer is plain", async () => {
  for (const [label, mailer] of [["error", async () => "error"], ["off", async () => "off"], ["throws", async () => { throw new Error("Resend 403: key " + TOKEN); }], ["none", null]] as const) {
    setInviteMailer(mailer as any);
    const db = fakeDb(answerOk, okAuth());
    const { out: r, raw } = await withLog(() => invite(db));
    assertEquals(r!.status, 502, label); const b = await r!.json();
    assertEquals(b.error, FIXED_ERR.inviteMail, label);
    assertFalse(/resend|403|key|token|smtp|supabase/i.test(b.error), "no provider text in the answer");
    assert(db.authCalls.some((c) => c.fn === "deleteUser" && c.args[0] === NEWID), label + ": the login this call created is removed");
    assertEquals(acts(db).map((a) => a.action), ["staff_invite_failed"], label + ": failure logged, no staff_invited row");
    assertFalse(raw.includes(TOKEN), label + ": the token is never logged");
  }
});
Deno.test("R4 invite: if the link cannot be made, nothing is created, one fixed message, details in the server log only", async () => {
  setInviteMailer(goodMailer); mails.length = 0;
  const db = fakeDb(answerOk, okAuth({ generateLink: () => ({ data: null, error: { status: 422, message: "Database error saving new user: relation private.x does not exist" } }) }));
  const { out: r, logs } = await withLog(() => invite(db));
  assertEquals(r!.status, 400); assertEquals((await r!.json()).error, FIXED_ERR.invite);
  assertEquals(mails.length, 0); assertEquals(db.calls.filter((c) => c.op !== "select").length, 0);
  assertEquals(logs[0].ev, "pro_error"); assertEquals(logs[0].action, "pro_staff_invite"); assertMatch(logs[0].message, /private\.x does not exist/);
});
Deno.test("R4 invite: a link answer with no token is treated as a failure and rolled back", async () => {
  setInviteMailer(goodMailer); mails.length = 0;
  const db = fakeDb(answerOk, okAuth({ generateLink: () => ({ data: { user: { id: NEWID }, properties: {} }, error: null }) }));
  const { out: r } = await withLog(() => invite(db));
  assertEquals(r!.status, 500); assertEquals(mails.length, 0); assert(db.authCalls.some((c) => c.fn === "deleteUser"));
});
Deno.test("R4 invite: the email is the last step (login, staff role and preset exist before it goes out)", async () => {
  const order: string[] = []; setInviteMailer(async () => { order.push("mail"); return "sent"; });
  const db = fakeDb((c) => { if (c.op !== "select") order.push(c.table + "." + c.op); return answerOk(c); }, okAuth());
  await invite(db); assertEquals(order.slice(-1)[0] === "admin_activity.insert" ? order.indexOf("mail") > order.indexOf("staff_permissions.upsert") && order.indexOf("mail") > order.indexOf("profiles.update") : false, true, order.join(","));
});

// ---------- 5: fixed messages, real text in the log ----------
const RAW = "duplicate key value violates unique constraint \"staff_permissions_pkey\" (relation private.secret_table)";
const rawErr = { code: "23505", message: RAW };
const noSql = (s: string) => assertFalse(/violates|constraint|relation|private\.|duplicate key|permission denied|schema|23505|pkey/i.test(s), "no database text: " + s);

Deno.test("R4 pro_role_set: a database failure gives the fixed sentence; the details go to the log; last-admin keeps its own plain message", async () => {
  const mk = (err: any) => fakeDb((c) => c.table === "profiles" && c.op === "select" ? { data: { role: "staff", username: "sara" } } : c.table === "profiles" && c.op === "update" ? { data: null, error: err } : { data: null, error: null });
  { const { out: r, logs } = await withLog(() => handlePro(mk(rawErr), { action: "pro_role_set", user_id: "t-1", role: "admin" }, admin, "admin", ctx));
    const b = await r!.json(); assertEquals([r!.status, b.error], [500, FIXED_ERR.role]); noSql(b.error);
    assertEquals([logs[0].ev, logs[0].action, logs[0].by, logs[0].target, logs[0].code], ["pro_error", "pro_role_set", "admin-1", "t-1", "23505"]); assertEquals(logs[0].message, RAW); }
  { const { out: r } = await withLog(() => handlePro(mk({ code: "P0001", message: "DFA: at least one admin must remain" }), { action: "pro_role_set", user_id: "t-1", role: "user" }, admin, "admin", ctx));
    const b = await r!.json(); assertEquals([r!.status, b.error], [400, "At least one admin must remain."]); }
});
Deno.test("R4 pro_account_delete: a failed delete gives the fixed sentence, is logged, and is NOT recorded as a deletion", async () => {
  const db = fakeDb((c) => c.table === "account_meta" ? { data: { is_test: true } } : c.table === "profiles" && c.op === "select" ? { data: { username: "tester", role: "user" } } : c.table === "enrollments" ? { data: [] } : { data: null, error: null },
    { getUserById: () => ({ data: { user: { id: "t-2", email: "t2@example.com" } } }), deleteUser: () => ({ error: { status: 500, message: "Database error deleting user: " + RAW } }) });
  const { out: r, logs } = await withLog(() => handlePro(db, { action: "pro_account_delete", user_id: "t-2", confirm: "DELETE" }, admin, "admin", ctx));
  const b = await r!.json(); assertEquals([r!.status, b.error], [500, FIXED_ERR.del]); noSql(b.error);
  assertEquals(logs[0].action, "pro_account_delete"); assertMatch(logs[0].message, /Database error deleting user/);
  assertFalse(acts(db).some((a) => a.action === "account_deleted"), "no 'account_deleted' row when nothing was deleted");
  // and success still logs it, after the delete
  const ok = fakeDb((c) => c.table === "account_meta" ? { data: { is_test: true } } : c.table === "profiles" && c.op === "select" ? { data: { username: "tester", role: "user" } } : c.table === "enrollments" ? { data: [] } : { data: null, error: null },
    { getUserById: () => ({ data: { user: { id: "t-2", email: "t2@example.com" } } }), deleteUser: () => ({ error: null }) });
  const r2 = await handlePro(ok, { action: "pro_account_delete", user_id: "t-2", confirm: "DELETE", reason: "qa" }, admin, "admin", ctx);
  assertEquals(r2!.status, 200); assertEquals(acts(ok).map((a) => a.action), ["account_deleted"]);
});
Deno.test("R4 pro_staff_perms: a failed save gives the fixed sentence and logs the details", async () => {
  const db = fakeDb((c) => c.table === "profiles" && c.op === "select" ? { data: { role: "staff", username: "sara", full_name: "Sara" } } : c.table === "staff_permissions" && c.op === "upsert" ? { data: null, error: rawErr } : { data: null, error: null });
  const { out: r, logs } = await withLog(() => handlePro(db, { action: "pro_staff_perms", user_id: "t-3", perms: { batches: true } }, admin, "admin", ctx));
  const b = await r!.json(); assertEquals([r!.status, b.error], [500, FIXED_ERR.perms]); noSql(b.error);
  assertEquals([logs[0].action, logs[0].target, logs[0].message], ["pro_staff_perms", "t-3", RAW]);
  assertFalse(acts(db).some((a) => a.action === "staff_permissions"), "nothing logged as saved");
});
Deno.test("R4 pro_account_test and pro_staff_disable use the same fixed messages", async () => {
  const dbT = fakeDb((c) => c.table === "account_meta" ? { data: null, error: rawErr } : { data: null, error: null });
  const { out: r1, logs: l1 } = await withLog(() => handlePro(dbT, { action: "pro_account_test", user_id: "t-4", on: true }, admin, "admin", ctx));
  const b1 = await r1!.json(); assertEquals([r1!.status, b1.error], [500, FIXED_ERR.mark]); noSql(b1.error); assertEquals(l1[0].action, "pro_account_test");
  const dbD = fakeDb((c) => c.table === "profiles" && c.op === "select" ? { data: { role: "staff", username: "s", full_name: "S" } } : c.table === "staff_permissions" && c.op === "select" ? { data: { user_id: "t-5" } } : c.table === "staff_permissions" ? { data: null, error: rawErr } : { data: null, error: null });
  const { out: r2, logs: l2 } = await withLog(() => handlePro(dbD, { action: "pro_staff_disable", user_id: "t-5", on: true }, admin, "admin", ctx));
  const b2 = await r2!.json(); assertEquals([r2!.status, b2.error], [500, FIXED_ERR.disable]); noSql(b2.error); assertEquals(l2[0].action, "pro_staff_disable");
});
Deno.test("R4 the log line never carries a token, and the three fixed messages are the only text the browser can get from those actions", () => {
  const pro = src("supabase/functions/admission/pro.ts");
  for (const a of ["pro_role_set", "pro_account_delete", "pro_staff_perms", "pro_account_test", "pro_staff_disable"]) {
    const s = pro.indexOf('a === "' + a + '"'); const seg = pro.slice(s, pro.indexOf("\n  if (a ===", s + 10));
    assertFalse(/error\.message \}/.test(seg) && /json\(\{ error: [a-z]+\.error\.message/.test(seg), a + " does not pass a database message to the browser");
  }
});

// deno test tests/staff-onboarding-r4.test.ts — R4: our own staff invite email (link, sender, wording, rollback) and fixed user-facing errors
// for pro_role_set / pro_account_delete / pro_staff_perms (+ pro_account_test, pro_staff_disable) with the real text logged on the server only.
import { assert, assertEquals, assertFalse, assertMatch, assertStringIncludes } from "jsr:@std/assert@1";
import { handlePro, setInviteMailer } from "../supabase/functions/admission/pro.ts";
import { inviteLink, staffInviteMail, FIXED_ERR, INVITE_RESEND_MS } from "../supabase/functions/admission/prologic.ts";
import { OWNER_SCOPE } from "../supabase/functions/admission/branch.ts";

const src = (p: string) => Deno.readTextFileSync(new URL("../" + p, import.meta.url));
type Call = { table: string; op: string; args: unknown[]; chain: [string, unknown[]][] };
/** Fake service-role client. `answer` decides each table call; `auth` fakes auth.admin. */
function fakeDb(answer: (c: Call) => any, auth: Record<string, any> = {}, rpcs: Record<string, (args: any) => any> = {}) {
  const calls: Call[] = [], authCalls: { fn: string; args: unknown[] }[] = [], rpcCalls: { fn: string; args: any }[] = [], order: string[] = [];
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
  const rpc = (fn: string, args: any = {}) => { rpcCalls.push({ fn, args }); order.push("rpc:" + fn); return Promise.resolve(rpcs[fn] ? rpcs[fn](args) : { data: null, error: null }); };
  const admin = new Proxy({}, { get: (_t, fn: string) => (...args: unknown[]) => { authCalls.push({ fn, args }); order.push("auth:" + fn); return Promise.resolve(auth[fn] ? auth[fn](...args) : { data: null, error: null }); } });
  return { calls, authCalls, rpcCalls, order, from: builder, rpc, auth: { admin } };
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const ctx = { json, today: () => "2026-12-06", scope: OWNER_SCOPE };   // these tests act as the owner: explicit owner scope (a missing scope is no access)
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
  assertFalse(/INVITE_REPLY_TO/.test(idx), "invite mail does not override Reply-To");
  assertMatch(idx, /RESEND_FROM = \(\) => env\("RESEND_FROM"\) \|\| "Deutsch Für Alle <admission@mail\.deutschfuralle\.com>"/);
  assertMatch(idx, /setInviteMailer\(async \(to, subject, text\) => \{\s*try \{ return await send\(to, subject, text, \[\], \{ always: true \}\)/);
  assertMatch(idx, /reply_to: opts\.replyTo \|\| RESEND_REPLY\(\)/); assertMatch(idx, /replyTo: opts\.replyTo \|\| user/);
  assertMatch(idx, /RESEND_REPLY = \(\) => \{ const r = env\("RESEND_REPLY_TO"\); return r && \/@mail\\\.deutschfuralle\\\.com/);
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

Deno.test("R4 invite window and link", () => {
  assertEquals(INVITE_RESEND_MS, 5 * 60 * 1000);
  assertEquals(inviteLink("https://x.test", "a b"), "https://x.test/account.html?mode=invite&token_hash=a%20b&type=invite");
});

const PENDING = "00000000-0000-0000-0000-0000000000cc";
type ResendOpts = { user?: any; pending?: boolean; claim?: number; claimErr?: any; pendErr?: any; gen?: any; profile?: any; rotate?: boolean; fpErr?: any };
function resendDb(over: ResendOpts = {}) {
  const user = over.user !== undefined ? over.user : { id: PENDING, email: "Sara.Khan@Example.com", invited_at: "2026-12-06T10:00:00Z", email_confirmed_at: null };
  const gen = over.gen !== undefined ? over.gen : { data: { properties: { hashed_token: TOKEN } }, error: null };
  let gens = 0; // R6: the stored token fingerprint changes once generateLink has run (unless over.rotate === false)
  return fakeDb((c) => {
    if (c.table === "profiles" && c.op === "select") return { data: over.profile ?? { full_name: "Sara Khan", username: "sara" } };
    return answerOk(c);
  }, { getUserById: () => ({ data: { user } }), generateLink: () => { gens++; return gen; }, deleteUser: () => ({ error: null }) }, {
    invite_token_fingerprint: () => over.fpErr ? { data: null, error: over.fpErr } : { data: over.rotate === false || !gens ? "fp-old" : "fp-new-" + gens, error: null },
    invite_is_pending: () => over.pendErr ? { data: null, error: over.pendErr } : { data: over.pending !== false, error: null },
    invite_send_claim: () => over.claimErr ? { data: null, error: over.claimErr } : { data: over.claim ?? 0, error: null },
  });
}
const resend = (db: ReturnType<typeof fakeDb>, body: Record<string, unknown> = {}) => handlePro(db, { action: "pro_staff_invite_resend", user_id: PENDING, ...body }, admin, "admin", ctx);

Deno.test("R4 resend: a fresh link goes out through our mailer, is never returned, and is audit-logged", async () => {
  mails.length = 0; setInviteMailer(goodMailer);
  const db = resendDb();
  const r = await resend(db); assertEquals(r!.status, 200); const b = await r!.json();
  assertEquals([b.ok, b.resent], [true, true]);
  assertFalse(JSON.stringify(b).includes(TOKEN) || /token_hash|account\.html/.test(JSON.stringify(b)), "the link never goes back to the browser");
  assertEquals(mails.length, 1); assertEquals(mails[0].to, "sara.khan@example.com");
  assertEquals(mails[0].subject, "A new link for your Deutsch Für Alle staff login");
  assertStringIncludes(mails[0].text, "https://www.deutschfuralle.com/account.html?mode=invite&token_hash=" + TOKEN + "&type=invite");
  assertStringIncludes(mails[0].text, "This replaces the previous link");
  const emails = mails[0].text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [];
  assertEquals([...new Set(emails)], ["contact.deutschfuralle@gmail.com"]);
  assertEquals((db.authCalls.find((c) => c.fn === "generateLink")!.args[0] as any).type, "invite", "unconfirmed login gets a fresh invite token");
  assertFalse(db.authCalls.some((c) => c.fn === "deleteUser"), "a resend never deletes the login");
  assertEquals(acts(db).map((a) => a.action), ["staff_invite_resent"]);
  assertEquals(acts(db)[0].details.user_id, PENDING);
  assertFalse(JSON.stringify(acts(db)).includes(TOKEN));
});
Deno.test("R4 resend: eligibility is asked of the database (staff + never signed in + empty password), per account, before anything is sent", async () => {
  mails.length = 0; setInviteMailer(goodMailer);
  const db = resendDb(); const r = await resend(db); assertEquals(r!.status, 200);
  assertEquals(db.rpcCalls[0], { fn: "invite_is_pending", args: { p_user: PENDING } });
  assertEquals(db.rpcCalls[1], { fn: "invite_send_claim", args: { p_user: PENDING, p_window_seconds: 300 } });
  assertEquals(db.order.filter((x) => /rpc:|generateLink/.test(x)), ["rpc:invite_is_pending", "rpc:invite_send_claim", "rpc:invite_token_fingerprint", "auth:generateLink", "rpc:invite_token_fingerprint"], "check, then claim, then fingerprint / link / fingerprint (R6)");
  // a login that opened the link / signed in / has a password / is not staff: the database says no
  mails.length = 0;
  const d2 = resendDb({ pending: false }); const r2 = await resend(d2); const b2 = await r2!.json();
  assertEquals([r2!.status, b2.error], [409, FIXED_ERR.resendDone]);
  assertEquals(mails.length, 0); assertFalse(d2.authCalls.some((c) => c.fn === "generateLink")); assertFalse(d2.rpcCalls.some((c) => c.fn === "invite_send_claim"), "no claim for an ineligible account");
  // never a recovery link any more
  assertFalse(src("supabase/functions/admission/pro.ts").includes('"recovery"'));
});
Deno.test("R4 resend: invite state and the rate limit never come from login_events or admin_activity", () => {
  const pro = src("supabase/functions/admission/pro.ts");
  const seg = pro.slice(pro.indexOf('a === "pro_staff_invite_resend"'), pro.indexOf('a === "pro_staff_perms"'));
  assertFalse(/login_events|admin_activity|\.from\("/.test(seg.replace(/\.from\("profiles"\)\.select\("full_name,username"\)/, "")), "resend reads only auth + the profile name + the two rpc helpers");
  assertStringIncludes(seg, 'db.rpc("invite_is_pending"'); assertStringIncludes(seg, 'db.rpc("invite_send_claim"');
  const acc = pro.slice(pro.indexOf('a === "pro_accounts"'), pro.indexOf('a === "pro_account_test"'));
  assertFalse(/login_events/.test(acc), "pro_accounts: pending_invite is not read from login_events");
  assertStringIncludes(acc, 'db.rpc("invite_pending_ids")');
  const inv = pro.slice(pro.indexOf('a === "pro_staff_invite"'), pro.indexOf('a === "pro_staff_invite_resend"'));
  assertFalse(/login_events/.test(inv), "the duplicate-invite check is not read from login_events");
});
Deno.test("R4 pro_accounts: pending_invite is true exactly for the ids the database lists", async () => {
  const U1 = "00000000-0000-0000-0000-0000000000d1", U2 = "00000000-0000-0000-0000-0000000000d2";
  const db = fakeDb((c) => {
    if (c.table === "profiles") return { data: [{ id: U1, username: "a", role: "staff", created_at: "x" }, { id: U2, username: "b", role: "staff", created_at: "x" }] };
    if (c.table === "login_events") throw new Error("pro_accounts must not read login_events");
    return { data: [], error: null };
  }, { listUsers: () => ({ data: { users: [{ id: U1, email: "a@e.co" }, { id: U2, email: "b@e.co", last_sign_in_at: "2026-12-06" }] } }) }, { invite_pending_ids: () => ({ data: [U1], error: null }) });
  const r = await handlePro(db, { action: "pro_accounts" }, admin, "admin", ctx); const b = await r!.json();
  assertEquals(b.rows.map((x: any) => [x.username, x.pending_invite]), [["a", true], ["b", false]]);
});
Deno.test("R4 resend: already set a password, missing account, or a failed / silent mail all use fixed messages and never return a link", async () => {
  setInviteMailer(goodMailer); mails.length = 0;
  { const r = await resend(resendDb({ pending: false })); const b = await r!.json(); assertEquals([r!.status, b.error], [409, FIXED_ERR.resendDone]); assertEquals(mails.length, 0); }
  { const r = await resend(resendDb({ user: null })); assertEquals(r!.status, 404); }
  { const r = await handlePro(resendDb(), { action: "pro_staff_invite_resend" }, admin, "admin", ctx); const b = await r!.json(); assertEquals([r!.status, b.error], [400, "Pick the account."]); }
  { setInviteMailer(async () => "error"); const { out: r, raw } = await withLog(() => resend(resendDb())); const b = await r!.json(); assertEquals([r!.status, b.error], [502, FIXED_ERR.resendMail]); assertFalse(raw.includes(TOKEN)); assertFalse((r as any) && JSON.stringify(b).includes(TOKEN)); setInviteMailer(goodMailer); }
  { const { out: r, logs } = await withLog(() => resend(resendDb({ gen: { data: null, error: { message: "Database error generating link: " + RAW } } }))); const b = await r!.json(); assertEquals([r!.status, b.error], [500, FIXED_ERR.resendLink]); noSql(b.error); assertMatch(logs[0].message, /Database error generating link/); }
});
Deno.test("R4 resend: one email per 5 minutes per account, decided by one atomic database claim (429 with the seconds left; no link, no mail; R6: one 'refused' activity row)", async () => {
  mails.length = 0; setInviteMailer(goodMailer);
  const db = resendDb({ claim: 137 });
  const r = await resend(db); const b = await r!.json(); assertEquals([r!.status, b.error, b.retry_after], [429, FIXED_ERR.resendWait, 137]);
  assertEquals(mails.length, 0); assertEquals(acts(db).map((a) => a.action), ["staff_invite_resend_refused"]); assertEquals(b.code, "wait"); assertFalse(db.authCalls.some((c) => c.fn === "generateLink"), "no new token is minted for a refused call");
  assertFalse(db.rpcCalls.some((c) => c.fn === "invite_send_release"), "a refused call must not release somebody else's claim");
  // a claim that errors is a fixed 500 and sends nothing
  const d2 = resendDb({ claimErr: { message: "permission denied for function " + RAW } });
  const { out: r2, logs } = await withLog(() => resend(d2)); const b2 = await r2!.json();
  assertEquals([r2!.status, b2.error], [500, FIXED_ERR.resendCheck]); noSql(b2.error); assertMatch(logs[0].message, /permission denied/); assertEquals(mails.length, 0);
  const d3 = resendDb({ pendErr: { message: "boom" } }); const { out: r3 } = await withLog(() => resend(d3)); assertEquals((await r3!.json()).error, FIXED_ERR.resendCheck); assertEquals(mails.length, 0);
});
Deno.test("R4 resend: if the new link cannot be made or mailed, the claim is given back so the admin can retry", async () => {
  setInviteMailer(async () => "error");
  { const d = resendDb(); const { out: r } = await withLog(() => resend(d)); assertEquals(r!.status, 502); assertEquals(d.rpcCalls.filter((c) => c.fn === "invite_send_release").length, 1); assertEquals(d.rpcCalls.find((c) => c.fn === "invite_send_release")!.args, { p_user: PENDING }); }
  setInviteMailer(goodMailer);
  { const d = resendDb({ gen: { data: null, error: { message: "x" } } }); const { out: r } = await withLog(() => resend(d)); assertEquals(r!.status, 500); assertEquals(d.rpcCalls.filter((c) => c.fn === "invite_send_release").length, 1); }
  { const d = resendDb(); const r = await resend(d); assertEquals(r!.status, 200); assertFalse(d.rpcCalls.some((c) => c.fn === "invite_send_release"), "a sent email keeps the claim"); }
});
Deno.test("R4 inviting an email that already has a pending invite points the admin to Resend; a finished login keeps the old message", async () => {
  setInviteMailer(goodMailer); mails.length = 0;
  const dupDb = (id: string, pending: boolean, extra: Record<string, unknown> = {}) => fakeDb(answerOk, { listUsers: () => ({ data: { users: [{ id, email: "dup@example.com", ...extra }] } }) }, { invite_is_pending: () => ({ data: pending, error: null }) });
  { const db = dupDb(PENDING, true, { invited_at: "2026-12-06T00:00:00Z" });
    const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Dup Person", email: "dup@example.com" }, admin, "admin", ctx);
    const b = await r!.json(); assertEquals(r!.status, 409); assertEquals(b.error, "This email already has an invite. Use Resend invite on their row in the list below.");
    assertEquals(db.rpcCalls[0], { fn: "invite_is_pending", args: { p_user: PENDING } });
    assertFalse(db.authCalls.some((c) => c.fn === "generateLink")); assertEquals(mails.length, 0); }
  { const db = dupDb("u9", false, { invited_at: "2026-12-01T00:00:00Z", last_sign_in_at: "2026-12-02T00:00:00Z" });
    const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Dup Person", email: "dup@example.com" }, admin, "admin", ctx);
    const b = await r!.json(); assertEquals(r!.status, 409); assertEquals(b.error, "This email already has a login. Change their role to staff in the list below."); }
  { const db = dupDb("u9", false);
    const r = await handlePro(db, { action: "pro_staff_invite", full_name: "Dup Person", email: "dup@example.com" }, admin, "admin", ctx);
    assertEquals((await r!.json()).error, "This email already has a login. Change their role to staff in the list below."); }
  { const db = fakeDb(answerOk, { listUsers: () => ({ data: { users: [{ id: "u9", email: "dup@example.com" }] } }) }, { invite_is_pending: () => ({ data: null, error: { message: "nope" } }) });
    const { out: r } = await withLog(() => handlePro(db, { action: "pro_staff_invite", full_name: "Dup Person", email: "dup@example.com" }, admin, "admin", ctx));
    assertEquals([r!.status, (await r!.json()).error], [500, FIXED_ERR.resendCheck]); assertFalse(db.authCalls.some((c) => c.fn === "generateLink")); }
});
Deno.test("R4 first invite starts the same 5-minute window, and still works if that bookkeeping fails", async () => {
  mails.length = 0; setInviteMailer(goodMailer);
  const db = fakeDb(answerOk, okAuth()); const r = await invite(db); assertEquals(r!.status, 200);
  assertEquals(db.rpcCalls.find((c) => c.fn === "invite_send_claim")?.args, { p_user: NEWID, p_window_seconds: 300 });
  const db2 = fakeDb(answerOk, okAuth(), { invite_send_claim: () => { throw new Error("rpc down"); } }); mails.length = 0;
  const r2 = await invite(db2); assertEquals(r2!.status, 200); assertEquals(mails.length, 1);
});
Deno.test("R4 remaining pro.ts actions return fixed messages and log the raw text (add-student, reminder settings, payment update, delete test, and the others)", async () => {
  const cases: { action: string; body: Record<string, unknown>; table: string; op: string; key: keyof typeof FIXED_ERR; status?: number }[] = [
    { action: "pro_add_student", body: { email: "n@example.com", full_name: "New Student", course_code: "a1-normal" }, table: "enrollments", op: "insert", key: "add" },
    { action: "pro_reminder_settings", body: { offsets: [-3, 0, 3] }, table: "site_settings", op: "upsert", key: "remind" },
    { action: "pro_payment_ref", body: { payment_id: 7, reference: "ABC123" }, table: "payments", op: "update", key: "pay" },
    { action: "pro_delete_test", body: { ids: [1], confirm: "DELETE" }, table: "enrollments", op: "delete", key: "delTest" },
    { action: "pro_dashboard", body: {}, table: "enrollments", op: "select", key: "load" },
    { action: "pro_assign_batch", body: { ids: [1], batch_id: 2 }, table: "enrollments", op: "update", key: "batch" },
    { action: "pro_remove", body: { id: 1, confirm: "DELETE", reason: "qa cleanup" }, table: "enrollments", op: "delete", key: "remove" },
  ];
  for (const c of cases) {
    const db = fakeDb((call) => {
      const fail = call.table === c.table && call.op === c.op;
      if (fail && !(c.action === "pro_assign_batch" && call.op === "select") && !(c.action === "pro_remove" && call.op === "select") && !(c.action === "pro_delete_test" && call.op === "select") && !(c.action === "pro_add_student" && call.op === "select") && !(c.action === "pro_payment_ref" && call.op === "select")) {
        return { data: null, error: rawErr };
      }
      if (call.table === "courses") return { data: { code: "a1-normal", name: "A1 Normal" } };
      if (call.table === "enrollments" && call.op === "select") {
        if (c.action === "pro_delete_test") return { data: [{ id: 1, full_name: "T", email: "t@e.co", student_id: "DFA-1", admission_file: null, receipt_file: null, certificate_file: null }] };
        if (c.action === "pro_remove") return { data: { id: 1, full_name: "T", email: "t@e.co", student_id: "DFA-1", status: "pending" } };
        if (c.action === "pro_assign_batch") {
          if (JSON.stringify(call.chain).includes("count")) return { count: 0, data: null };
          return { data: [{ id: 1, batch_code: "A1N-2611", course_code: "a1-normal", full_name: "T" }] };
        }
        return { data: [], error: null };
      }
      if (call.table === "student_meta") return { data: [{ enrollment_id: 1, is_test: true }] };
      if (call.table === "payments" && call.op === "select") return c.action === "pro_payment_ref" ? { data: { id: 7, enrollment_id: 1, invoice_no: "INV-1", reference: null, proof_file: null, proof_url: null } } : { data: [] };
      if (call.table === "batches") return { data: { id: 2, code: "A1N-2611", status: "running", course_code: "a1-normal", capacity: 12 } };
      if (fail) return { data: null, error: rawErr };
      return { data: null, error: null };
    });
    const { out: r, logs } = await withLog(() => handlePro(db, { action: c.action, ...c.body, id: c.body.id }, admin, "admin", ctx));
    const b = await r!.json();
    assertEquals(b.error, FIXED_ERR[c.key], c.action + " " + JSON.stringify(b));
    noSql(b.error);
    assertEquals(logs[0]?.ev, "pro_error", c.action);
    assertEquals(logs[0]?.action, c.action, c.action);
    assertEquals(logs[0]?.message, RAW, c.action);
  }
});
Deno.test("R4 no pro.ts action passes a raw database message to the browser", () => {
  const pro = src("supabase/functions/admission/pro.ts");
  // allow only the mapped last-admin check and the DFA: constraint messages (already written for humans)
  const bad: string[] = [];
  for (const line of pro.split("\n")) {
    if (!/return /.test(line) || !/error\.message/.test(line)) continue;
    if (/at least one admin/.test(line)) continue;
    if (/replace\(\/\^DFA:/.test(line)) continue;
    if (/logErr\(/.test(line)) continue;
    bad.push(line.trim());
  }
  assertEquals(bad, [], bad.join("\n"));
});

// ---- QA round 6 (live staff QA, Dec 6 21:59–22:08 PKT) ------------------------------------------------------------------
Deno.test("R6-1: Resend proves the old link is replaced (token fingerprint changes) or sends nothing", async () => {
  mails.length = 0; setInviteMailer(goodMailer);
  { const db = resendDb(); const r = await resend(db); const b = await r!.json();
    assertEquals([r!.status, b.ok, b.previous_invite_replaced], [200, true, true]); assert(typeof b.sent_at === "string"); assertEquals(mails.length, 1);
    assertMatch(acts(db)[0].summary, /the earlier link no longer works/); }
  // generateLink "worked" but the stored token did not change: the old link would still open -> nothing is sent
  mails.length = 0;
  { const db = resendDb({ rotate: false }); const { out: r, logs } = await withLog(() => resend(db)); const b = await r!.json();
    assertEquals([r!.status, b.error, b.code], [500, FIXED_ERR.resendLink, "resend_failed"]); assertEquals(mails.length, 0);
    assertEquals(db.rpcCalls.filter((c) => c.fn === "invite_send_release").length, 1, "claim given back");
    assertEquals(acts(db).map((a) => a.action), ["staff_invite_resend_failed"]); assertMatch(acts(db)[0].summary, /earlier link still works/);
    assertMatch(JSON.stringify(logs), /invite token unchanged/); assertFalse(JSON.stringify(logs).includes(TOKEN)); }
  // the fingerprint read itself fails: nothing is minted or sent
  { const db = resendDb({ fpErr: { message: "permission denied" } }); const { out: r } = await withLog(() => resend(db));
    assertEquals([r!.status, (await r!.json()).error], [500, FIXED_ERR.resendCheck]); assertFalse(db.authCalls.some((c) => c.fn === "generateLink")); assertEquals(mails.length, 0); }
  assertMatch(src("supabase/migrations/20261206120000_invite_resend_hardening.sql"), /grant execute on function public\.invite_token_fingerprint\(uuid\) to service_role;/);
});
Deno.test("R6-1: every send path uses the same 5-minute claim; a refused resend is logged and says the earlier link still works", async () => {
  mails.length = 0; setInviteMailer(goodMailer);
  const pro = src("supabase/functions/admission/pro.ts");
  // the only two places that mint an invite link + mail it both call invite_send_claim
  assertEquals((pro.match(/generateLink\(\{ type: "invite"/g) || []).length, 2);
  assertEquals((pro.match(/db\.rpc\("invite_send_claim"/g) || []).length, 2);
  assertEquals((pro.match(/INVITE_MAILER\(/g) || []).length, 2);
  const db = resendDb({ claim: 120 }); const r = await resend(db); const b = await r!.json();
  assertEquals([r!.status, b.retry_after, b.code], [429, 120, "wait"]); assertMatch(b.error, /earlier link still works/);
  assertEquals(acts(db)[0].action, "staff_invite_resend_refused"); assertEquals(acts(db)[0].details.retry_after, 120);
  // first invite: a failing claim is logged (not silently ignored), the invite itself still goes out
  const d2 = fakeDb(answerOk, okAuth(), { invite_send_claim: () => ({ data: null, error: { message: "claim down" } }) });
  const { out: r2, logs } = await withLog(() => invite(d2)); assertEquals(r2!.status, 200); assertMatch(JSON.stringify(logs), /claim down/);
});
Deno.test("R6-2: 'sent' only when the provider accepted it; off / error / anything else is the fixed failure text", async () => {
  for (const res of ["off", "error", "skipped", ""]) {
    mails.length = 0; setInviteMailer(async () => res as any);
    const db = resendDb(); const { out: r } = await withLog(() => resend(db)); const b = await r!.json();
    assertEquals([r!.status, b.error], [502, FIXED_ERR.resendMail], res); assertFalse(b.ok === true);
    // the token was already rotated, so the text must not promise the earlier link still works
    assertMatch(b.error, /earlier link may no longer work\. Press Resend invite again/); assertFalse(/still works/.test(b.error));
    assertEquals(db.rpcCalls.filter((c) => c.fn === "invite_send_release").length, 1, "claim given back so they can retry now");
    assertEquals(acts(db).map((a) => a.action), ["staff_invite_resend_failed"]); assertMatch(acts(db)[0].summary, /may no longer work/);
  }
  setInviteMailer(async () => { throw new Error("Resend 422: invalid"); });
  { const db = resendDb(); const { out: r } = await withLog(() => resend(db)); assertEquals(r!.status, 502); }
  setInviteMailer(goodMailer);
  // index.ts: send() returns "sent" only after Resend answered 2xx
  const idx = src("supabase/functions/admission/index.ts");
  assertMatch(idx, /if \(!res\.ok\) \{[\s\S]{0,200}throw new Error\(`Resend \$\{res\.status\}/);
});
Deno.test("R6-1: Accounts rows show when the last invite went out and how long until Resend is allowed", async () => {
  const U1 = "00000000-0000-0000-0000-0000000000d1";
  const sentAt = new Date(Date.now() - 60_000).toISOString();
  const db = fakeDb((c) => {
    if (c.table === "profiles") return { data: [{ id: U1, username: "a", role: "staff", created_at: "x" }] };
    if (c.table === "staff_invite_sends") return { data: [{ user_id: U1, sent_at: sentAt }] };
    return { data: [], error: null };
  }, { listUsers: () => ({ data: { users: [{ id: U1, email: "a@e.co" }] } }) }, { invite_pending_ids: () => ({ data: [U1], error: null }) });
  const b = await (await handlePro(db, { action: "pro_accounts" }, admin, "admin", ctx))!.json();
  assertEquals(b.rows[0].invite_sent_at, sentAt); assert(b.rows[0].resend_in > 230 && b.rows[0].resend_in <= 240, String(b.rows[0].resend_in));
});

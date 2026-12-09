// deno test tests/owner-branches.test.ts — owner -> admins -> staff (migration 20261207090000_owner_admin_branches.sql, branch.ts).
// The database side (RLS, header guard, triggers, reassign) is tested in tests/sql/owner-branches.test.sql.
import { assert, assertEquals, assertFalse, assertMatch } from "jsr:@std/assert@1";
import { scopeDb, scopeHeader, resolveScope, teamGuard, actorNames, cleanCode, regLink, formLink, adminInviteMail, branchNameOk, OWNER_ONLY_ACTIONS, TEAM_ACTIONS, SCOPED_TABLES, OWNER_SCOPE, type Scope } from "../supabase/functions/admission/branch.ts";
import { handlePro, setInviteMailer } from "../supabase/functions/admission/pro.ts";
import { allowed, emptyPerms } from "../supabase/functions/admission/prologic.ts";

const src = (p: string) => Deno.readTextFileSync(new URL("../" + p, import.meta.url));
type Call = { table: string; op: string; args: unknown[]; chain: [string, unknown[]][] };
function fakeDb(answer: (c: Call) => any, opts: { rpc?: (fn: string, a: any) => any; auth?: Record<string, any> } = {}) {
  const calls: Call[] = [], rpcs: { fn: string; args: any }[] = [], authCalls: { fn: string; args: unknown[] }[] = [];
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
  const admin = new Proxy({}, { get: (_t, fn: string) => (...args: unknown[]) => { authCalls.push({ fn, args }); return Promise.resolve(opts.auth?.[fn] ? opts.auth[fn](...args) : { data: null, error: null }); } });
  return { calls, rpcs, authCalls, from: builder, rpc: (fn: string, a: any = {}) => { rpcs.push({ fn, args: a }); return Promise.resolve(opts.rpc ? opts.rpc(fn, a) : { data: null, error: null }); }, auth: { admin } };
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const A: Scope = { owner: false, branches: [11], branch: 11, adminOf: 11, name: "Lahore team" };
const ctxFor = (scope: Scope) => ({ json, today: () => "2026-12-07", scope });
const chainHas = (c: Call, k: string, v?: unknown) => c.chain.some(([n, a]) => n === k && (v === undefined || JSON.stringify(a) === JSON.stringify(v)));

Deno.test("scopeDb: select/update/delete on student tables get branch_id IN (mine); inserts, other tables, rpc and auth pass through", async () => {
  const db = fakeDb(() => ({ data: [], error: null }));
  const s = scopeDb(db, [11]) as any;
  await s.from("enrollments").select("id").eq("id", 5);
  await s.from("payments").update({ x: 1 }).eq("id", 2);
  await s.from("student_notes").delete().eq("id", 3);
  await s.from("doc_jobs").insert({ a: 1 });
  await s.from("profiles").select("*");
  await s.rpc("attendance_save", {});
  const [e, p, n, d, pr] = db.calls;
  assert(chainHas(e, "in", ["branch_id", [11]]) && chainHas(p, "in", ["branch_id", [11]]) && chainHas(n, "in", ["branch_id", [11]]));
  assertFalse(chainHas(d, "in"), "insert is not filtered (the database fills and guards branch_id)");
  assertFalse(chainHas(pr, "in"), "profiles is not a branch table");
  assertEquals(db.rpcs[0].fn, "attendance_save");
  assert(scopeDb(db, null) === db, "owner: unchanged client");
  await (scopeDb(db, []) as any).from("batches").select("*");
  assert(chainHas(db.calls.at(-1)!, "in", ["branch_id", [0]]), "an empty scope matches nothing");
  for (const t of ["enrollments", "payments", "fee_adjustments", "student_fee_pause", "student_meta", "student_notes", "attendance", "class_sessions", "batches", "doc_jobs", "email_log", "enrollment_audit", "admin_activity", "staff_permissions"]) assert(SCOPED_TABLES.has(t), t);
});

Deno.test("scopeHeader: owner sends none, admin sends their branch, empty scope sends 0", () => {
  assertEquals(scopeHeader(OWNER_SCOPE), null);
  assertEquals(scopeHeader(A), "11");
  assertEquals(scopeHeader({ owner: false, branches: [3, 2], branch: 3 }), "3,2");
  assertEquals(scopeHeader({ owner: false, branches: [], branch: null }), "0");
});

function scopeDbFor(rows: { mine?: any; sp?: any; home?: any; un?: number }) {
  return fakeDb((c) => {
    if (c.table === "branches" && chainHas(c, "eq", ["admin_user", "u1"])) return { data: rows.mine ?? null, error: null };
    if (c.table === "branches" && chainHas(c, "eq", ["kind", "unassigned"])) return { data: { id: rows.un ?? 2 }, error: null };
    if (c.table === "branches") return { data: rows.home ?? null, error: null };
    if (c.table === "staff_permissions") return { data: rows.sp ?? null, error: null };
    return { data: null, error: null };
  });
}
Deno.test("resolveScope: owner, active admin, switched-off admin, owner's staff (+Unassigned), admin's staff, staff of a switched-off team, website user", async () => {
  assertEquals((await resolveScope(scopeDbFor({}), "u1", "admin")).scope, OWNER_SCOPE);
  const a = await resolveScope(scopeDbFor({ mine: { id: 11, kind: "admin", name: "Lahore team", disabled: false } }), "u1", "staff");
  assertEquals([a.role, a.scope.branches, a.scope.adminOf], ["admin", [11], 11]);
  const off = await resolveScope(scopeDbFor({ mine: { id: 11, kind: "admin", name: "X", disabled: true } }), "u1", "staff");
  assertEquals([off.role, off.perms?.disabled, off.scope.branches], ["staff", true, []]);
  const os = await resolveScope(scopeDbFor({ sp: { user_id: "u1", branch_id: 1, view_students: true }, home: { id: 1, kind: "owner", name: "Owner", disabled: false }, un: 2 }), "u1", "staff");
  assertEquals([os.role, os.scope.branches, os.scope.branch, os.perms?.view_students], ["staff", [1, 2], 1, true]);
  const as = await resolveScope(scopeDbFor({ sp: { user_id: "u1", branch_id: 11, attendance: true }, home: { id: 11, kind: "admin", name: "L", disabled: false } }), "u1", "staff");
  assertEquals([as.scope.branches, as.perms?.attendance, as.perms?.disabled], [[11], true, false]);
  const ds = await resolveScope(scopeDbFor({ sp: { user_id: "u1", branch_id: 11, attendance: true }, home: { id: 11, kind: "admin", name: "L", disabled: true } }), "u1", "staff");
  assertEquals([ds.perms?.disabled, ds.scope.branches], [true, []]);
  assertEquals((await resolveScope(scopeDbFor({}), "u1", "user")).role, null);
});

Deno.test("owner-only actions: an admin gets 403 for every one, before anything is read or written", async () => {
  for (const a of OWNER_ONLY_ACTIONS) {
    const db = fakeDb(() => ({ data: null, error: null }));
    const r = await handlePro(db, { action: a, user_id: "x", branch_id: 5, confirm: "REMOVE" }, { id: "adm" }, "admin", ctxFor(A));
    assertEquals(r!.status, 403, a); assertMatch((await r!.json()).error, /Only the owner/);
    assertEquals(db.calls.length + db.rpcs.length, 0, a + ": nothing touched");
  }
  for (const a of ["set_emails", "cert_images", "pro_role_set", "pro_account_delete", "pro_reminder_settings"]) assert(OWNER_ONLY_ACTIONS.has(a));
  const ix = src("supabase/functions/admission/index.ts");
  assertMatch(ix, /if \(!scope\.owner && OWNER_ONLY_ACTIONS\.has\(String\(body\.action \|\| ""\)\)\) return json\(\{ error: "Only the owner can do this\." \}, 403\);/);
});

Deno.test("team guard: an admin manages only their own team's staff; the owner manages admins on the Admins tab", async () => {
  const team = (sp: any, adm: any = null) => fakeDb((c) => c.table === "branches" ? { data: adm } : c.table === "staff_permissions" ? { data: sp } : { data: null });
  assertEquals((await teamGuard(team({ user_id: "s1", branch_id: 12 }), A, "s1", "adm"))?.status, 404, "other team's staff");
  assertEquals(await teamGuard(team({ user_id: "s1", branch_id: 11 }), A, "s1", "adm"), null, "own team");
  assertEquals((await teamGuard(team(null, { id: 12, kind: "admin" }), A, "a2", "adm"))?.status, 400, "another admin");
  assertEquals((await teamGuard(team({ user_id: "adm", branch_id: 11 }), A, "adm", "adm"))?.status, 400, "self");
  assertEquals((await teamGuard(team(null, { id: 12, kind: "admin" }), OWNER_SCOPE, "a2", "own"))?.status, 400, "owner: staff actions don't apply to admins");
  assertEquals(await teamGuard(team({ user_id: "s1", branch_id: 12 }), OWNER_SCOPE, "s1", "own"), null, "owner: anyone's staff");
  assertEquals((await teamGuard(team(null, null), OWNER_SCOPE, "s1", "own", { adminTarget: true }))?.status, 404, "admin resend needs an admin");
  for (const a of TEAM_ACTIONS) {
    const db = team({ user_id: "s9", branch_id: 12 });
    const r = await handlePro(db, { action: a, user_id: "s9", perms: {}, on: true }, { id: "adm" }, "admin", ctxFor(A));
    assertEquals(r!.status, 404, a); assertMatch((await r!.json()).error, /not in your team/);
    assertFalse(db.calls.some((c) => c.op !== "select"), a + ": nothing written");
  }
});

const NEWID = "00000000-0000-0000-0000-0000000000ab";
const okAuth = { listUsers: () => ({ data: { users: [] } }), generateLink: () => ({ data: { user: { id: NEWID }, properties: { hashed_token: "HASHED" } }, error: null }), deleteUser: () => ({ error: null }) };
Deno.test("admin invite (owner): login + profile staff + own team row with a link code + permissions row moved into it; admin email; nothing secret returned", async () => {
  const mails: { to: string; subject: string; text: string }[] = [];
  setInviteMailer(async (to, subject, text) => { mails.push({ to, subject, text }); return "sent"; });
  const db = fakeDb((c) => c.table === "branches" && c.op === "insert" ? { data: { id: 21, code: "abcdefghij123456" }, error: null } : c.table === "profiles" && c.op === "select" ? { data: { full_name: "Owner" } } : { data: null, error: null }, { auth: okAuth });
  const r = await handlePro(db, { action: "pro_admin_invite", full_name: "TEST Admin", email: "test.admin@example.com", branch_name: "TEST Team" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE));
  const b = await r!.json(); assertEquals(r!.status, 200, JSON.stringify(b));
  assertEquals([b.ok, b.branch_id, b.id], [true, 21, NEWID]);
  const ins = db.calls.find((c) => c.table === "branches" && c.op === "insert")!.args[0] as any;
  assertEquals([ins.kind, ins.name, ins.admin_user, ins.created_by], ["admin", "TEST Team", NEWID, "own"]);
  const up = db.calls.find((c) => c.table === "staff_permissions" && c.op === "upsert")!.args[0] as any;
  assertEquals([up.user_id, up.branch_id], [NEWID, 21]);
  assertMatch(mails[0].subject, /admin login is ready/); assertMatch(mails[0].text, /add your own teachers and staff/);
  assertFalse(/HASHED|token|password|link/i.test(JSON.stringify(b)));
  assert(db.calls.some((c) => c.table === "admin_activity" && /Invited TEST Admin as admin \(team: TEST Team\)/.test((c.args[0] as any).summary)));
  setInviteMailer(null);
});
Deno.test("admin invite: when the email can't go out the team row and the login are both removed", async () => {
  setInviteMailer(async () => "error");
  const db = fakeDb((c) => c.table === "branches" && c.op === "insert" ? { data: { id: 22, code: "abcdefghij123456" }, error: null } : { data: null, error: null }, { auth: okAuth });
  const r = await handlePro(db, { action: "pro_admin_invite", full_name: "TEST Admin", email: "t@example.com", branch_name: "TEST Team" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE));
  assertEquals(r!.status, 502);
  assert(db.calls.some((c) => c.table === "branches" && c.op === "delete" && chainHas(c, "eq", ["id", 22])), "team row removed");
  assert(db.authCalls.some((c) => c.fn === "deleteUser"), "login removed");
  setInviteMailer(null);
});
Deno.test("admin invite needs a team name; an admin can't invite admins", async () => {
  const db = fakeDb(() => ({ data: null, error: null }), { auth: okAuth });
  assertEquals((await handlePro(db, { action: "pro_admin_invite", full_name: "X Y", email: "t@example.com", branch_name: "" }, { id: "own" }, "admin", ctxFor({ ...OWNER_SCOPE, branch: null })))!.status, 400);
  assertEquals((await handlePro(db, { action: "pro_admin_invite", full_name: "X Y", email: "t@example.com", branch_name: "Team" }, { id: "adm" }, "admin", ctxFor(A)))!.status, 403);
  assertEquals(branchNameOk("  Lahore\n team "), "Lahore team"); assertEquals(branchNameOk("x"), null);
});

Deno.test("staff invite by an admin: the new staff member joins the admin's own team", async () => {
  setInviteMailer(async () => "sent");
  const db = fakeDb((c) => c.table === "profiles" && c.op === "select" ? { data: { full_name: "A" } } : { data: null, error: null }, { auth: okAuth });
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "TEST Teacher", email: "tt@example.com", preset: "teacher", branch_id: 99 }, { id: "adm" }, "admin", ctxFor(A));
  assertEquals(r!.status, 200);
  const ups = db.calls.filter((c) => c.table === "staff_permissions" && c.op === "upsert").map((c) => c.args[0] as any);
  assert(ups.length >= 1 && ups.every((u) => u.branch_id === 11), "always the admin's team, never body.branch_id");
  assertFalse(db.calls.some((c) => c.table === "branches" && c.op === "insert"));
  setInviteMailer(null);
});

Deno.test("accounts: an admin's list is only their own team's staff (no owner, admins or website users)", async () => {
  const db = fakeDb((c) => c.table === "staff_permissions" && c.op === "select" ? { data: [{ user_id: "adm", branch_id: 11 }, { user_id: "s1", branch_id: 11 }] } : c.table === "branches" ? { data: [{ id: 11, kind: "admin", name: "L", admin_user: "adm" }] } : { data: [] }, { auth: { listUsers: () => ({ data: { users: [] } }) } });
  const r = await handlePro(db, { action: "pro_accounts" }, { id: "adm" }, "admin", ctxFor(A));
  assertEquals(r!.status, 200);
  const pq = db.calls.find((c) => c.table === "profiles" && c.op === "select")!;
  const inIds = pq.chain.find(([n]) => n === "in")![1] as any[];
  assertEquals(inIds[0], "id"); assert(inIds[1].includes("s1") && !inIds[1].includes("adm"));
  assert(chainHas(pq, "eq", ["role", "staff"]));
});

Deno.test("reassign (owner): one RPC with ids, target and reason; database messages pass through, others are fixed text", async () => {
  const db = fakeDb(() => ({ data: null }), { rpc: (_f, a) => a.p_branch === 9 ? { data: null, error: { message: "DFA: Pick an active admin (or yourself)." } } : { data: { moved: 2 }, error: null } });
  const ok = await handlePro(db, { action: "pro_reassign", ids: [5, "6", -1], to_branch: 3, reason: "TEST" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE));
  assertEquals((await ok!.json()).moved, 2);
  assertEquals(db.rpcs[0], { fn: "enrollment_reassign", args: { p_ids: [5, 6], p_branch: 3, p_actor: "own", p_reason: "TEST" } });
  const bad = await handlePro(db, { action: "pro_reassign", ids: [5], to_branch: 9 }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE));
  assertEquals([bad!.status, (await bad!.json()).error], [400, "Pick an active admin (or yourself)."]);
});

Deno.test("owner admin actions: new link, remove and switch off need the right target and typed confirms", async () => {
  const br = (kind: string) => fakeDb((c) => c.table === "branches" && c.op === "select" ? { data: { id: 5, kind, name: "T", admin_user: "a5" } } : { data: { id: 5, code: "newcodexxxx" }, error: null });
  assertEquals((await handlePro(br("admin"), { action: "pro_branch_code", branch_id: 5 }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE)))!.status, 400);
  assertEquals((await handlePro(br("unassigned"), { action: "pro_branch_code", branch_id: 5, confirm: "NEW LINK" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE)))!.status, 404);
  const ok = await handlePro(br("admin"), { action: "pro_branch_code", branch_id: 5, confirm: "NEW LINK" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE));
  assertEquals(ok!.status, 200);
  assertEquals((await handlePro(br("admin"), { action: "pro_admin_remove", branch_id: 5 }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE)))!.status, 400);
  const rm = br("admin");
  assertEquals((await handlePro(rm, { action: "pro_admin_remove", branch_id: 5, confirm: "REMOVE" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE)))!.status, 200);
  const pu = rm.calls.find((c) => c.table === "profiles" && c.op === "update")!;
  assertEquals(pu.args[0], { role: "user" }); assert(chainHas(pu, "eq", ["role", "staff"]));
  const bu = rm.calls.find((c) => c.table === "branches" && c.op === "update")!.args[0] as any;
  assertEquals([bu.admin_user, bu.disabled], [null, true]);
  assertEquals((await handlePro(br("owner"), { action: "pro_admin_disable", branch_id: 5, on: true }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE)))!.status, 404);
  assertEquals((await handlePro(fakeDb(() => ({ data: { id: 1 } })), { action: "pro_role_set", user_id: "a5", role: "user" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE)))!.status, 400, "admins leave through the Admins tab");
});

Deno.test("links: opaque codes only; website and Google Form links; never an admin name", () => {
  assertEquals(cleanCode(" ABCdef1234567 "), "abcdef1234567");
  for (const bad of ["", "short", "has space 12345", "a".repeat(25), "<script>12345", null]) assertEquals(cleanCode(bad), null);
  assertEquals(regLink("https://www.deutschfuralle.com", "abcdefghij12"), "https://www.deutschfuralle.com/registration.html?a=abcdefghij12");
  assertEquals(regLink("https://x", "BAD"), null);
  const pre = "https://docs.google.com/forms/d/e/1FAIpQLSdAbCdEfGhIjKlMnOpQrStUv/viewform?usp=pp_url&entry.123456789=";
  assertEquals(formLink(pre, "abcdefghij12"), pre + "abcdefghij12");
  assertEquals(formLink("https://evil.example/viewform?usp=pp_url&entry.123456789=", "abcdefghij12"), null);
  assertEquals(formLink(pre, null), null);
  const m = adminInviteMail("Sara Khan", "https://www.deutschfuralle.com/account.html#x");
  assertMatch(m.text, /^Hi Sara,/); assertFalse(/deutschfuraalle@gmail\.com|\+92|wa\.me/i.test(m.text));
});

Deno.test("pro_me is open to any enabled portal login; a switched-off one is refused", () => {
  assert(allowed("staff", "pro_me", emptyPerms()));
  assertFalse(allowed("staff", "pro_me", { ...emptyPerms(), disabled: true }));
});

Deno.test("intake routing: the form's referral code (or the person's own website lead) picks the team through branch_for_intake; anything else is Unassigned; nothing about the admin is returned", () => {
  const ix = src("supabase/functions/admission/index.ts");
  const intake = ix.slice(ix.indexOf('if (body.action === "intake")'), ix.indexOf('if (body.action === "verify")'));
  assertMatch(intake, /const bc = cleanCode\(body\.branch_code\);/);
  assertMatch(intake, /db\.rpc\("branch_for_intake", \{ p_code: bc, p_email: email, p_phone: /);
  assertMatch(intake, /eq\("kind", "unassigned"\)/);
  assertMatch(intake, /upsert\(\{ \.\.\.\(branchId \? \{ branch_id: branchId \} : \{\}\), email/);
  assertFalse(/branch_id: branchId[^\n]*return json\([^)]*branch/.test(intake));
  for (const m of intake.matchAll(/return json\(([^;]*)\);/g)) assertFalse(/branch|admin/i.test(m[1]), "no branch/admin in intake responses: " + m[1]);
  // portal: non-owners get the header-guarded, scoped client; ids from other teams are "not found"
  assertMatch(ix, /global: \{ headers: \{ "x-dfa-branches": hdr \} \}/);
  assertMatch(ix, /if \(!\(await one\("enrollments", body\.id\)\)\) return nf\(\);/);
  // the Apps Script snippet passes the prefilled question to intake
  const gs = src("tools/registration-branch-code.gs");
  assertMatch(gs, /branch_code: get\(\/referral code\|branch code\/i\)/);
  assertMatch(gs, /setRequired\(false\)/);
});

Deno.test("website form: ?a= code is carried (format-checked) to the leads function and the WhatsApp/email text, and onto the Google Form link", async () => {
  const html = src("registration.html");
  assertMatch(html, /get\('a'\)/); assertMatch(html, /\/\^\[a-z0-9\]\{10,24\}\$\/\.test\(v\)/);
  assertMatch(html, /branch_code:REF\|\|null/); assertMatch(html, /\(REF\?'\\nRef: '\+REF:''\)/);
  assertMatch(html, /a\.href=GFORM_PREFILL\+REF/);
  assertFalse(/deutschfuraalle@gmail\.com/.test(html));
  const leads = src("supabase/functions/leads/index.ts");
  assertMatch(leads, /branch_code: branchCode\(b\.branch_code\)/);
  (Deno as any).serve = () => ({ finished: Promise.resolve(), shutdown() {} });
  const { branchCode } = await import("../supabase/functions/leads/index.ts");
  assertEquals(branchCode(" AbCdEf123456 "), "abcdef123456"); assertEquals(branchCode("x'; drop"), null); assertEquals(branchCode(undefined), null);
});

Deno.test("permanent delete is owner only (pro_remove, pro_delete_test); revoke/refund/discount stay with admins per flag", () => {
  for (const a of ["pro_remove", "pro_delete_test", "pro_lead_assign"]) assert(OWNER_ONLY_ACTIONS.has(a), a);
  for (const a of ["pro_revoke", "pro_restore", "pro_adjust", "pro_mark_test"]) assertFalse(OWNER_ONLY_ACTIONS.has(a), a);
});

Deno.test("staff invite by an admin never reveals whether the email already has a website login", async () => {
  const auth = { listUsers: () => ({ data: { users: [{ id: "u9", email: "known@example.com" }] } }) };
  const db = fakeDb(() => ({ data: null, error: null }), { auth, rpc: () => ({ data: false, error: null }) });
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "TEST X", email: "known@example.com" }, { id: "adm" }, "admin", ctxFor(A));
  const b = await r!.json(); assertEquals(r!.status, 409);
  assertFalse(/already has a login|role/i.test(b.error)); assertMatch(b.error, /can't be invited/);
});

Deno.test("website leads: listed through my scope, contacts masked without see_contacts, team names only for the owner", async () => {
  const lead = { id: "11111111-1111-4111-8111-111111111111", created_at: "2026-12-07T00:00:00Z", name: "TEST Lead", phone: "+923001234567", email: "lead@example.com", course: "A1", timing: "Evening", message: null, branch_id: 11, enrollment_id: null, is_test: true };
  const mk = () => fakeDb((c) => c.table === "registration_leads" ? { data: [lead], error: null } : c.table === "branches" ? { data: [{ id: 11, kind: "admin", name: "Lahore team" }] } : { data: [] });
  const staff = { owner: false, branches: [11], branch: 11 } as Scope;
  const db1 = mk();
  const r1 = await handlePro(scopeDb(db1, [11]), { action: "pro_leads" }, { id: "s1" }, "staff", { ...ctxFor(staff), perms: { ...emptyPerms(), view_students: true } });
  const b1 = await r1!.json();
  assert(chainHas(db1.calls[0], "in", ["branch_id", [11]]), "leads are read inside my team only");
  assertEquals([b1.contacts, b1.rows[0].phone.includes("•"), b1.rows[0].branch_name], [false, true, undefined]);
  const b2 = await (await handlePro(mk(), { action: "pro_leads" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE)))!.json();
  assertEquals([b2.rows[0].phone, b2.rows[0].branch_name], ["+923001234567", "Lahore team"]);
  assert(allowed("staff", "pro_leads", { ...emptyPerms(), view_students: true })); assertFalse(allowed("staff", "pro_leads", emptyPerms()));
});

Deno.test("adding a student from a website lead: the student inherits the lead's team and the lead is marked", async () => {
  const LID = "22222222-2222-4222-8222-222222222222";
  const db = fakeDb((c) => {
    if (c.table === "registration_leads" && c.op === "select") return { data: { id: LID, name: "TEST Lead", phone: "+923001234567", email: null, branch_id: 11, enrollment_id: null } };
    if (c.table === "courses") return { data: { code: "a1-normal", name: "A1" } };
    if (c.table === "enrollments" && c.op === "select") return { data: [] };
    if (c.table === "enrollments" && c.op === "insert") return { data: { id: 77, student_id: null, full_name: "TEST Lead" }, error: null };
    return { data: null, error: null };
  });
  const r = await handlePro(db, { action: "pro_add_student", lead_id: LID, email: "lead@example.com", course_code: "a1-normal", branch_id: 99 }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE));
  assertEquals(r!.status, 200, JSON.stringify(await r!.clone().json()));
  const ins = db.calls.find((c) => c.table === "enrollments" && c.op === "insert")!.args[0] as any;
  assertEquals([ins.branch_id, ins.full_name, ins.phone], [11, "TEST Lead", "+923001234567"], "lead's team (not the picked one: the lead is not Unassigned)");
  const lu = db.calls.find((c) => c.table === "registration_leads" && c.op === "update")!;
  assertEquals(lu.args[0], { enrollment_id: 77 });
  const gone = fakeDb(() => ({ data: null }));
  assertEquals((await handlePro(gone, { action: "pro_add_student", lead_id: LID, email: "x@example.com", course_code: "a1-normal" }, { id: "adm" }, "admin", ctxFor(A)))!.status, 404, "another team's lead is not found");
});

Deno.test("history names: a non-owner sees names only for their own team and the owner; a moved student's earlier team is unnamed", async () => {
  const db = fakeDb((c) => {
    if (c.table === "staff_permissions") return { data: [{ user_id: "mine" }] };
    if (c.table === "profiles" && chainHas(c, "eq", ["role", "admin"])) return { data: [{ id: "own" }] };
    if (c.table === "profiles") return { data: [{ id: "mine", full_name: "My Teacher" }, { id: "own", full_name: "Owner" }] };
    return { data: [] };
  });
  const m = await actorNames(db, A, ["mine", "own", "old"], (p) => p.full_name);
  assertEquals([m.get("mine"), m.get("own"), m.get("old")], ["My Teacher", "Owner", "Earlier team"]);
  const pq = db.calls.filter((c) => c.table === "profiles").at(-1)!;
  assertFalse(JSON.stringify(pq.chain).includes("old"), "the earlier team's profile is never read");
  const all = await actorNames(fakeDb(() => ({ data: [{ id: "old", full_name: "Old Teacher" }] })), OWNER_SCOPE, ["old"], (p) => p.full_name);
  assertEquals(all.get("old"), "Old Teacher");
});

Deno.test("staff invite by an admin: a pending invite elsewhere gets the same neutral message", async () => {
  const auth = { listUsers: () => ({ data: { users: [{ id: "u9", email: "pending@example.com" }] } }) };
  const db = fakeDb(() => ({ data: null, error: null }), { auth, rpc: () => ({ data: true, error: null }) });
  const r = await handlePro(db, { action: "pro_staff_invite", full_name: "TEST X", email: "pending@example.com" }, { id: "adm" }, "admin", ctxFor(A));
  const b = await r!.json(); assertEquals(r!.status, 409);
  assertFalse(/already has an invite|resend/i.test(b.error)); assertMatch(b.error, /can't be invited/);
  const dbo = fakeDb(() => ({ data: null, error: null }), { auth, rpc: () => ({ data: true, error: null }) });
  const ro = await handlePro(dbo, { action: "pro_staff_invite", full_name: "TEST X", email: "pending@example.com" }, { id: "own" }, "admin", ctxFor(OWNER_SCOPE));
  assertMatch((await ro!.json()).error, /already has an invite/, "owner keeps the helpful message");
});

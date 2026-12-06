// deno test tests/staff-qa-r6.test.ts — QA round 6 (Dec 6): the server refuses what the UI now hides for a Teacher.
import { assert, assertEquals, assertFalse } from "jsr:@std/assert@1";
import { allowed, applyPreset, canSeeMoney, denyMessage, PERM_KEYS, type StaffPerms } from "../supabase/functions/admission/prologic.ts";

const src = (p: string) => Deno.readTextFileSync(new URL("../" + p, import.meta.url));
const IDX = src("supabase/functions/admission/index.ts");
const TEACHER = applyPreset("teacher");
const ALL = Object.fromEntries(PERM_KEYS.map((k) => [k, true])) as unknown as StaffPerms;

Deno.test("R6-3: a Teacher has no money access, and activation is admin-only for every staff profile", () => {
  assertFalse(canSeeMoney("staff", TEACHER));
  assertFalse(allowed("staff", "activate", TEACHER));
  assertFalse(allowed("staff", "activate", applyPreset("front_desk")));
  assertFalse(allowed("staff", "activate", ALL), "even with every flag on, staff cannot activate");
  assertFalse(allowed("staff", "set_plan", TEACHER));
  assertFalse(allowed("staff", "record_payment", TEACHER));
  assert(allowed("admin", "activate", null));
  assertEquals(denyMessage("activate", TEACHER), "You do not have permission to do this. Ask an admin.");
});

Deno.test("R6-4: pro_reveal is refused without See contact details, allowed with it", () => {
  assertFalse(TEACHER.see_contacts);
  assertFalse(allowed("staff", "pro_reveal", TEACHER));
  assert(allowed("staff", "pro_reveal", { ...TEACHER, see_contacts: true }));
  assertFalse(allowed("staff", "pro_reveal", { ...TEACHER, see_contacts: true, disabled: true }));
  assertEquals(denyMessage("pro_reveal", TEACHER), "You do not have permission to do this. Ask an admin.");
});

Deno.test("R6-5: pro_activity (card Activity history) is refused without the Activity log permission", () => {
  assertFalse(TEACHER.view_activity);
  assertFalse(allowed("staff", "pro_activity", TEACHER));
  assert(allowed("staff", "pro_activity", { ...TEACHER, view_activity: true }));
});

Deno.test("R6: index.ts checks allowed() with a 403 before any pro handler runs", () => {
  const gate = IDX.indexOf("if (!allowed(role, String(body.action");
  const pro = IDX.indexOf("await handlePro(db, body, u.user, role");
  assert(gate > 0 && pro > gate, "the permission gate comes before handlePro");
  assert(/if \(!allowed\(role, String\(body\.action \|\| ""\), perms\)\) return json\(\{[^\n]*\}, 403\)/.test(IDX));
});

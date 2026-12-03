import { test } from "node:test";
import assert from "node:assert/strict";
import { assertMembershipAdmin, assertMembershipTarget, validateMembershipRole } from "./membership-policy.ts";

test("only CEO and ADMIN can manage organization memberships", () => {
  for (const role of ["CEO", "ADMIN"]) assert.doesNotThrow(() => assertMembershipAdmin(role));
  for (const role of ["OPERATOR", "VIEWER", "AGENT", null, undefined])
    assert.throws(() => assertMembershipAdmin(role), /DENIED/);
});
test("roles are limited to the five existing membership roles", () => {
  for (const role of ["CEO", "ADMIN", "OPERATOR", "VIEWER", "AGENT"])
    assert.equal(validateMembershipRole(role), role);
  assert.throws(() => validateMembershipRole("OWNER"), /inválido/);
});
test("self role changes are rejected", () => {
  assert.throws(() => assertMembershipTarget("me", "me", true), /propio rol/);
});
test("targets outside the authorized organization are rejected", () => {
  assert.throws(() => assertMembershipTarget("me", "other", false), /DENIED/);
  assert.doesNotThrow(() => assertMembershipTarget("me", "other", true));
});
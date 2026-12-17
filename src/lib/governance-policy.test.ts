import { test } from "node:test";
import assert from "node:assert/strict";
import { assertGovernanceRole, canGovern } from "./governance-policy.ts";

test("approval and executive configuration authority is limited to CEO and ADMIN", () => {
  for (const role of ["CEO", "ADMIN"]) {
    assert.equal(canGovern(role), true);
    assert.doesNotThrow(() => assertGovernanceRole(role));
  }
  for (const role of ["OPERATOR", "VIEWER", "AGENT", "OWNER", null, undefined]) {
    assert.equal(canGovern(role), false);
    assert.throws(() => assertGovernanceRole(role), /DENIED/);
  }
});
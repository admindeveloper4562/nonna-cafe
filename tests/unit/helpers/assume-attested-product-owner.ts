import { afterEach, vi } from "vitest";
import * as mfa from "../../../src/runtime/staging-owner-mfa";

// Product tests start with a seeded authenticated actor and test a different
// boundary (authorization, CSRF, business scope, persistence, etc.). Stub only
// the attestation check for the registered synthetic fixture tuple. MFA itself
// is exercised without this helper in staging-owner-enrollment.test.ts.
type FixtureOwner = { id: string; email: string; sessionId: string };
let fixtures = new WeakMap<D1Database, FixtureOwner>();
const validate = mfa.stagingOwnerSessionValid;
let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
  fixtures = new WeakMap();
});

export function assumeAttestedProductOwner(db: D1Database, fixture: FixtureOwner) {
  fixtures.set(db, fixture);
  if (restore) return;
  const spy = vi.spyOn(mfa, "stagingOwnerSessionValid").mockImplementation((env, id, email, sessionId) => {
    const owner = env.DB && fixtures.get(env.DB);
    if (env.APP_ENV === "staging" && env.RESOURCE_SCOPE === "staging" && env.DATA_PROVENANCE === "isolated"
      && owner?.id === id && owner.email === email && owner.sessionId === sessionId) {
      return Promise.resolve(true);
    }
    return validate(env, id, email, sessionId);
  });
  restore = () => spy.mockRestore();
}

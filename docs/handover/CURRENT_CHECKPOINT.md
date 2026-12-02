# Current project checkpoint

Document version: 0.2.74
Updated: 2026-12-02 23:05 ICT

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `ae06a5fb81652dfa2c83514acb1cd782a386b2a1` (PR #45 merge). PR #43 is also merged; the prior registry reference to it as an outstanding candidate was stale.
- PR #45 source head `8b1f72df5d3de9f40a574aa8792d432b65bad765` has the same tree as its merge on `develop`: `c335d89dd83e7c32a8012f3c70f1ef0ac370def8`.
- PR #45 exact engineering/frozen-spec runs `46889635359` / `46889635484` passed. The reported result is 220 unit tests and 87 browser tests (307 total), plus synthetic recovery and zero reported dependency vulnerabilities.
- PR #45 staging workflow `46914403652` passed provenance, the migration/deploy step, and health-only smoke. The integrated-requalification job correctly skipped on exact artifact provenance. Production was untouched.

## Active work

- Consolidated PR #49: https://github.com/admindeveloper4562/nonna-cafe/pull/49, draft on `feature/dec02-integrated-qualification`. Published source checkpoint `a9130effe58fa69a313fb3f2366f4d3bd7ca2be7` is based on `ae06a5f` and preserves merge ancestry from #46–#48. The source PRs remain open drafts and are not described as merged. This checkpoint and route inventory update is being added to the draft before it is marked ready; inspect PR metadata for its latest exact head.
- Current follow-ups fix guest cancellation audit attribution under a staff-cancellation race, render published `/visit` structured settings, and allow authorized actual-table QR export while retaining synthetic warnings and local-only synthetic exports.
- New focused browser regressions are written. This workspace has no `node_modules`; they have not run locally. Exact combined qualification is pending. The 43 focused tests previously reported for PR #46 are branch-level evidence, not qualification of this combined tree.
- The 251-entry / 17-category `FULL_GAP_AUDIT.md` is an ID-level crosswalk. It does not mean 251 gaps have been independently reconciled or closed.

## Configuration and release state

- Registry 0.2.73 currently records 101 tasks: 91 complete, 10 in progress, zero not started. These are engineering task counts, not release readiness.
- Application remains 0.1.0 unreleased; immutable specifications remain 0.1.0 and 0.2.0. v0.19.0 is Engineering Completion and Owner Configuration Readiness, not a qualified release or production authorization.
- Integrated `develop` contains migrations 0001–0077. Candidate migration 0078 is not applied remotely. The #45 staging run's apply step passed; a direct migration-history read-back is still pending.
- Existing health-only Preview: https://staging-nonna.admin-developer4562.workers.dev. The guarded CI smoke checks `/healthz` 200 and application routes 404. Direct access from this restricted-egress task is denied by the outbound proxy, so no separate live request is claimed.

## Open gates

Publisher confirmation for CLOUD-001; actual business/menu/employee/bank/tax values; owner publication approval; physical iPad and printer; monitored email reply-to; live Resend and LINE delivery; privacy/legal activation; independent security review; provider-native recovery; production domain and explicit production approval. Authenticator-app MFA is owner-deferred; email verification is not MFA. No production deployment, live message, secret change, or new infrastructure was performed.

## Next action

Finish the final focused review and mark PR #49 ready only after exact-head contents are coherent; use the protected remote engineering/frozen-spec checks. Merge only after required checks pass; then verify integrated-tree provenance and the guarded staging boundary. The next dependency-ready task after this candidate is the remaining row-level reconciliation in `FULL_GAP_AUDIT.md` against the exact integrated evidence.

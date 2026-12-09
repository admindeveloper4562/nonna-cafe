# DEC-010 — Production Foundation implementation direction

Date: 2026-12-04
Status: owner-authorized implementation direction; release approval remains separate.

## Source and scope

The owner-authorized Production Foundation directive and its 2026-12-04 Cloud handoff release direct implementation of PF-01 through PF-30 as a coherent, production-capable foundation. The current batch closes the exact-head TypeScript defect and improves module activation/readiness reporting for PF-16, PF-17, PF-18, PF-24, and PF-25.

## Decisions

- Keep the frozen v0.1.0 and v0.2.0 specifications immutable. Application version remains 0.1.0 until a separately authorized release.
- Use the current live `develop` branch as the integration base. Preserve the production-foundation checkpoint branch and its original commit; old SHAs remain historical snapshots.
- Implement related functionality in coherent batches, inspect callers and contracts before editing, and qualify a completed batch rather than repeating the full suite after minor edits.
- Runtime configuration, source implementation, technical qualification, activation request, activation authorization, external verification, and release authorization are separate facts. A runtime flag is not qualification or permission to operate.
- Test with isolated synthetic data. Keep all protected and provider flags off by default. No production deployment, migration, data access, customer action, live provider message, DNS change, publication, or additional expenditure is authorized by this decision.
- Preserve independent security review and release gates G01–G13. G13 remains explicit owner approval of an exact release package after G01–G12 are evidenced.

## Current evidence

The current dedicated candidate and its exact checks are recorded in [the 2026-12-04 Production Foundation handover](../../handover/PRODUCTION_FOUNDATION_HANDOFF_2026-12-04.md). This decision authorizes implementation; it does not declare any PF requirement complete or authorize staging or production operation.

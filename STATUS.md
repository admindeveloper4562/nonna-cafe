# Project status

Document version: 0.2.21
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.9.0 (local candidate; not qualified)
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-28

## Current state

The Phase 6 code checkpoint is `b32e5a02e42e41d7b63da9b0751cdd22f4acbff1` on `feature/INIT-001-engineering-foundation`. Local milestones 0.2.0–0.8.0 remain qualified. The 0.9.0 candidate passes the local composite suite, but is not qualified: the P0 reservation retention/data-subject workflow and staged security gate remain open. GitHub CLI authentication is valid; `origin` has `main` only and no `develop`. No push is authorized or performed. The application remains version 0.1.0 and unreleased.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

Local D1 migrations 0001–0022 are applied. The public Worker provides published content, menu, experiences and privacy-conscious analytics ingestion; the admin APIs persist marketing records, bounded conversion-funnel aggregates, evidence-based attribution and versioned daily business metrics. Reservation campaign association uses a matching active reservation-destination parameter from that request only; a URL parameter does not prove a click or visit. Financial summaries use approved revisions only and separate synthetic from non-synthetic records. No actual restaurant financial data or customer source answers have been entered. Local synthetic reservation request/status, feedback, settings and administration APIs use typed contracts and role checks. Draft content, private media originals, unmoderated feedback and customer contact details remain outside public projections.

The local `/admin/` application now has working reservation operations, feedback moderation and aggregates, versioned restaurant settings, and synthetic user management alongside the previously qualified menu, CMS and Media Studio workflows. `/staff/` supports the pending queue, search/filter, allocation, confirmation, arrival and no-show operations with server-enforced permissions. Reservation, seating and notification data are synthetic; no email or LINE provider sends messages.

## Milestones

- **0.2.0 foundation and visual site:** qualified locally; responsive Thai-first site, accessibility, visual review and build passed.
- **0.3.0 digital menu:** qualified locally; bilingual browse, search, filtering, detail and synthetic menu passed.
- **0.4.0 persistent D1 and public APIs:** qualified locally; additive schema, fixtures and published-only APIs passed.
- **0.5.0 administration platform:** qualified locally; CMS, menu/category publication, RBAC and private media upload/review/replacement passed.
- **0.6.0 restaurant operations:** qualified locally; request through staff confirmation and arrival, capacity conflict protection, synthetic outbox recovery, feedback moderation, settings and user management passed. The final public entry is 426.10 kB / 128.17 kB gzip, below the 431.14 / 129.93 kB budget.
- **0.7.0 marketing studio:** qualified locally; persisted campaign, content calendar/studio, promotion/voucher, tracking/QR and staff redemption workflows passed in the full synthetic browser suite.
- **0.8.0 analytics and business intelligence:** qualified locally; bounded trends, financial scenarios and eight report types pass local verification. PERF-002 passed at 340.24 kB / 97.73 kB gzip, below the 426.10 / 128.17 kB public-entry target. This is local engineering qualification only.

Milestone qualification describes local engineering evidence only. Owner publication approval, physical iPad acceptance, staging, production identity/MFA and production release remain separate gates.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). P0 privacy retention and data-subject handling requires owner/legal policy; staged security review, hosted CI, a clean Codex Cloud run, owner publication approval, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. GitHub authentication currently works, but the remote has no `develop`; no branch has been pushed and no PR has been opened. Older history contains path-only workstation/cache references, documented under BLK-010.

## Verification and handover

Phase 6 local candidate check at code checkpoint `b32e5a02e42e41d7b63da9b0751cdd22f4acbff1`: 12 frozen documents verified; lint and TypeScript passed; 54 unit tests across 19 files passed; 34 serial Playwright tests passed (32 Chromium, 1 Firefox, 1 WebKit); production build passed. `npm audit --audit-level=high` reported zero vulnerabilities. The public entry is 340.27 kB / 97.75 kB gzip; admin is 323.31 / 66.33 kB; staff 16.94 / 4.63 kB; lazy AnalyticsDashboard 470.89 / 129.22 kB; Worker 846.06 / 160.29 kB. The small public-entry increase is from the interior-page navigation contrast fix; route/admin/staff/chart code remains split. No production data or services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The lazy System Health module is 4.33 / 1.60 kB. Local recovery evidence remains the prior OPS-001 synthetic 22-migration D1/R2 restore; it was not rerun because this phase changed no backup or migration code. That drill does not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

GitHub-hosted Actions and clean-cloud checkout remain unverified. `npm run setup:cloud` uses the pinned runtime and `npm ci`; the local browser suite recreates synthetic D1/R2 without the private archive. The local OPS-001 recovery drill is reused as unchanged evidence. No remote Cloudflare resources were changed, and nothing has been pushed, merged or deployed. Candidate records and open gates are in [TRACEABILITY.md](docs/implementation/TRACEABILITY.md), [EVIDENCE.md](docs/implementation/EVIDENCE.md), and [BLOCKERS.md](docs/implementation/BLOCKERS.md).

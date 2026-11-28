# Blocker register

Document version: 0.2.9
Updated: 2026-11-28

| ID | State | Dependency | Effect | Owner action to close |
| --- | --- | --- | --- | --- |
| BLK-001 | Open | Restaurant-owner publication acceptance and asset-level review | Prevents production use of selected photographs; venue currency and individual-image restrictions remain reviewable | Review the selected images, attribution and restrictions; record publication acceptance |
| BLK-002 | Open | Approved logo, menu/prices, address, hours, contacts and reservation policy | Prevents factual customer-facing business claims and live reservation/contact workflows | Supply or approve current business facts and Thai/English copy |
| BLK-003 | Open | Production domain, account access, approved resources and credentials | Prevents production configuration and deployment | Approve the account/domain plan and provision resources through an authorized operator |
| BLK-004 | Future gate | Physical iPad acceptance and provider-native backup/recovery qualification | Viewport simulation and the local synthetic Miniflare restore do not establish physical-device or production recovery acceptance | Complete hands-on iPad workflow and an authorized encrypted provider backup/restore rehearsal with measured retention, RPO/RTO and owner release review |
| BLK-005 | Closed 2026-11-28 | Browser media upload and replacement-review workflow | Authenticated private browser upload, progress, retry/cancel, rights review and guarded replacement passed isolated local browser verification (`MEDIA-006`) | Reopen only if a regression is observed; owner publication acceptance remains BLK-001 |
| BLK-008 | Closed 2026-11-28 | Menu category authoring and ordering workflow | `MENU-003` category revisions and publication passed focused local browser verification; public projections remain unchanged until publish | Closed by the local evidence recorded in `docs/implementation/EVIDENCE.md` |
| BLK-006 | Open | Approved identity provider and privileged MFA/security review | Production authentication remains disabled; local synthetic sessions do not qualify production access | Select and approve the provider, MFA policy, recovery flow and security configuration |
| BLK-007 | External verification | GitHub-hosted Actions execution | Local workflow files do not prove hosted runner behavior | Run the authorized workflow after branch synchronization is approved |
| BLK-009 | External verification | Valid GitHub CLI authentication, confirmed PR target and explicit synchronization authorization | `origin` exposes only `main`, `develop` is absent, and `gh auth status` reports the saved token invalid; no push is authorized | Sponsor restores GitHub CLI authentication and confirms the target, then explicitly authorizes synchronization; do not create a remote branch autonomously |
| BLK-010 | External review | Workstation/cache and private archive path strings in older branch commits | The current tree is sanitized, but prior commits still contain path-only references; the history scan found no credential patterns, media/database bytes or prohibited binary assets | Decide whether path-only history references are acceptable or approve a separate clean handoff strategy before any push; do not rewrite this branch without authorization |
| BLK-011 | Closed 2026-11-28 | Public entry bundle budget for milestone 0.6.0 | Final entry is 426.10 kB / 128.17 kB gzip, within the 431.14 / 129.93 kB target; public routes and admin/staff isolation remain intact | Closed by PERF-001 and the final local production build recorded in EVIDENCE.md |
| BLK-012 | Closed 2026-11-28 | Phase 5 public-entry target for milestone 0.8.0 | Production entry measured 340.24 kB / 97.73 kB gzip, below the 426.10 / 128.17 kB target; public route, accessibility and reduced-motion checks passed | Closed by PERF-002 at `622b4e8633afd8d9132643445c068365b091863d`; see `docs/implementation/EVIDENCE.md#phase-5-local-0.8.0-qualification` |

No external blocker prevents local development or synthetic testing. Do not mark owner, infrastructure, hosted-CI or physical-device gates complete without evidence.

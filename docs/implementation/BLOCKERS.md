# Blocker register

Document version: 0.2.2
Updated: 2026-11-28

| ID | State | Dependency | Effect | Owner action to close |
| --- | --- | --- | --- | --- |
| BLK-001 | Open | Restaurant-owner publication acceptance and asset-level review | Prevents production use of selected photographs; venue currency and individual-image restrictions remain reviewable | Review the selected images, attribution and restrictions; record publication acceptance |
| BLK-002 | Open | Approved logo, menu/prices, address, hours, contacts and reservation policy | Prevents factual customer-facing business claims and live reservation/contact workflows | Supply or approve current business facts and Thai/English copy |
| BLK-003 | Open | Production domain, account access, approved resources and credentials | Prevents production configuration and deployment | Approve the account/domain plan and provision resources through an authorized operator |
| BLK-004 | Future gate | Physical iPad acceptance and operations runbook | Viewport simulation does not establish physical-device acceptance | Complete hands-on iPad workflow, backup/restore and owner release review |
| BLK-005 | Closed 2026-11-28 | Browser media upload and replacement-review workflow | Authenticated private browser upload, progress, retry/cancel, rights review and guarded replacement passed isolated local browser verification (`MEDIA-006`) | Reopen only if a regression is observed; owner publication acceptance remains BLK-001 |
| BLK-008 | Closed 2026-11-28 | Menu category authoring and ordering workflow | `MENU-003` category revisions and publication passed focused local browser verification; public projections remain unchanged until publish | Closed by the local evidence recorded in `docs/implementation/EVIDENCE.md` |
| BLK-006 | Open | Approved identity provider and privileged MFA/security review | Production authentication remains disabled; local synthetic sessions do not qualify production access | Select and approve the provider, MFA policy, recovery flow and security configuration |
| BLK-007 | External verification | GitHub-hosted Actions execution | Local workflow files do not prove hosted runner behavior | Run the authorized workflow after branch synchronization is approved |

No external blocker prevents local development or synthetic testing. Do not mark owner, infrastructure, hosted-CI or physical-device gates complete without evidence.

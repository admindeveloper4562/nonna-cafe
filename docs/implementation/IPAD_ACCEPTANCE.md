# Physical iPad acceptance

Document version: 0.1.2
Updated: 2026-11-29
Status: not performed

Playwright tablet viewports are simulations. They do not establish physical iPad or Safari acceptance. An owner or authorized reviewer should complete this checklist on the intended iPad before operational approval.

## Record the test environment

- [ ] iPad model and screen size:
- [ ] iPadOS version:
- [ ] Safari version:
- [ ] Portrait and landscape tested:
- [ ] Network conditions and date:
- [ ] Reviewer and evidence location:

## Public website

- [ ] Thai home, story, experiences, gallery and menu render without clipped text or horizontal scrolling.
- [ ] English routes refresh directly and keep the correct document language and title.
- [ ] Menu categories, search, item details and keyboard/accessibility controls work by touch and keyboard.
- [ ] Reservation form communicates that a request is pending, not confirmed; do not submit real customer data during this check.
- [ ] Gallery dialogs open, close and remain usable in both orientations.
- [ ] Text zoom, VoiceOver and reduced-motion preference remain usable.

## Administration and staff

- [ ] Authenticate only with an approved development/staging account.
- [ ] Edit and reorder menu categories; save a draft, preview, publish and verify the public result.
- [ ] Upload a test image from Files and Photos, observe progress, cancel/retry, edit metadata and complete review without exposing the original publicly.
- [ ] Edit and preview a page, request review, publish approved synthetic content and inspect revision history.
- [ ] Review campaign/content-calendar screens and reschedule with the accessible controls.
- [ ] Review reservation queue, assign a synthetic seating zone, confirm, record arrival and recover from a rejected conflict.
- [ ] Update a setting only with its authorized role; verify unknown values remain unset.
- [ ] Review feedback moderation and export a synthetic report; verify no unnecessary customer contact information is included.
- [ ] Review authorized user/session controls and confirm unauthorized controls fail server-side.
- [ ] Open the owner-only Privacy & Data screen; review the synthetic request queue, verify a synthetic identity, approve/deny a request, and inspect a redacted audit outcome.
- [ ] Add and revoke a synthetic retention exception; confirm eligibility counts update and all controls remain touch-accessible.
- [ ] Open System Health and distinguish unavailable external monitoring from local binding status.

## Remote browser handover

- [ ] Sign in to the approved GitHub account from Safari and open the NONNA repository without exposing a token in a URL.
- [ ] Start the published Codex Cloud environment from a new task, inspect the exact branch/SHA, and run the documented local checks.
- [ ] Open the reviewed pull request and inspect the changed files, CI run details and draft/merge status.
- [ ] If isolated staging has later been authorized, confirm Cloudflare Access blocks unauthenticated access before testing application login.
- [ ] Record orientation, Safari/iPadOS, steps, defects and screenshots. Do not use real customer information or unapproved staging/production credentials.

## Record outcomes

- [ ] Record passed and failed workflow steps, screenshots and reproducible defects.
- [ ] Do not include real customer data, credentials, private originals or unapproved business claims in evidence.
- [ ] Assign defects to the task registry; rerun affected checks after fixes.
- [ ] Obtain separate restaurant-owner acceptance. Physical-device acceptance is not owner or production approval.

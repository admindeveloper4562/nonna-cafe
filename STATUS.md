# Project status

Document version: 0.1.1
Application version: 0.1.0 (local checkpoint; unreleased)
Next milestone: 0.2.0 (qualification in progress)
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-27

## Current state

The INIT-001 scaffold is checkpointed on `feature/INIT-001-engineering-foundation` at `af6418877e20d7a9313609ba1b05ba094bb02275`. Phase 2 implementation is locally committed and qualified; it has not been released or deployed. The package and `VERSION` remain at 0.1.0 while the 0.2.0 milestone awaits owner and operational gates.

The selected photography archive is present in the private local workspace. Its manifest matches the extracted archive and all 374 checksum entries verify. Fourteen selected photos and 79 responsive AVIF/WebP derivatives are imported to local R2; original files and the archive remain outside Git. The sponsor confirmed commercial use of the 60 selected photographs on 2026-11-27; venue accuracy, attribution/provenance and individual-image restrictions remain in force. Final restaurant-owner publication acceptance remains a separate gate.

The Thai-first homepage, Story, Experiences and Gallery pages are implemented. English is available under `/en/`; other locales remain unpublished. Remaining operational routes show truthful development states. No production APIs for reservations, menu management, staff or campaigns are claimed.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). These do not prevent local implementation. They prevent factual public claims and production publication until resolved.

## Verification

The exact check results and viewport evidence are maintained in [EVIDENCE.md](docs/implementation/EVIDENCE.md). `NONNA_REQUIRE_LOCAL_MEDIA=true npm run check` passed baseline integrity, lint, typecheck, 9 unit tests, 8 browser tests, desktop/mobile axe checks, and a production build. The current Git status intentionally excludes local `.serena/` metadata.

## Release decision

Keep application version 0.1.0 until the 0.2.0 acceptance criteria are complete. Restaurant-owner media/content acceptance, physical iPad acceptance and production deployment are separate gates. The authored GitHub Actions workflow has not yet run on GitHub. See [release-manifest.json](release-manifest.json).

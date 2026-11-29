# Media and optional AI enhancement

Document version: 0.2.0<br>
Source: NONNA-SPEC-07 v0.2.0<br>
Status: immutable, publication-safe effective requirements

## Media classes

Keep public publishable derivatives separate from private originals, employee media and financial evidence. Store original files privately; use immutable object keys, checksums, metadata and derivative relationships. Public endpoints can return only reviewed assets whose rights and publication state permit the requested placement.

## Import and review

An iPad/browser import must support file selection, bounded size and byte-format validation, progress, cancellation, retry, duplicate detection, dimensions, checksum, metadata, Thai/English alt text and focal points. Preserve source attribution and asset-level restrictions. Unknown rights, pending review and venue accuracy concerns keep content private. Replacement must preserve the previous live placement if validation or approval fails.

Use an approved image-processing adapter that works with the deployment environment; do not assume arbitrary transformations are supported inside Workers. Synthetic local fixtures keep ordinary builds and tests independent of the private archive.

## Publication

Media publication is a distinct authorized workflow. An asset approved for development is not automatically approved for restaurant-owner publication. A QR or payment evidence image is not a marketing asset. Archive only with placement impact review and safe recovery.

## AI boundary

No paid or external AI processing is active by this specification. Do not send private photos, operational records or personal data to an external model. Any future optional adapter requires privacy, cost and human approval controls. Generated imagery must never be represented as a real venue photograph.

## Provenance

The public repository keeps the existence of media provenance controls and a redacted inventory, not private original bytes, archive contents, exact private paths or sensitive image-level observations. Use the private authorized source and checksum manifest for actual import.

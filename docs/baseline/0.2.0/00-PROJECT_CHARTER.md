# PROJECT NONNA — Effective Project Charter

Document version: 0.2.0<br>
Specification version: 0.2.0<br>
Effective date: 2026-11-29<br>
Status: immutable, publication-safe rendition

## Purpose

PROJECT NONNA is a Thai-first hospitality website and restaurant management platform. The existing public website, content management, reservations, marketing, analytics and privacy foundations continue. The release target is a complete, locally qualified restaurant operating workflow in application version 1.0.0.

The required operating loop covers employee access, iPad configuration, seating, dining sessions, anonymous table QR ordering, food and beverage preparation, fulfillment, payment verification, service-day reconciliation and reporting. The customer-facing website remains a distinct surface and must not load staff or administration code unnecessarily.

## Authority

This edition supersedes the original specification only for its effective 0.2.0 requirements. `docs/baseline/0.1.0/` remains unchanged and verifiable. Requirements are resolved in this order: latest explicit sponsor decision; effective protected business configuration v0.2.0; effective v0.2.0 specification; earlier configuration snapshots for traceability; then non-conflicting v0.1.0 requirements.

The repository copy is deliberately sanitized for its public visibility. It is an effective engineering specification, not a complete export of the private business questionnaire or private configuration register. See `manifest.json` for provenance and omissions.

## Release boundary

The new RMS requirements are mandatory for application 1.0.0. Feature implementation, local verification, hosted CI, protected staging qualification, owner acceptance and production authorization are separate states. A passing local check does not authorize public operations or production release.

## Exclusions

Payroll, attendance, shift scheduling, ingredient inventory, full POS replacement, customer accounts, payment gateways, automatic social publishing and unapproved external messaging are not implied by this charter. They require separate scope approval. Payment capture in this release is manual evidence and manager verification.

## Principles

- Persist authoritative business state before reporting an action as complete.
- Keep Thai as the source locale and do not publish unreviewed translations.
- Preserve unknown business facts as unset.
- Keep synthetic and actual data distinguishable.
- Use existing modular-monolith boundaries and add migrations without replacing history.
- Keep the application operable through a browser and prioritize iPad touch use.
- Retain privacy, rights, security and recovery gates even where they delay production.

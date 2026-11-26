# NONNA immutable specification baseline v0.1.0

Frozen by project instruction on 26 November 2026. The eleven specifications and charter below are full exports of their Notion content, not abridged summaries. All eleven specification documents exceed 10,000 words. No production deployment, commercial rights or restaurant-owner acceptance is implied.

| File | Words | Visual overview |
|---|---:|---|
| [00-PROJECT_CHARTER.md](00-PROJECT_CHARTER.md) | 626 | — |
| [01-GOVERNANCE.md](01-GOVERNANCE.md) | 20808 | [SVG](visuals/01-overview.svg) |
| [02-PRD.md](02-PRD.md) | 20678 | [SVG](visuals/02-overview.svg) |
| [03-ARCHITECTURE.md](03-ARCHITECTURE.md) | 19253 | [SVG](visuals/03-overview.svg) |
| [04-TECHNICAL.md](04-TECHNICAL.md) | 24225 | [SVG](visuals/04-overview.svg) |
| [05-API_DATA.md](05-API_DATA.md) | 20952 | [SVG](visuals/05-overview.svg) |
| [06-DESIGN_MOTION_LOCALIZATION.md](06-DESIGN_MOTION_LOCALIZATION.md) | 16207 | [SVG](visuals/06-overview.svg) |
| [07-MEDIA.md](07-MEDIA.md) | 16086 | [SVG](visuals/07-overview.svg) |
| [08-SECURITY_PRIVACY.md](08-SECURITY_PRIVACY.md) | 16737 | [SVG](visuals/08-overview.svg) |
| [09-QA_RELEASE_RECOVERY_IPAD.md](09-QA_RELEASE_RECOVERY_IPAD.md) | 18744 | [SVG](visuals/09-overview.svg) |
| [10-MARKETING_BI.md](10-MARKETING_BI.md) | 17717 | [SVG](visuals/10-overview.svg) |
| [11-DELIVERY_AGENT_ACCEPTANCE.md](11-DELIVERY_AGENT_ACCEPTANCE.md) | 18043 | [SVG](visuals/11-overview.svg) |

## Archive provenance

Source: [PROJECT NONNA Notion hub](https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993). Original Notion-flavored Markdown and Mermaid diagrams preserved; private Notion embed references remain as provenance. The standalone SVG graphics are reconstructed equivalents, not original attachment bytes. The charter is included as a bonus, and is not one of the eleven 10,000-word specifications.

## Freeze and version policy

Do not edit, replace, rename or delete this baseline directory. Future approved corrections and changes belong in separate, independently versioned records under `docs/changes/` or a new immutable version directory. All document and code releases use MAJOR.MINOR.PATCH. A code release manifest must reference the specification version, exact commit and hashes. Do not reuse versions.

Run `python3 scripts/verify-baseline.py` from the repository root. The script checks the committed canonical Markdown files against SHA-256 and the manifest; it does not replace GitHub branch protection. Physical Notion locks and required status checks must be enabled by an authorized workspace/repository administrator in the respective UI. Do not treat a mutable branch or a page lock as cryptographic immutability; retain the exact Git commit SHA.

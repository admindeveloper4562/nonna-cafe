<b>Document ID:</b> NONNA-SPEC-06 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Creative direction

Original contemporary Isan countryside hospitality, not a foreign farm-to-table claim. Primary editorial inspiration Soil & Seed; Platter-inspired motion, Verde Vita nature composition, Fennel menu and typography, E&O evening atmosphere. Implement original components; check licenses before any source/asset reuse.

## Tokens

Forest #263B2A, rice field #82934E, linen #F4EDDF, timber #9B5B38, sunset #D8AC66; charcoal text where contrast requires. Thai display Noto Serif Thai, body IBM Plex Sans Thai; Latin display Cormorant Garamond, body Inter; Chinese Noto Serif SC / Noto Sans SC. Verify actual font licenses, Thai line-height/diacritics, legibility. Use 4/8px spacing scale, generous whitespace, restrained rounded corners, consistent focus states; accessible contrast; touch targets ≥44px recommended.

## Public pages

Home: Thai wordmark/official logo, immersive 16:9 desktop and portrait mobile hero, headline “ความสุขกลางทุ่งนา”, reserve/menu CTAs, story, menu highlights, day-to-night gallery, approved events, directions/footer. Story: authentic history only, architecture and people with consent. Menu: sticky categories, search, sold-out state, THB prices, food imagery and optional verified dietary notes. Experiences: daytime, sunset, night, actual seating zones. Gallery: curated responsive grid with lightbox and alt text. Reservations: availability request, party size/time, contact, privacy, receipt/status, no false confirmation. Events/promotions: date validity, terms, booking. Journal: seasonal editorial and sharing. Visit: verified contact, map, directions, hours and parking only if confirmed.

## Motion specification

Hero reveal 600–1000ms, text lines 350–600ms with 60–100ms stagger; image masks and gentle transform-based parallax; section transitions 250–450ms; day-to-night palette shift; full-screen mobile navigation with focus trap and Escape; page transitions do not block interaction; no mandatory intro animation or scroll hijacking. Reduced-motion disables nonessential movement; visible content before animation, stable layout, keyboard/touch parity, no hover-only information. Target smooth 60fps where hardware permits; verify physical iPad and midrange phone. Animation must not sacrifice LCP.

## Admin

Responsive navigation, overview KPI cards, pages, menu, reservations, media, campaigns, calendar, translations, feedback, reports, users/settings, health. Touch-friendly controls, undo or explicit confirmation for destructive edits, autosave drafts with revision checks, preview, bulk edits only with clear selection, error states/retry and accessible tables.

## Localization

th-TH default root; en /en; de-DE /de; zh-Hans /zh. Thai authored first; independent translations/review/publish; unpublished locale hidden from selector and sitemap. UI message catalogs and localized CMS rows; locale-specific titles/meta/OG/alt text, canonical/hreflang and language tags; preserve Thai baht, local timezone. Fallback to Thai explicitly where allowed, not silent mixed-language production; no machine-translated allergens or legal policies without review. Thai admin default, English optional.

## References

[Platter](https://www.framer.com/marketplace/templates/platter/), [Soil & Seed](https://soilandseed.framer.website/), [Verde Vita](https://webflow.com/templates/html/verde-vita-website-template), [Fennel](https://www.framer.com/marketplace/templates/fennel/).

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded Master design, motion and localization dossier — baseline completion

<b>Version 0.1.0 — explicitly authorized completion before final freeze.</b> The original specification above is preserved. Original design direction: premium contemporary Isan countryside hospitality. Platter inspires animation, Soil & Seed editorial storytelling, Verde Vita nature composition, Fennel menu treatment, E&O evening atmosphere. Do not clone proprietary code, logo or imagery. Forest #263B2A, rice #82934E, linen #F4EDDF, timber #9B5B38, sunset #D8AC66 are proposed tokens. Thai headings Noto Serif Thai, body IBM Plex Sans Thai; Latin Cormorant Garamond and Inter; Chinese Noto Serif SC and Noto Sans SC. Confirm font licenses and coverage. Thai is default and source, English reviewed at launch, German and Simplified Chinese disabled until reviewed. Quality, accessibility and iPad operation override ornament.

<table-of-contents />

## Visual workflow

```mermaid
flowchart TD
    N0[Thai-first content]
    N1[Design tokens and components]
    N2[Responsive composition]
    N3[Accessible motion]
    N4[Localized preview]
    N5[Reviewed publication]
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N3 --> N4
    N4 --> N5
```

This is a conceptual workflow. Each subsequent contract provides concrete requirements, adverse cases, recovery and evidence; it is not proof that software or business processes are implemented. All examples are design targets rather than measured facts.

## Embedded overview graphic

<embed source="notion-file-block://4246d0ef-3a02-81a8-a8ce-c768ec47f69d/ed0c1d8a-4ea8-4448-8f00-a1e8e3b0ad5b?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-spec-06-visual-v0.1.0.html" />

## 06.01 — Design token system

<b>Contract ID:</b> NONNA-06-001 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Designers and developers across public/admin/staff. The specific prerequisite is Use semantic tokens surface, text, accent, border, focus, danger and success; 4/8px spacing, consistent type scale and responsive container widths. The implementation or operating instruction is to map palette to semantic roles; test contrast before using rice green as text; use forest/cream pairing, reserve amber for decorative accent. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Use semantic tokens surface, text, accent, border, focus, danger and success; 4/8px spacing, consistent type scale and responsive container widths |
| Required treatment | Map palette to semantic roles; test contrast before using rice green as text; use forest/cream pairing, reserve amber for decorative accent |
| Adverse case | A beautiful accent fails contrast or user changes theme |
| Recovery or alternative | Use accessible semantic substitute; preserve visual hierarchy; do not convey status by color alone |
| Acceptance evidence | Token inventory, contrast measurements and component visual grid |
| Invariant | All components draw from shared tokens rather than hard-coded colors |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is a beautiful accent fails contrast or user changes theme. Resolve it by applying the following response: Use accessible semantic substitute; preserve visual hierarchy; do not convey status by color alone. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Token inventory, contrast measurements and component visual grid; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate a beautiful accent fails contrast or user changes theme; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | All components draw from shared tokens rather than hard-coded colors |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.02 — Thai typography

<b>Contract ID:</b> NONNA-06-002 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Thai visitor reads headline and long menu description. The specific prerequisite is Noto Serif Thai display and IBM Plex Sans Thai body, Thai glyph coverage and adequate line height. The implementation or operating instruction is to test vowels above/below, tone marks, Thai line segmentation, weights and text zoom; no clipped stacked diacritics. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Noto Serif Thai display and IBM Plex Sans Thai body, Thai glyph coverage and adequate line height |
| Required treatment | Test vowels above/below, tone marks, Thai line segmentation, weights and text zoom; no clipped stacked diacritics |
| Adverse case | Thai wrap breaks or glyph falls back |
| Recovery or alternative | Adjust line-height and font subsets; use native word breaking and approved fallback |
| Acceptance evidence | Thai sentence specimen on iPhone/iPad/Android and zoom |
| Invariant | Every Thai mark is legible, no clipped text or transliteration substitute |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is thai wrap breaks or glyph falls back. Resolve it by applying the following response: Adjust line-height and font subsets; use native word breaking and approved fallback. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Thai sentence specimen on iPhone/iPad/Android and zoom; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate thai wrap breaks or glyph falls back; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Every Thai mark is legible, no clipped text or transliteration substitute |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.03 — Latin and CJK typography

<b>Contract ID:</b> NONNA-06-003 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: English/German/Chinese readers. The specific prerequisite is Cormorant Garamond editorial Latin, Inter body, Noto Serif/Sans SC planned; reviewed text. The implementation or operating instruction is to use language-aware font stacks, German expansion allowance, CJK line breaks and fallback glyph coverage; load only required subsets. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Cormorant Garamond editorial Latin, Inter body, Noto Serif/Sans SC planned; reviewed text |
| Required treatment | Use language-aware font stacks, German expansion allowance, CJK line breaks and fallback glyph coverage; load only required subsets |
| Adverse case | Long German CTA or missing Chinese glyphs |
| Recovery or alternative | Allow wrapping and responsive width; keep future language unpublished until qualified |
| Acceptance evidence | Locale screenshots and font license register |
| Invariant | No truncated essential action or unreviewed locale |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is long German CTA or missing Chinese glyphs. Resolve it by applying the following response: Allow wrapping and responsive width; keep future language unpublished until qualified. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Locale screenshots and font license register; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate long German CTA or missing Chinese glyphs; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No truncated essential action or unreviewed locale |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.04 — Responsive layout grid

<b>Contract ID:</b> NONNA-06-004 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Mobile phone, iPad portrait/landscape and desktop. The specific prerequisite is Mobile-first layout, fluid gutters, content-width limits, logical CSS properties. The implementation or operating instruction is to use compact single column at small widths, 2-column editorial split on tablets, wider gallery and menu grid at desktop; avoid fixed-height text regions. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Mobile-first layout, fluid gutters, content-width limits, logical CSS properties |
| Required treatment | Use compact single column at small widths, 2-column editorial split on tablets, wider gallery and menu grid at desktop; avoid fixed-height text regions |
| Adverse case | Keyboard overlays fields or landscape menu overflows |
| Recovery or alternative | Adapt viewport and safe-area insets; allow scrolling, preserve touch targets |
| Acceptance evidence | 360/390/768/1024/1440 CSS px viewport matrix and actual iPad |
| Invariant | No horizontal overflow except intentional accessible gallery |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is keyboard overlays fields or landscape menu overflows. Resolve it by applying the following response: Adapt viewport and safe-area insets; allow scrolling, preserve touch targets. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | 360/390/768/1024/1440 CSS px viewport matrix and actual iPad; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate keyboard overlays fields or landscape menu overflows; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No horizontal overflow except intentional accessible gallery |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.05 — Hero composition

<b>Contract ID:</b> NONNA-06-005 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: First-time Thai visitor from campaign. The specific prerequisite is Current authorized aerial or venue image, Thai headline, concise value statement. The implementation or operating instruction is to desktop landscape composition and mobile portrait crop, reserve menu and booking/directions CTAs above or within first screen; meaningful image alt. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Current authorized aerial or venue image, Thai headline, concise value statement |
| Required treatment | Desktop landscape composition and mobile portrait crop, reserve menu and booking/directions CTAs above or within first screen; meaningful image alt |
| Adverse case | Hero image slow, no mobile crop, reduced motion |
| Recovery or alternative | Use optimized still fallback and visible semantic text; never block CTA on media |
| Acceptance evidence | Mobile screenshot, image dimensions, LCP trace, right-approved placement |
| Invariant | Visitor identifies restaurant and reaches action without waiting |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is hero image slow, no mobile crop, reduced motion. Resolve it by applying the following response: Use optimized still fallback and visible semantic text; never block CTA on media. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Mobile screenshot, image dimensions, LCP trace, right-approved placement; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate hero image slow, no mobile crop, reduced motion; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Visitor identifies restaurant and reaches action without waiting |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.06 — Platter-inspired entrance motion

<b>Contract ID:</b> NONNA-06-006 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor loads homepage. The specific prerequisite is Motion optional and reduced-motion preference honored. The implementation or operating instruction is to reveal headline by line with clip/opacity over 600–1000ms maximum hero sequence; stagger 60–100ms; animate transforms, not layout; no forced intro. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Motion optional and reduced-motion preference honored |
| Required treatment | Reveal headline by line with clip/opacity over 600–1000ms maximum hero sequence; stagger 60–100ms; animate transforms, not layout; no forced intro |
| Adverse case | Slow device, animation failed or reduced motion enabled |
| Recovery or alternative | Show content immediately and disable decorative transitions; no blank viewport |
| Acceptance evidence | Reduced-motion comparison, frame trace and fallback screenshot |
| Invariant | Essential copy and CTA visible regardless of animation |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is slow device, animation failed or reduced motion enabled. Resolve it by applying the following response: Show content immediately and disable decorative transitions; no blank viewport. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Reduced-motion comparison, frame trace and fallback screenshot; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate slow device, animation failed or reduced motion enabled; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Essential copy and CTA visible regardless of animation |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.07 — Scroll storytelling

<b>Contract ID:</b> NONNA-06-007 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor moves between day and evening sections. The specific prerequisite is Approved media and bounded section lengths. The implementation or operating instruction is to use gentle staggered editorial reveals and limited parallax with transform; retain natural scroll, no scroll hijacking; preload critical image only. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved media and bounded section lengths |
| Required treatment | Use gentle staggered editorial reveals and limited parallax with transform; retain natural scroll, no scroll hijacking; preload critical image only |
| Adverse case | Low frame rate or motion sensitivity |
| Recovery or alternative | Disable effects on preference or resource-constrained device; preserve section order |
| Acceptance evidence | Scroll test on real iPad, low-end mobile and keyboard navigation |
| Invariant | Smooth natural scrolling, no inaccessible offscreen content |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is low frame rate or motion sensitivity. Resolve it by applying the following response: Disable effects on preference or resource-constrained device; preserve section order. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Scroll test on real iPad, low-end mobile and keyboard navigation; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate low frame rate or motion sensitivity; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Smooth natural scrolling, no inaccessible offscreen content |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.08 — Day-to-night transition

<b>Contract ID:</b> NONNA-06-008 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor explores experiences. The specific prerequisite is Actual approved daytime, sunset and evening photos. The implementation or operating instruction is to shift background from linen to forest and amber accent, use paired photos, transition 250–450ms without false weather claims. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Actual approved daytime, sunset and evening photos |
| Required treatment | Shift background from linen to forest and amber accent, use paired photos, transition 250–450ms without false weather claims |
| Adverse case | Image absent or nighttime facility unverified |
| Recovery or alternative | Show approved available section only; use static palette without animation |
| Acceptance evidence | Visual comparison and venue accuracy review |
| Invariant | Sections convey real experience without invented facility |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is image absent or nighttime facility unverified. Resolve it by applying the following response: Show approved available section only; use static palette without animation. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Visual comparison and venue accuracy review; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate image absent or nighttime facility unverified; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Sections convey real experience without invented facility |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.09 — Mobile navigation

<b>Contract ID:</b> NONNA-06-009 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Touch user opens menu. The specific prerequisite is Semantic buttons, accessible state and focus management. The implementation or operating instruction is to full-screen overlay with clear close, language selector, menu, visit and reservation; trap focus while open, Escape and restore focus, prevent background scroll only while open. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Semantic buttons, accessible state and focus management |
| Required treatment | Full-screen overlay with clear close, language selector, menu, visit and reservation; trap focus while open, Escape and restore focus, prevent background scroll only while open |
| Adverse case | Browser back, rotation or keyboard focus lost |
| Recovery or alternative | Close overlay predictably, release scroll lock, restore initiating control |
| Acceptance evidence | Keyboard, screen reader and orientation test |
| Invariant | All primary destinations reachable without hover |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is browser back, rotation or keyboard focus lost. Resolve it by applying the following response: Close overlay predictably, release scroll lock, restore initiating control. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Keyboard, screen reader and orientation test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate browser back, rotation or keyboard focus lost; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | All primary destinations reachable without hover |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.10 — Header and persistent actions

<b>Contract ID:</b> NONNA-06-010 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor wants menu or reservation. The specific prerequisite is Verified route and feature flags. The implementation or operating instruction is to compact sticky mobile action, desktop header with locale; use safe-area bottom, no overlap with content, hide booking when disabled and show approved contact. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Verified route and feature flags |
| Required treatment | Compact sticky mobile action, desktop header with locale; use safe-area bottom, no overlap with content, hide booking when disabled and show approved contact |
| Adverse case | Page content obstructed or booking disabled |
| Recovery or alternative | Reserve space and replace action with truthful contact link |
| Acceptance evidence | 360px screen, zoom and disabled flag screenshots |
| Invariant | No blocked content or misleading booking action |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is page content obstructed or booking disabled. Resolve it by applying the following response: Reserve space and replace action with truthful contact link. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | 360px screen, zoom and disabled flag screenshots; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate page content obstructed or booking disabled; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No blocked content or misleading booking action |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.11 — Homepage editorial blocks

<b>Contract ID:</b> NONNA-06-011 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Marketing changes homepage via CMS. The specific prerequisite is Approved structured blocks and ordered slots. The implementation or operating instruction is to hero, story, menu highlights, experience day/night, gallery, event and directions/footer; each block optional with preview; meaningful headings. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved structured blocks and ordered slots |
| Required treatment | Hero, story, menu highlights, experience day/night, gallery, event and directions/footer; each block optional with preview; meaningful headings |
| Adverse case | Empty promotion or missing approved photo |
| Recovery or alternative | Omit optional block without broken blank area; neutral placeholder only for necessary content |
| Acceptance evidence | CMS preview and published comparison |
| Invariant | Content can change without code deployment |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is empty promotion or missing approved photo. Resolve it by applying the following response: Omit optional block without broken blank area; neutral placeholder only for necessary content. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | CMS preview and published comparison; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate empty promotion or missing approved photo; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Content can change without code deployment |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.12 — Menu information design

<b>Contract ID:</b> NONNA-06-012 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Customer browses Thai/English dishes. The specific prerequisite is Approved category/item and prices, availability. The implementation or operating instruction is to sticky category chips where suitable, accessible search, image card/list toggle if needed, THB price alignment, unavailable state and reviewed note. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved category/item and prices, availability |
| Required treatment | Sticky category chips where suitable, accessible search, image card/list toggle if needed, THB price alignment, unavailable state and reviewed note |
| Adverse case | Photo missing or long Thai item name |
| Recovery or alternative | Neutral card and wrapping; no invented image or price; keep unavailable item clearly labeled |
| Acceptance evidence | Search, keyboard, long text and mobile menu sample |
| Invariant | Menu remains fast and usable even without pictures |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is photo missing or long Thai item name. Resolve it by applying the following response: Neutral card and wrapping; no invented image or price; keep unavailable item clearly labeled. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Search, keyboard, long text and mobile menu sample; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate photo missing or long Thai item name; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Menu remains fast and usable even without pictures |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.13 — Food cards and image crops

<b>Contract ID:</b> NONNA-06-013 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Customer evaluates specific dish. The specific prerequisite is Original approved dish photo matching menu item. The implementation or operating instruction is to 4:3 focal crop, price and name readable, no decorative crop obscures portion; allergen note only verified; no fake ratings. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Original approved dish photo matching menu item |
| Required treatment | 4:3 focal crop, price and name readable, no decorative crop obscures portion; allergen note only verified; no fake ratings |
| Adverse case | Source photo mismatches dish or AI changes portion |
| Recovery or alternative | Reject asset, use neutral fallback and request correct original |
| Acceptance evidence | Before/after fidelity check and owner menu review |
| Invariant | Image accurately represents actual dish |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is source photo mismatches dish or AI changes portion. Resolve it by applying the following response: Reject asset, use neutral fallback and request correct original. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Before/after fidelity check and owner menu review; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate source photo mismatches dish or AI changes portion; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Image accurately represents actual dish |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.14 — Reservations form

<b>Contract ID:</b> NONNA-06-014 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Customer requests a table. The specific prerequisite is Booking feature enabled and owner rules. The implementation or operating instruction is to step or compact form for date/time/party size/minimal contact, clear pending explanation before submit, accessible field errors, Thai date display and status receipt. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Booking feature enabled and owner rules |
| Required treatment | Step or compact form for date/time/party size/minimal contact, clear pending explanation before submit, accessible field errors, Thai date display and status receipt |
| Adverse case | Duplicate tap, invalid time, failed network |
| Recovery or alternative | Disable repeat submit, retain safe fields, show retry and approved contact; no false confirmation |
| Acceptance evidence | Mobile and physical iPad test with conflict and disabled flag |
| Invariant | Pending state communicated clearly in both languages |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is duplicate tap, invalid time, failed network. Resolve it by applying the following response: Disable repeat submit, retain safe fields, show retry and approved contact; no false confirmation. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Mobile and physical iPad test with conflict and disabled flag; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate duplicate tap, invalid time, failed network; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Pending state communicated clearly in both languages |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.15 — Gallery and lightbox

<b>Contract ID:</b> NONNA-06-015 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor examines architecture and photos. The specific prerequisite is Rights-approved derivatives and captions. The implementation or operating instruction is to editorial masonry or grid with reserved aspect ratio; open accessible dialog with prev/next, Escape, swipe optional and keyboard; restore focus. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Rights-approved derivatives and captions |
| Required treatment | Editorial masonry or grid with reserved aspect ratio; open accessible dialog with prev/next, Escape, swipe optional and keyboard; restore focus |
| Adverse case | Unapproved derivative or missing alt text |
| Recovery or alternative | Hide affected item, neutral fallback, do not use private original |
| Acceptance evidence | Keyboard/lightbox test, alt and media review |
| Invariant | Gallery remains accessible without gesture or hover |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is unapproved derivative or missing alt text. Resolve it by applying the following response: Hide affected item, neutral fallback, do not use private original. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Keyboard/lightbox test, alt and media review; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate unapproved derivative or missing alt text; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Gallery remains accessible without gesture or hover |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.16 — Events and promotions

<b>Contract ID:</b> NONNA-06-016 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor lands from campaign. The specific prerequisite is Owner-approved current terms, dates and CTA. The implementation or operating instruction is to event card with real date, time, offer eligibility, expiry and destination; time-sensitive banner; avoid countdown pressure. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Owner-approved current terms, dates and CTA |
| Required treatment | Event card with real date, time, offer eligibility, expiry and destination; time-sensitive banner; avoid countdown pressure |
| Adverse case | Expired or canceled event |
| Recovery or alternative | Clearly mark expired/canceled and direct to current content |
| Acceptance evidence | Date boundary, timezone and expired screenshot |
| Invariant | No promise of event that owner has not approved |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is expired or canceled event. Resolve it by applying the following response: Clearly mark expired/canceled and direct to current content. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Date boundary, timezone and expired screenshot; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate expired or canceled event; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No promise of event that owner has not approved |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.17 — Visit page and footer

<b>Contract ID:</b> NONNA-06-017 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor searches for contact and route. The specific prerequisite is Verified location, hours, phone/LINE and parking if known. The implementation or operating instruction is to readable hours table, local timezone, map link and textual address; footer legal links, language and contact; avoid unnecessary embedded heavy map. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Verified location, hours, phone/LINE and parking if known |
| Required treatment | Readable hours table, local timezone, map link and textual address; footer legal links, language and contact; avoid unnecessary embedded heavy map |
| Adverse case | Hours changed or maps unavailable |
| Recovery or alternative | CMS notice and direct link/phone fallback; no guessed details |
| Acceptance evidence | Owner location/phone review and no-JS link test |
| Invariant | Visitor can reach confirmed contact and directions |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is hours changed or maps unavailable. Resolve it by applying the following response: CMS notice and direct link/phone fallback; no guessed details. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Owner location/phone review and no-JS link test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate hours changed or maps unavailable; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Visitor can reach confirmed contact and directions |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.18 — Admin navigation and layout

<b>Contract ID:</b> NONNA-06-018 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Owner uses iPad to manage operations. The specific prerequisite is Role-specific capabilities and responsive app shell. The implementation or operating instruction is to sidebar desktop, compact tablet navigation, overview cards and feature modules; clear breadcrumb, current state, help and search where useful. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Role-specific capabilities and responsive app shell |
| Required treatment | Sidebar desktop, compact tablet navigation, overview cards and feature modules; clear breadcrumb, current state, help and search where useful |
| Adverse case | Role lacks module or narrow portrait view |
| Recovery or alternative | Hide nonpermitted UI while backend enforces; responsive sheet or accessible list |
| Acceptance evidence | Physical iPad screenshots for each role |
| Invariant | No essential control requires desktop hover or PC |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is role lacks module or narrow portrait view. Resolve it by applying the following response: Hide nonpermitted UI while backend enforces; responsive sheet or accessible list. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Physical iPad screenshots for each role; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate role lacks module or narrow portrait view; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No essential control requires desktop hover or PC |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.19 — CMS edit/preview workflow

<b>Contract ID:</b> NONNA-06-019 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Marketing edits Thai content on iPad. The specific prerequisite is Draft permissions and existing published revision. The implementation or operating instruction is to structured block editor, visible save state, preview device/locale, publication review, revision comparison, keyboard-aware fields. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Draft permissions and existing published revision |
| Required treatment | Structured block editor, visible save state, preview device/locale, publication review, revision comparison, keyboard-aware fields |
| Adverse case | Offline, stale revision or pending approval |
| Recovery or alternative | Retain safe draft, show conflict and reload; not published until authorized |
| Acceptance evidence | PC-off edit/preview/rollback UAT |
| Invariant | No misleading saved or published toast |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is offline, stale revision or pending approval. Resolve it by applying the following response: Retain safe draft, show conflict and reload; not published until authorized. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | PC-off edit/preview/rollback UAT; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate offline, stale revision or pending approval; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No misleading saved or published toast |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.20 — Media studio UX

<b>Contract ID:</b> NONNA-06-020 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Creator uploads and crops photos. The specific prerequisite is Private asset with source and permission metadata. The implementation or operating instruction is to files/Photos picker, progress, cancel/retry, grid/list, rights filter, alt/caption locale, crop preview and replace action. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Private asset with source and permission metadata |
| Required treatment | Files/Photos picker, progress, cancel/retry, grid/list, rights filter, alt/caption locale, crop preview and replace action |
| Adverse case | Upload interrupted, wrong crop or missing rights |
| Recovery or alternative | Retry from supported state, keep private; show clear review blocker |
| Acceptance evidence | Actual iPad upload and focal point test |
| Invariant | No raw original publicly exposed by preview |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is upload interrupted, wrong crop or missing rights. Resolve it by applying the following response: Retry from supported state, keep private; show clear review blocker. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Actual iPad upload and focal point test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate upload interrupted, wrong crop or missing rights; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No raw original publicly exposed by preview |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.21 — Analytics dashboard design

<b>Contract ID:</b> NONNA-06-021 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Owner reviews business results. The specific prerequisite is Authorized aggregate data and provenance. The implementation or operating instruction is to kPI cards with definitions, date range, accessible charts and table alternative, missing/estimate badges, CSV and printable report. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Authorized aggregate data and provenance |
| Required treatment | KPI cards with definitions, date range, accessible charts and table alternative, missing/estimate badges, CSV and printable report |
| Adverse case | No denominator, missing POS data or different periods |
| Recovery or alternative | Show unknown explicitly; no invented value or misleading green growth indicator |
| Acceptance evidence | Owner usability, table fallback and reconciliation |
| Invariant | Charts and labels distinguish visits, revenue, contribution and cost |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is no denominator, missing POS data or different periods. Resolve it by applying the following response: Show unknown explicitly; no invented value or misleading green growth indicator. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Owner usability, table fallback and reconciliation; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate no denominator, missing POS data or different periods; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Charts and labels distinguish visits, revenue, contribution and cost |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.22 — Loading empty and error states

<b>Contract ID:</b> NONNA-06-022 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Customer/staff encounters asynchronous operation. The specific prerequisite is Known route and status state. The implementation or operating instruction is to skeleton only for layout-preserving read, inline error for form, actionable empty state, retry and correlation reference for internal support. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Known route and status state |
| Required treatment | Skeleton only for layout-preserving read, inline error for form, actionable empty state, retry and correlation reference for internal support |
| Adverse case | API unavailable, session expired, no records |
| Recovery or alternative | Show honest degraded state and approved fallback, preserve user context safely |
| Acceptance evidence | State matrix and screen reader announcement |
| Invariant | Every critical route handles loading, empty, failure and retry |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is aPI unavailable, session expired, no records. Resolve it by applying the following response: Show honest degraded state and approved fallback, preserve user context safely. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | State matrix and screen reader announcement; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate aPI unavailable, session expired, no records; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Every critical route handles loading, empty, failure and retry |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.23 — Accessibility and motion preference

<b>Contract ID:</b> NONNA-06-023 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: User navigates with assistive technology. The specific prerequisite is Semantic HTML, reduced-motion CSS and focus tokens. The implementation or operating instruction is to keyboard order, visible focus, labels, headings, contrast, text zoom, aria-live for status, accessible dialogs and 44px recommended touch targets. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Semantic HTML, reduced-motion CSS and focus tokens |
| Required treatment | Keyboard order, visible focus, labels, headings, contrast, text zoom, aria-live for status, accessible dialogs and 44px recommended touch targets |
| Adverse case | Animation hides content, gesture-only control or low contrast |
| Recovery or alternative | Disable nonessential effect, add keyboard and static alternative, fix before qualification |
| Acceptance evidence | Manual WCAG 2.2 AA-target review and automated scan |
| Invariant | No blocked essential workflow due to accessibility |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is animation hides content, gesture-only control or low contrast. Resolve it by applying the following response: Disable nonessential effect, add keyboard and static alternative, fix before qualification. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Manual WCAG 2.2 AA-target review and automated scan; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate animation hides content, gesture-only control or low contrast; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No blocked essential workflow due to accessibility |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.24 — Locale routing and language switch

<b>Contract ID:</b> NONNA-06-024 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Thai user switches to English. The specific prerequisite is Published translations and equivalent route mapping. The implementation or operating instruction is to thai root, /en/, /de/ and /zh/ planned; explicit language selection persists; localized navigation and SEO; never force geolocation redirect. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Published translations and equivalent route mapping |
| Required treatment | Thai root, /en/, /de/ and /zh/ planned; explicit language selection persists; localized navigation and SEO; never force geolocation redirect |
| Adverse case | Equivalent page missing or unpublished locale |
| Recovery or alternative | Show approved fallback/return locale home, hide disabled languages and sitemap entries |
| Acceptance evidence | Canonical/hreflang, language preference and no mixed content test |
| Invariant | Thai remains authoritative and published locale routes consistent |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is equivalent page missing or unpublished locale. Resolve it by applying the following response: Show approved fallback/return locale home, hide disabled languages and sitemap entries. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Canonical/hreflang, language preference and no mixed content test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate equivalent page missing or unpublished locale; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Thai remains authoritative and published locale routes consistent |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.25 — Translation approval interface

<b>Contract ID:</b> NONNA-06-025 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Reviewer checks Thai source and translated copy. The specific prerequisite is Source revision, target locale and reviewer. The implementation or operating instruction is to side-by-side source/target, stale-source badge, missing fields, reviewed legal and allergen text, publish per locale. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Source revision, target locale and reviewer |
| Required treatment | Side-by-side source/target, stale-source badge, missing fields, reviewed legal and allergen text, publish per locale |
| Adverse case | Thai changes after translation approval |
| Recovery or alternative | Keep prior safe reviewed translation or mark stale; no silent machine update |
| Acceptance evidence | Translation revision and review test |
| Invariant | German/Chinese remain unpublished until complete and approved |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is thai changes after translation approval. Resolve it by applying the following response: Keep prior safe reviewed translation or mark stale; no silent machine update. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Translation revision and review test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate thai changes after translation approval; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | German/Chinese remain unpublished until complete and approved |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 06.26 — Design QA and asset handoff

<b>Contract ID:</b> NONNA-06-026 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Developer implements from design specification. The specific prerequisite is Approved tokens, component inventory, original assets and route map. The implementation or operating instruction is to record design version, responsive screenshots, motion spec, contrast evidence, component states and discrepancy review; no copying template code. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved tokens, component inventory, original assets and route map |
| Required treatment | Record design version, responsive screenshots, motion spec, contrast evidence, component states and discrepancy review; no copying template code |
| Adverse case | Implementation differs from reference or new brand asset arrives |
| Recovery or alternative | Review discrepancy against baseline; use separate change request for contract changes |
| Acceptance evidence | Design QA matrix, screenshots, approved references |
| Invariant | Final UI is original, consistent, accessible and faithfully represents NONNA |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is implementation differs from reference or new brand asset arrives. Resolve it by applying the following response: Review discrepancy against baseline; use separate change request for contract changes. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Design QA matrix, screenshots, approved references; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate implementation differs from reference or new brand asset arrives; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Final UI is original, consistent, accessible and faithfully represents NONNA |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## Cross-document review and baseline closure

| Related document | Review dependency |
| --- | --- |
| Governance | Immutable v0.1.0 and explicit approval |
| PRD | Scope, actor, priority and acceptance |
| Architecture and technical | Application boundaries, runtime and data ownership |
| API/Data | Validated contracts, constraints and state integrity |
| Design | Thai-first accessibility and real device experience |
| Media | Original provenance, rights and factual accuracy |
| Security | Least privilege, privacy and safe recovery |
| QA | Exact candidate evidence, no blocker bypass |
| Marketing | Verified content and actual business evidence |
| Delivery | Owner acceptance, iPad readiness and handover |

Original specification remains immutable after this authorized completion. Future changes require separate versioned proposals, approval and new immutable records. No production release, commercial rights, legal certification or business outcome is established by this document.

# PROJECT NONNA

Digital transformation and growth initiative for นอนนา คาเฟ่ ขอนแก่น.

**Frozen specification baseline: v0.1.0.** The original charter and eleven full specifications are preserved under **docs/baseline/0.1.0/**.

This branch contains the initial local engineering foundation and a Thai-first homepage concept. The artwork is original vector illustration, not a photograph of the venue. Copy, logo, menu, prices, address, opening hours, contact channels, and booking details remain subject to restaurant-owner review.

## Local development

Requirements: Node.js 24 and npm 11.19.1.

    npm ci
    npm run dev

The local Cloudflare Worker exposes GET /api/health. No production resources or business data are configured.

## Quality commands

    npm run typecheck
    npm test
    npm run build
    npm run verify:baseline

Never edit, replace, or rename the frozen baseline. Future approved changes belong in separate versioned records. No production release, commercial media permissions, or restaurant-owner acceptance is established by this branch.

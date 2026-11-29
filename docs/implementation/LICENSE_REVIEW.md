# Runtime dependency distribution review

Document version: 0.1.0
Updated: 2026-11-29
Status: engineering inventory complete; legal review not requested or implied

The package-lock inventory lists these license families on development-only packages. The review covers the selected build/test workflow and checked-in application outputs; it is not a jurisdiction-specific legal opinion.

| Declared license | Locked package use | Distribution assessment | Action |
| --- | --- | --- | --- |
| MPL-2.0 | `@axe-core/playwright`/`axe-core` test tooling; `lightningcss` build tooling | Not included in deployed Worker/browser runtime artifacts. MPL-covered source is not modified or shipped by this application build. | Retain lockfile; recheck if test tooling or transformed package code is redistributed. |
| LGPL-3.0-or-later | Optional platform `@img/sharp-libvips-*` and `@img/sharp-*` image-processing binaries | Build-time media tooling only; not linked into the Worker or public/admin/staff output. Optional binaries for other platforms are lockfile metadata, not installed payload on this host. | Reassess if image-processing executables/libraries are distributed or run in deployment. |
| CC-BY-4.0 | `caniuse-lite` browser-compatibility data used by build tooling | Build-time compatibility data; no package source/data is emitted into deployed application assets. | If future output includes the dataset, include required attribution and link to its license. |
| BlueOak-1.0.0 | `minimatch`, `graceful-fs`, `lru-cache`, `@isaacs/nonrecursive-glob-match` transitive development tooling | Development/test dependencies; not part of shipped Worker or browser output. | Permissive family; preserve notices if a covered package is later distributed directly. |

Evidence: package-lock metadata showed the reviewed declarations as `dev` dependencies. `npm ls --omit=dev --all` found 90 production dependency entries and none of the listed package families. A search of generated outputs found no package source from those families; matching strings were limited to the CSS compiler's `--lightningcss-light` token and `package.json` metadata embedded for the owner-only System Health version field. Recheck if dependency classification or bundling changes. License text: [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/), [LGPL-3.0-or-later](https://spdx.org/licenses/LGPL-3.0-or-later.html), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/legalcode.en), [BlueOak-1.0.0](https://blueoakcouncil.org/license/1.0.0). `npm audit --audit-level=high` is a vulnerability check, not a license review. This engineering inventory does not determine legal compatibility; obtain legal review if package source, executables or data are redistributed.

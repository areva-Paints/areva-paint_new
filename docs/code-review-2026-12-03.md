# Code comments, documentation and installation review — 3 December 2026

Baseline: commit `e04e85f`, including permanent product pages and Admin QR exports.
This review updates comments and operating instructions; it introduces no new
runtime feature, storage adapter or schema migration.

## Gaps corrected

- The README's Node version-manager instructions came after the first dependency
  installation. The full walkthrough now selects the runtime first and covers
  source acquisition, all dependencies, private environment configuration,
  password generation, development startup, first sign-in, production hosting,
  data restore and optional SQL preparation in sequence.
- The Admin guide listed seven sections. It now lists all nine, explains the
  Certifications landing section, separates staged CMS saves from dedicated
  Users/Warranty actions, and covers permanent links/QR downloads.
- A module-to-feature map now links the frontend, APIs, persistence, documents,
  painting, warranties, accounts, QR generation and install utilities.
- Missing function/workflow comments now explain ownership, request supersession,
  selected-wall masking, private upload consumption, report authorization,
  split-host media resolution and deferred template restoration.
- Duplicate punctuation and the stale environment-specific HMR explanation were
  cleaned up. The preserved HTML/compatibility redirect now explain their roles.
- The older technical handover has a prominent historical-document notice
  pointing to the current README and canonical SQL sources; eight broken relative links were repaired.

## Scope and comment checks

The authored-source inventory covers 194 files under the maintained source,
scripts, tests, database, public runtime and CI paths, plus the root application
entry/build documents. Third-party ONNX/WASM code, model weights, font binaries,
licenses and image assets remain upstream assets.

A TypeScript syntax-tree inspection checked 115 application/helper modules and
243 module-level function/arrow definitions. Each has a leading block comment.
The browser painter and palette controller received 31 additional workflow
comments covering complex selection, shading, brush, worker and refresh blocks.

Syntax-tree comparison against the baseline found **zero executable syntax
changes across the 41 edited TS/TSX/JS files**. The HTML edits add explanatory
comments/formatting. SQL DDL, package versions and runtime configuration values
are unchanged.

Comments describe the purpose and constraints of logical blocks. JSON manifests,
the lockfile, model binaries and version-selector files retain their required
formats; explanations belong in the README rather than invalid inline comments.

## Verification performed

| Check                            | Result                                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TypeScript                       | Passed `npm run lint`.                                                                                                                                             |
| Application/database regressions | 98 tests passed; no failures or skips.                                                                                                                             |
| Fresh dependency install         | Passed `npm ci --include=dev` from an isolated complete source copy, using Node 24.22.1 / npm 11.9.0.                                                              |
| Documented development first run | Passed loading `.env`, admin sign-in, public/admin/warranty/product HTML, Vite source transformation, protected QR generation and demo warranty options.           |
| Production build                 | Passed from that same fresh installation.                                                                                                                          |
| Pruned production startup        | Passed after removing development dependencies, including public/admin/warranty/product HTML and PNG/SVG QR exports.                                               |
| Dependency audits                | Both production-only and complete dependency audits reported zero advisories.                                                                                      |
| Generated SQL                    | Canonical/generated Supabase SQL drift check passed.                                                                                                               |
| Database dictionary              | README matches all 24 tables, 226 column definitions, nullability/defaults, 47 PK/FK/unique definitions and RLS on all 24 tables in a fresh local PGlite database. |
| Environment documentation        | All 15 runtime-read environment variables appear in the README; hosting-specific runtime selection is documented separately.                                       |
| File/section links               | README relative file targets and internal anchors were checked after editing.                                                                                      |

The QR browser checks already recorded on 2 December remain dated separately;
this comment/documentation update did not repeat visual changes.

## Operating boundaries

The running application still uses private JSON and files. Prepared PostgreSQL/
Supabase tables require a future runtime adapter/import before they become the
application store. OTP remains an on-screen demo; WhatsApp delivery, payment,
reward and order fulfilment integrations are not activated by installation.

Verification used disposable local stores/databases and a temporary installation.
It did not read/change hosted customer records, run a hosted migration or deploy
a live service. Linux commands were executed; Windows/macOS and optional VPS/
Docker recipes were checked as instructions, not executed on those platforms.

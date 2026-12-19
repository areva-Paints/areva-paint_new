# Areva Paints — project, installation and database guide

A website, content administration portal and warranty-registration application for Areva Paints. This guide describes the code in this repository, the tools it uses, how to install and host the complete application, and the purpose and structure of every prepared SQL table.

**SQL and storage reference updated 13 December 2026.** **Source reviewed:** the repository code and its committed dependency lockfile.

**Storage status:** the running application uses **private JSON files and uploaded files on persistent disk**. PostgreSQL/Supabase SQL is prepared and tested, but a runtime database adapter and data import have not been implemented. Creating the tables or setting `DATABASE_URL` does not connect the website to SQL or migrate existing records.

**Installing in a new environment?** Start with [the complete installation walkthrough](#5-install-the-full-project-linux-macos-and-windows), then use [production hosting](#8-hosting-render-vps-docker-and-separate-frontend). The website and backend run together as one service.

## Contents

1. [Languages, frontend, backend and tools](#1-languages-frontend-backend-and-tools)
2. [Architecture and implemented features](#2-architecture-and-implemented-features)
3. [Project folders and important files](#3-project-folders-and-important-files)
4. [Prerequisites](#4-prerequisites)
5. [Install the full project: Linux, macOS and Windows](#5-install-the-full-project-linux-macos-and-windows)
6. [Environment variables](#6-environment-variables)
7. [Production build and startup](#7-production-build-and-startup)
8. [Hosting: Render, VPS, Docker and separate frontend](#8-hosting-render-vps-docker-and-separate-frontend)
9. [Current data files, uploads and backups](#9-current-data-files-uploads-and-backups)
10. [Routes and API responsibilities](#10-routes-and-api-responsibilities)
11. [SQL setup, upgrades and runtime integration](#11-sql-setup-upgrades-and-runtime-integration)
12. [SQL table inventory and relationships](#12-sql-table-inventory-and-relationships)
13. [Complete SQL table and column reference](#13-complete-sql-table-and-column-reference)
14. [SQL constraints, triggers, indexes and access](#14-sql-constraints-triggers-indexes-and-access)
15. [Verification and code-review results](#15-verification-and-code-review-results)
16. [Troubleshooting and further documentation](#16-troubleshooting-and-further-documentation)

## 1. Languages, frontend, backend and tools

### Languages and file formats

| Language / format                  | Where used                                                                | Purpose                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| TypeScript (`.ts`)                 | `server.ts`, `src/server/`, `src/admin/`, shared data helpers             | Backend routes, validation, accounts, storage, PDFs and shared contracts.                         |
| TypeScript + JSX (`.tsx`)          | React components and page modules                                         | Website, Admin Portal and warranty interfaces. JSX is markup embedded in TypeScript.              |
| JavaScript (`.js`, `.cjs`, `.mjs`) | `public/assets/`, `scripts/`, `tests/`                                    | Preserved-page behaviour, canvas painting, model worker, utilities and regression tests.          |
| HTML                               | `index.html`, preserved public page, generated public fragments           | Browser documents, public layout and application mount points.                                    |
| CSS                                | `src/*.css`, feature styles and `public/assets/*.css`                     | Branding, layouts, responsive controls and component styling.                                     |
| SQL / PL/pgSQL                     | `database/` and SQL test fixtures                                         | Prepared PostgreSQL tables, constraints, indexes, trigger functions, upgrades and review queries. |
| JSON                               | `package.json`, lockfile, configuration, seeds and private runtime stores | Dependency/configuration data and the application's current persistence.                          |
| YAML                               | `render.yaml`, `.github/workflows/checks.yml`                             | Hosting configuration and continuous-integration checks.                                          |
| Markdown                           | `README.md`, `docs/`, other guides                                        | Technical and operational documentation.                                                          |

ONNX model weights, WebAssembly runtime binaries, images, fonts and PDFs are assets used by the application. They must be deployed with their required licenses/notices.

### Frontend

| Technology                                      | Role                                                                                                            |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **React 19 / React DOM**                        | Page/component rendering, state and lazy loading of public, admin and warranty modules.                         |
| **Vite 8**                                      | Development middleware, HMR and production client build into `dist/`.                                           |
| **Tailwind CSS 4** and maintained CSS           | Utility styling plus shared branded layouts.                                                                    |
| **Motion**                                      | Interface animation.                                                                                            |
| **Lucide React**                                | Interface icons.                                                                                                |
| **Canvas, Pointer Events, browser camera APIs** | Home-photo preview, brush/eraser, mouse/touch interaction and camera previews.                                  |
| **SlimSAM ONNX model + ONNX Runtime Web/WASM**  | Local wall-selection assistance in a browser worker. Model/runtime assets are committed under `public/assets/`. |
| **PDF.js (`pdfjs-dist`)**                       | Admin shade-PDF import/text extraction previews.                                                                |

There are two public presentation paths: a preserved HTML layout adapted by Express to the saved CMS content, and an optional React studio. They share the current catalogue and photo-painter controller. Source templates contain exact replacement anchors; changes to their structure should be checked against the preserved-page regression tests.

### Backend, storage and verification

| Technology                                 | Role                                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| **Node.js 24 LTS**                         | Server runtime; `.nvmrc` and `render.yaml` pin the tested patch, currently `24.22.1`.                       |
| **Express 4**                              | HTTP/API server, authentication middleware, static assets and page delivery.                                |
| **`tsx`**                                  | Executes backend TypeScript at runtime; it is a production dependency. The server is not bundled by Vite.   |
| **`dotenv`**                               | Loads local `.env` configuration; hosting providers can inject variables directly.                          |
| **Node `fs`, `path`, `crypto`**            | File storage, restricted uploads, atomic JSON writes, identifiers, password derivation and opaque sessions. |
| **PDFKit + fontkit + bundled Noto fonts**  | Private warranty decision-report PDFs.                                                                      |
| **JSZip**                                  | Operator/source-download ZIP archives.                                                                      |
| **PostgreSQL 16+ / Supabase SQL**          | Prepared future relational storage, described below.                                                        |
| **PGlite**                                 | Embedded PostgreSQL engine used by tests; it is a development/test dependency, not the application store.   |
| **TypeScript compiler + Node test runner** | Type checking and automated application/SQL regressions.                                                    |
| **GitHub Actions**                         | Install, schema-drift check, types, tests, build, dependency audits and pruned-production startup check.    |

The package manager is **npm**, with versions resolved in `package-lock.json`. `npm run lint` means `tsc --noEmit`; this project does not currently enable TypeScript's `strict` option or define an ESLint command.

Product QR exports use **qrcode** on the backend. Independent QR regression tests use **jsQR** and **pngjs** to decode actual exported PNG pixels; those decoder libraries are development dependencies.

## 2. Architecture and implemented features

```mermaid
flowchart LR
    Browser["Browser: public website / admin / warranty"] --> Express["Node.js + Express"]
    Express --> Pages["React dist + adapted public HTML"]
    Express --> Json["Private JSON: CONTENT_DATA_DIR"]
    Express --> PublicFiles["Public images and PDFs: uploads/"]
    Express --> PrivateFiles["Private receipts and building photos"]
    Browser --> LocalPaint["Local Canvas + SlimSAM worker"]
    Express -. "Future adapter + import required" .-> SQL["Prepared PostgreSQL / Supabase schema"]
```

### Available features

- Nine product categories include Special Products. **View specifications & photo** opens a product PDF first, then falls back to linked product or category literature, then to the photo and details. The calculator uses length × width in square feet.
- [Ten bundled shade cards](src/data/shadeCards2025.ts) supply 892 unique shade keys. Display the printed code when available and use the unique key for selection. Only published shades appear on the website.
- Gallery projects and campaigns accept photos and MP4/WebM videos. Customers submit ratings, comments and optional media at `/review`. Admin approval publishes the rating and media. Name and comment each require permission. Contact details, place and product stay private.
- Warranty registration displays a random six-digit demo code on screen. It sends no SMS and provides no proof of phone ownership.

- Permanent `/product/:id` pages and per-product QR previews, copyable links, PNG downloads and print SVG exports in Admin → Products. Saved edits retain the same destination. See [product QR setup and printing](docs/product-qr-codes.md).
- Product catalogue, categories, technical details, warranty badges/terms, calculator, shades, dealers and enquiries.
- Admin editing for Certifications and documents, product details, landing images, dealers, colours, shade PDFs, Gallery projects/campaigns/reviews, created accounts and activity history.
- Local home-photo painting with **Select wall**, optional **Make selected wall white**, **Paint wall**, masked **Brush**, size control, **Eraser**, Undo, Before/After, reset, PNG download and comparison printing. No photo is made white automatically. Uploaded photos stay in the browser; the detector's first bundled download is about 25 MB. See [the painting guide](docs/photo-paint-selection.md).
- Warranty registration with an immutable login-phone snapshot, customer/product/dealer/invoice/site details, one private purchase receipt and up to five optional private building photos.
- Admin search/date/status filters and manual warranty review. Final approval/rejection review fields are locked. Decision PDFs are generated from the saved final record on request; there is no separate permanently stored PDF database table.
- Customer history access scoped to the current warranty session's login phone and complete registration references. Approved registrations can view/download their decision PDF. Knowing a phone alone does not produce an unrestricted list of private records.
- Admin inactivity expiry after five minutes, with an eight-hour absolute account-session limit. Sessions are in memory and are cleared by a server restart.

### Current integration boundaries

- Warranty OTP is a **random six-digit on-screen demo code**. It sends no SMS, WhatsApp or email and keeps `mobileVerified=false`. `WARRANTY_OTP_MODE=disabled` stops new entry; setting it to `whatsapp` does not implement delivery.
- Automatic WhatsApp OTP delivery and sending an approved PDF to WhatsApp require a future provider integration. Meta credentials are not required to run the current code.
- Account creation is done by an admin. The configured recovery admin comes from environment settings and is not seeded into SQL or Supabase Auth.
- Optional loyalty/UPI/wallet and swatch-order interfaces are demonstrations using local state; payment, reward and fulfilment backends are not connected.
- Camera previews use browser video/canvas. Camera access requires a supported browser, permission, and HTTPS or localhost.

## 3. Project folders and important files

```text
server.ts                         Express entry, middleware, APIs and dev/prod delivery
src/main.tsx                      Browser entry and lazy route modules
src/App.tsx                       Public application / optional React studio
src/components/                   Website, gallery, shade and painting components
src/admin/                        Admin UI, accounts, CMS validation/store, public adapters
src/server/                       Security, atomic storage, enquiries, warranties and PDFs
src/warranty/                     Warranty UI, history and admin registration manager
src/visualizer/                   Shared painter loader/types
src/data/                         Seed data, category/family metadata and shared limits
public/assets/                    Public JS/CSS/images and preserved HTML
public/assets/wall-model/         SlimSAM weights, manifest and Apache-2.0 license
public/assets/vendor/onnx/        ONNX WASM runtime, MIT license and notices
assets/fonts/                     Licensed Noto fonts for server-generated PDFs
database/schema.sql               Canonical fresh PostgreSQL schema
database/seed-categories.sql      Nine initial catalogue categories
database/supabase-setup.sql       Generated one-time areva schema setup, including seed
database/migrations/             Ordered upgrades 001–016
database/review-checks.sql        Read-only database inspection
scripts/                          SQL generation, source ZIPs, production-start smoke test
tests/                            Application, image/geometry and PostgreSQL regressions
.env.example                      Documented environment template; contains no real secret
.nvmrc                            Tested Node version
package.json / package-lock.json  Scripts and reproducible npm dependencies
vite.config.ts / tsconfig.json    Client build and TypeScript configuration
render.yaml                       Single Render Web Service and persistent-disk blueprint
.github/workflows/checks.yml       CI workflow
```

Run package-manager commands from the repository root, beside `package.json`. Keep the full source checkout for a full-stack deployment; `dist/` alone contains only client output.

### Module and feature map

| Area                         | Main source                                                                                                                                                                                     | Responsibility                                                                                             |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Application entry            | [server.ts](server.ts), [main.tsx](src/main.tsx), [App.tsx](src/App.tsx)                                                                                                                        | Order middleware/API delivery and choose public, product, admin or warranty UI.                            |
| Public CMS layout            | [legacy-page.ts](src/admin/legacy-page.ts), [reference-layout.ts](src/admin/reference-layout.ts), [template-slots.ts](src/admin/template-slots.ts)                                              | Adapt the preserved HTML and restore escaped CMS fragments after structural rewrites.                      |
| Shared content               | [ContentContext.tsx](src/admin/ContentContext.tsx), [site-content.ts](src/site-content.ts), [content-store.ts](src/admin/content-store.ts)                                                      | Read/refresh public snapshots, resolve split-host media, and persist private JSON.                         |
| Admin publishing             | [AdminPage.tsx](src/admin/AdminPage.tsx), [routes.ts](src/admin/routes.ts), [activity.ts](src/admin/activity.ts)                                                                                | Stage drafts, validate/save revisions, upload public media and record accepted actions.                    |
| Accounts and inactivity      | [accounts.ts](src/admin/accounts.ts), [useAdminIdleSession.ts](src/admin/useAdminIdleSession.ts), [security.ts](src/server/security.ts)                                                         | Password/session checks, cookie/write boundaries, idle expiry and request limits.                          |
| Product details and QR       | [product-pages.tsx](src/server/product-pages.tsx), [product-qr.ts](src/server/product-qr.ts), [ProductQrDialog.tsx](src/admin/ProductQrDialog.tsx), [productLinks.ts](src/data/productLinks.ts) | Public permanent pages, stable ID destinations, protected PNG/SVG generation and admin downloads.          |
| Colours and shade PDFs       | [ColourManager.tsx](src/admin/ColourManager.tsx), [colour-import.ts](src/admin/colour-import.ts), [pdf-import.ts](src/admin/pdf-import.ts), [shadeFamilies.ts](src/data/shadeFamilies.ts)       | Curate/import explicit shade values, preview PDF text and share family/tone filtering.                     |
| Documents and terms          | [certification-store.ts](src/admin/certification-store.ts), [ProductWarrantyTermsFields.tsx](src/admin/ProductWarrantyTermsFields.tsx), [warrantyTerms.ts](src/data/warrantyTerms.ts)           | Validate published PDFs and assign them to individual products, categories or company-wide warranty terms. |
| Gallery                      | [ProjectGallery.tsx](src/components/ProjectGallery.tsx), [project-gallery-page.ts](src/admin/project-gallery-page.ts), [galleryCategories.ts](src/data/galleryCategories.ts)                    | Present saved project/category, campaign and review cards in both public layouts.                          |
| Photo painting               | [photo-paint-studio.js](public/assets/photo-paint-studio.js), [wall-selector-worker.js](public/assets/wall-selector-worker.js), [photo-painter.ts](src/visualizer/photo-painter.ts)             | Local wall masks, selective primer, fill/brush/eraser, Undo and image/print exports.                       |
| Warranty form and review     | [WarrantyPage.tsx](src/warranty/WarrantyPage.tsx), [warranty.ts](src/server/warranty.ts), [WarrantyManager.tsx](src/warranty/WarrantyManager.tsx)                                               | Scoped entry, complete purchase/site submission, idempotent saves and locked final review decisions.       |
| Warranty attachments/history | [warranty-site-photos.ts](src/server/warranty-site-photos.ts), [WarrantyHistory.tsx](src/warranty/WarrantyHistory.tsx), [warranty-history-access.ts](src/server/warranty-history-access.ts)     | Private photo ownership, reference-and-login-phone lookup and bounded successful-access audit.             |
| OTP and decision PDFs        | [warranty-otp.ts](src/server/warranty-otp.ts), [warranty-pdf.ts](src/server/warranty-pdf.ts), [warranty-report-response.ts](src/server/warranty-report-response.ts)                             | Random demo challenges, Unicode reports from saved data and authorization rechecks before download.        |
| Persistence and quotas       | [storage.ts](src/server/storage.ts), [private-data-directory.ts](src/server/private-data-directory.ts), [upload-files.ts](src/server/upload-files.ts)                                           | Atomic private writes, symlink-aware directory checks, format signatures and shared byte budgets.          |
| Enquiries and estimates      | [enquiries.ts](src/server/enquiries.ts), [PaintCalculator.tsx](src/components/PaintCalculator.tsx), [EnquiryModal.tsx](src/components/EnquiryModal.tsx)                                         | Customer enquiries, product-based quantity estimates and private assignment workflow.                      |
| Installation/CI utilities    | [check_production_start.cjs](scripts/check_production_start.cjs), [prepare_supabase_sql.cjs](scripts/prepare_supabase_sql.cjs), [checks.yml](.github/workflows/checks.yml)                      | Verify production-only startup, generated SQL consistency and the checked npm workflow.                    |

### Code comments and source boundaries

Authored source uses file headers, block comments on named module-level
functions/helpers, and comments around non-obvious workflow boundaries. These
explain ownership, authorization, revision checks, cleanup and rendering order.
JSX sections, CSS groups and SQL table/migration blocks use their native comment
syntax. The comments are intended to explain behaviour and constraints, rather
than repeat every individual assignment.

Preserved HTML contains structural anchors used by the server's transformation
passes. Keep those anchors stable and run the related regression tests after
editing them. Prepared fragments are restored only after the rewrite passes, so
saved user text cannot become executable template instructions.

Keep upstream ONNX/WASM runtime code, model weights, font binaries and their
licenses intact. They are bundled third-party assets, not handwritten modules to
rewrite for comment coverage. JSON manifests/data, the lockfile and `.nvmrc` must
retain their valid formats; their purpose is documented here rather than by
inserting invalid comments into those files.

The standalone [Areva-Product-Gallery.html](public/Areva-Product-Gallery.html)
is a compatibility redirect to the maintained public catalogue. It is not
another backend/store.

## 4. Prerequisites

- Git, or the complete source ZIP with its binary assets/fonts.
- **Node.js 24 LTS**, preferably the exact version in `.nvmrc`. `package.json` permits Node `>=22.12.0`; the verified setup uses Node `24.22.1` and npm `11.9.0`.
- npm and internet access for the initial dependency installation. Use the committed lockfile with `npm ci`.
- A writable private data directory. The Render blueprint provisions a 1 GB persistent disk; upload budgets are described under configuration.
- For hosting: one long-running Node process, persistent disk, HTTPS and a domain/proxy configuration appropriate to the provider.
- For optional SQL review/setup: PostgreSQL 16+ or an authorized Supabase database-owner connection. **A database service is not needed to run the current JSON-backed application.** SQL tests use local PGlite fixtures.

Linux installation/build/startup was rechecked during this documentation review. Windows PowerShell and macOS commands below use the same npm project; those operating systems and the optional Docker recipe were not executed in this review.

## 5. Install the full project: Linux, macOS and Windows

This installs the website, product/QR pages, Admin Portal, warranty forms and
backend APIs together. **One Node service runs the complete application.**
The current JSON-backed application does not require a separate SQL service.

Use a new folder for these steps. For an existing installation, preserve its
environment file and data directory, and follow [upgrade and restore guidance](#back-up-move-and-restore)
instead of replacing them with an empty setup.

### Step 1 — Install the required tools

- Install [Git](https://git-scm.com/downloads), or obtain the complete full-stack source ZIP.
- Install [Node.js 24 LTS](https://nodejs.org/en/download); prefer the version in
  [.nvmrc](.nvmrc). npm is included with Node.
- Open Terminal on Linux/macOS or PowerShell on Windows.

Check that the tools are available:

```bash
git --version
node --version
npm --version
```

If you use a ZIP without Git, skip the Git check and clone commands.

The reviewed environment uses Node `24.22.1` and npm `11.9.0`. An installer or
version-manager command must finish before dependency installation.

### Step 2 — Get the complete source

Linux / macOS:

```bash
git clone https://github.com/areva-Paints/areva-paint_new.git
cd areva-paint_new
```

Windows PowerShell:

```powershell
git clone https://github.com/areva-Paints/areva-paint_new.git
Set-Location areva-paint_new
```

If using a full-stack source ZIP, extract it into a new folder and open a
terminal in the folder containing `package.json`. Keep `src/`, `public/`,
`assets/fonts/`, `scripts/`, `database/` and the lockfile together. Uploaded
production data is restored separately; it is deliberately excluded from source archives.

If you already use `nvm` on Linux/macOS, select the pinned version **now, before
installing dependencies**:

```bash
nvm install
nvm use
```

Other Node version managers can select the same version. Reopen the terminal
after installing Node if its executable is not yet on PATH.

### Step 3 — Install frontend and backend dependencies

Run from the repository root on any supported operating system:

```bash
npm ci --include=dev
```

One `package.json` and lockfile supply the entire project. Build/test tools are
required for local development and for the production build. There is no
second frontend or backend package-install directory.

If PowerShell blocks `npm.ps1`, use `npm.cmd ci --include=dev` and
`npm.cmd run dev`. Changing the computer's execution policy is not required.

### Step 4 — Create the private environment file

Linux / macOS:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
notepad .env
```

On Linux/macOS, open `.env` with your preferred text editor. The copy commands
are for a **fresh installation**; keep an existing environment file when upgrading.

Generate a private password locally:

```bash
node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"
```

Put that generated value into `ADMIN_PASSWORD`. Keep it in your password manager
and private environment file. The minimum local settings are:

```dotenv
PORT=3000
NODE_ENV=development
ADMIN_USERNAME=admin
ADMIN_PASSWORD=REPLACE_WITH_YOUR_GENERATED_PRIVATE_PASSWORD
ADMIN_TEST_LOGIN=false
CONTENT_DATA_DIR=.local/content
TRUST_PROXY_HOPS=0
WARRANTY_OTP_MODE=demo
```

**Replace the password placeholder before starting.** Keep the remaining copied
settings unless your installation needs different upload budgets or public
origins. The complete variable reference is in [section 6](#6-environment-variables).
`.env` and private customer data must stay outside Git.

An existing shell/service variable takes precedence over the same name in `.env`.
Frontend `VITE_` settings are public build-time values; backend passwords and
database/provider credentials must not be put into them.

### Step 5 — Start the complete application

Linux / macOS:

```bash
NODE_ENV=development npm run dev
```

Windows PowerShell:

```powershell
$env:NODE_ENV = "development"
npm run dev
```

Leave this terminal running. Express and Vite share port 3000. Stop with Ctrl+C.
If using a different `PORT`, substitute it in the addresses below.

### Step 6 — Verify the first run

| Open                                      | Expected result                                        |
| ----------------------------------------- | ------------------------------------------------------ |
| `http://localhost:3000/api/health`        | JSON with `status: "ok"` and catalogue counts.         |
| `http://localhost:3000/`                  | Public website.                                        |
| `http://localhost:3000/attached-page`     | CMS-adapted public layout.                             |
| `http://localhost:3000/product/sheen-pro` | Seed product's permanent details page.                 |
| `http://localhost:3000/admin`             | Admin sign-in using the username/password from `.env`. |
| `http://localhost:3000/warranty`          | Fresh mobile-entry screen; OTP is an on-screen demo.   |

On Linux/macOS, `curl --fail http://localhost:3000/api/health` checks readiness.
On PowerShell, use `Invoke-RestMethod http://localhost:3000/api/health`.

After admin sign-in, **Certifications and documents** is the landing section.
Use Products to edit/save a product, then confirm its public details page
reflects that save. **Products → QR code** previews the link and exports PNG/SVG
artwork. Localhost QR links are useful for development; configure a permanent
public domain before printing customer packaging.

The data directory is created as needed. A fresh root uses the committed default
catalogue, not content from another deployment. Account creation happens under
Users; no customer account is seeded automatically.

### Step 7 — Choose production hosting and storage

For deployment, follow [production build/startup](#7-production-build-and-startup)
and the [Render/VPS/Docker instructions](#8-hosting-render-vps-docker-and-separate-frontend).
Use one long-running Node process, HTTPS and an absolute persistent
`CONTENT_DATA_DIR`. Copy the full source/assets/fonts with the built client;
`dist/` alone does not contain the backend.

For the simplest maintained setup, use `render.yaml`. Supply the real admin
password privately, retain the persistent disk, and set `PUBLIC_SITE_URL` to
the intended public domain when preparing printed product QR codes.

If moving an existing site, restore its **complete matching JSON and attachment
directory** before opening it to writes. See [backups](#9-current-data-files-uploads-and-backups).

### Step 8 — Optional PostgreSQL / Supabase preparation

The application is already installed after the earlier steps. If you also want
to prepare the relational schema, follow [SQL setup](#11-sql-setup-upgrades-and-runtime-integration):

- Standalone PostgreSQL: create a new empty application database, then apply the
  canonical schema, category seed and read-only review using `psql`.
- Supabase: use the combined, one-time `database/supabase-setup.sql` on an
  authorized fresh project/schema. It includes the category seed.
- Existing SQL installations: inspect the current version and apply only missing
  numbered migrations in order; fresh setup is a separate path.

The prepared schema has 26 tables. Creating them or setting `DATABASE_URL` does
not import JSON data or activate SQL persistence. The backend adapter/cutover work
is explained in section 11. No SQL account or Supabase Auth user replaces the
configured website admin.

For local checks before deploying, use the commands in
[verification](#15-verification-and-code-review-results). On Windows,
`npm run clean` uses POSIX `rm`; use `Remove-Item -Recurse -Force dist` only
when you deliberately need to remove an old client build.

## 6. Environment variables

Use HTTPS for all production traffic. Production sessions require secure cookies even behind a proxy. Set `TRUST_PROXY_HOPS` to the number of trusted reverse proxies and restrict direct access to the application port. Keep the development server local. Set `DEV_NETWORK_ACCESS=true` only on an isolated development network.

Keep `CONTENT_DATA_DIR` on private persistent storage outside the deployment tree. The build and source packaging commands check storage paths before copying files. Keep the default local `.local/content` directory out of container images and Git. Back up the data directory and verify restores before replacing a service.

Send uncompressed JSON to the API. Enquiry submissions must come from the same origin as the API. Large uploads have two shared public slots and two separate admin slots per server. If the server returns HTTP 503 with Retry-After, wait before retrying.

Start from [.env.example](.env.example). In production use the provider's environment settings or a private service environment file. Variables prefixed `VITE_` are public build-time values and must never contain passwords, tokens or database credentials.

| Variable              | Default / example                                             | Meaning                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                | `3000`; platform-supplied on Render                           | Production binds `0.0.0.0`. Development defaults to `127.0.0.1`.                                                                                                                                                            |
| `NODE_ENV`            | `development` locally; **`production`** on deployed instances | `npm start` forces production. Direct server launches require explicit `production` to serve dist.                                                                                                                   |
| `ADMIN_USERNAME`      | `admin`                                                       | Configured recovery-admin login name.                                                                                                                                                                      |
| `ADMIN_PASSWORD`      | No usable default                                             | Private recovery-admin password, at least 12 characters. Set this before admin sign-in.                                                                                                                    |
| `ADMIN_TEST_LOGIN`    | `false`                                                       | Local development only. Disabled in production and with DEV_NETWORK_ACCESS=true. Keep false for normal installs.                                                                                                                  |
| `CONTENT_DATA_DIR`    | `.local/content` resolved from the working directory          | Private persistent JSON/upload root. Use an absolute mounted path in production.                                                                                                                           |
| `TRUST_PROXY_HOPS`    | `0` for direct access; `1` for the Render proxy               | Number of trusted reverse-proxy hops. Match the deployment so Express recognizes HTTPS/cookies correctly.                                                                                                  |
| `PUBLIC_SITE_ORIGINS` | Comma-separated exact HTTP(S) origins                         | Additional origins allowed for selected public reads/embedding. Use origins without paths/trailing slash, e.g. `https://www.example.com`. The two legacy Render origins are also built into the allowlist. |
| `PUBLIC_SITE_URL`     | Unset: current service origin                                 | Permanent public website origin for product QR codes/canonical links. Select the final domain before printing; see the setup note below.                                                                   |
| `UPLOAD_STORAGE_MB`   | `512` MiB                                                     | Combined public catalogue-image/PDF storage budget.                                                                                                                                                        |
| `WARRANTY_STORAGE_MB` | `128` MiB                                                     | Combined private purchase-receipt and building-photo storage budget.                                                                                                                                       |
| `WARRANTY_OTP_MODE`   | `demo`                                                        | `demo` shows a code without sending it; `disabled` stops new warranty sessions. Other values currently disable delivery rather than selecting a provider.                                                  |
| `VITE_CONTENT_ORIGIN` | Empty for one-origin hosting                                  | Optional public backend origin used when building a separate frontend. Rebuild after changing it.                                                                                                          |
| `DISABLE_HMR`         | Unset                                                         | Development-only Vite option; `true` disables HMR/file watching.                                                                                                                                           |
| `RENDER`              | Set by Render                                                 | If `true` and proxy hops are unspecified, the server assumes one trusted proxy hop.                                                                                                                        |
| `NODE_VERSION`        | `24.22.1` in `render.yaml`                                    | Hosting runtime selection; use the provider's equivalent setting elsewhere.                                                                                                                                |
| `REVIEW_STORAGE_MB` | 256 | Total review media storage budget in MiB. |

`DATABASE_URL`, Supabase browser keys and Meta tokens are not consumed by a runtime SQL/WhatsApp adapter in this revision. `DATABASE_URL` can be used by an operator's PostgreSQL CLI during optional SQL setup, but setting it does not change application persistence.

Set optional **`PUBLIC_SITE_URL=https://your-company-domain.example`** on the backend to select the permanent public origin for product QR codes and canonical links. Leave it unset to use the current service origin. Use an HTTP(S) origin without credentials, paths, query or fragment. Deploy the product route on that domain before printing. This setting is separate from the public-read allowlist and the frontend's build-time backend origin; changing it cannot change codes already printed. See [QR setup](docs/product-qr-codes.md).

Admin/auth/warranty writes remain same-origin. Cross-origin public-read access does not make admin cookies cross-origin. Account and warranty cookies are HttpOnly, SameSite Strict and marked Secure when Express recognizes HTTPS.

## 7. Production build and startup

Use the repository root and retain its source files:

```bash
npm ci --include=dev
npm run build
npm prune --omit=dev
```

The build creates the browser files in `dist/` and both protected download ZIPs in `artifacts/source/`. Keep the ZIPs outside the public web root. The backend needs the complete project, including `server.ts`, `src/`, `public/` and `assets/`. Serve the website and APIs from one Node process on `PORT` (default 3000). Mount persistent storage at `CONTENT_DATA_DIR` before accepting uploads.

If startup reports a missing `./src/server/reviews` import, check [reviews.ts](src/server/reviews.ts), [review-store.ts](src/server/review-store.ts), [review-media.ts](src/server/review-media.ts) and [types.ts](src/reviews/types.ts) against the same Git commit. Run `npm run check:production` after pruning to verify startup and both authenticated downloads with disposable data.

Set production environment values through the host/service. For a local production smoke run on Linux/macOS:

```bash
NODE_ENV=production npm start
```

PowerShell:

```powershell
$env:NODE_ENV = "production"
npm start
```

Then check `/api/health`, `/`, `/admin`, `/warranty` and `/attached-page` on the service origin. On Windows, `Invoke-RestMethod http://localhost:3000/api/health` checks the health response; on Linux/macOS use `curl --fail http://localhost:3000/api/health`.

Important deployment details:

- `npm start` runs `scripts/start-production.mjs` using Node and tsx. It sets production mode before loading server.ts. Vite produces the browser build; it does not compile a standalone backend into `dist/`.
- Keep `server.ts`, `src/`, `public/`, `assets/fonts/`, `dist/`, the npm manifests/lockfile and runtime configuration together. Model/runtime assets and font licenses must travel with them.
- Install build/test dependencies before building. After pruning, start with `NODE_ENV=production`; development startup requires Vite, which has been removed.
- `npm run preview` is a Vite client preview, not the complete Express API service.
- Use **one instance/process**. File writes are atomic per JSON file, but the application has no distributed transactions, shared session store or multi-writer locking. Avoid PM2 cluster mode, multiple replicas or autoscaling against separate copies of the data directory.
- A static-only host or ephemeral function cannot replace this full service and its persistent storage.

To check the pruned deployment shape without using real customer data:

```bash
npm run check:production
```

Run that command **after** build and prune, in a disposable deployment/checkout. It starts a temporary server/store with a random credential and checks public/admin/warranty/product HTML, health, protected admin access and PNG/SVG QR generation. Restore development dependencies with `npm ci --include=dev` before running tests or type checks again.

## 8. Hosting: Render, VPS, Docker and separate frontend

### Render: recommended single Web Service

[render.yaml](render.yaml) defines the maintained setup:

| Setting                         | Value                                                           |
| ------------------------------- | --------------------------------------------------------------- |
| Service type / runtime          | Node **Web Service**                                            |
| Repository                      | `https://github.com/areva-Paints/areva-paint_new`               |
| Runtime                         | Node `24.22.1`                                                  |
| Build command                   | `npm ci --include=dev && npm run build && npm prune --omit=dev` |
| Start command                   | `npm start`                                                     |
| Health check                    | `/api/health`                                                   |
| Persistent disk                 | `/var/data/areva`, 1 GB in the blueprint                        |
| `CONTENT_DATA_DIR`              | `/var/data/areva`                                               |
| `NODE_ENV` / `TRUST_PROXY_HOPS` | `production` / `1`                                              |
| Instances                       | One                                                             |

1. Connect the repository and create the Web Service/Blueprint deployment.
2. Set the real `ADMIN_PASSWORD` in Render's private environment settings; the blueprint does not store it.
3. Confirm the disk is mounted at the exact configured path and set the intended public origins.
4. Deploy, check `/api/health`, then sign in to `/admin` on that same backend origin.
5. Add custom domains in Render, then create the DNS records Render provides in your domain registrar, including GoDaddy if applicable. Wait for HTTPS and add each public domain/`www` origin to the allowlist.

Persistent disk availability/plan options depend on the provider. A new empty disk starts with seed content; reconnect the existing disk or restore its backup when moving an existing site.

### Other Node-capable platforms / VPS

Use the same install/build/prune/start sequence, an absolute private data directory and a single Node process. Platforms must retain that directory across restarts and deploys. For a VPS, a typical layout is:

```text
/srv/areva-paint_new/        Application checkout, node_modules and dist
/var/lib/areva/             Private persistent application data
/etc/areva/areva.env        Private service environment file
```

The service user must own/read/write the data directory; keep it outside static assets, source export folders and artifacts, including symlink targets. The application rejects exposed data locations. Set `CONTENT_DATA_DIR=/var/lib/areva`, `NODE_ENV=production`, `PORT=3000`, your admin values and the actual proxy-hop count.

Example systemd unit, after the application and service user have been installed:

```ini
[Unit]
Description=Areva Paints web service
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=areva
Group=areva
WorkingDirectory=/srv/areva-paint_new
EnvironmentFile=/etc/areva/areva.env
ExecStart=/usr/bin/node --import tsx scripts/start-production.mjs
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

Use the actual Node binary path from `command -v node`; the example assumes `/usr/bin/node`. A Node installation managed under another user's `nvm` directory is not automatically available to systemd. Enable/start the installed unit with `systemctl` and check its journal for startup errors.

Place an HTTPS reverse proxy/load balancer in front of the Node port. Example Nginx location inside a TLS-configured server block:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 40m;
    proxy_read_timeout 120s;
}
```

A 25 MiB catalogue image expands to about 33.4 MiB in the JSON/base64 request, hence the example's 40 MiB proxy limit. The backend's own limits still apply. Set `TRUST_PROXY_HOPS=1` only if this is the one trusted proxy before Node; account for additional CDN/proxy hops in other topologies. Restrict direct external access to the backend port through the host's networking configuration.

### Optional Docker recipe

This is a portable example, not a committed/tested Docker deployment configuration. The equivalent clean npm build/prune/start sequence was verified on Linux during this review. Create the following `Dockerfile` at the repository root if Docker is your hosting choice:

```dockerfile
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY . .
ARG VITE_CONTENT_ORIGIN=
ENV VITE_CONTENT_ORIGIN=${VITE_CONTENT_ORIGIN}
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 CONTENT_DATA_DIR=/var/lib/areva
COPY --from=build --chown=node:node /app ./
RUN mkdir -p /var/lib/areva && chown node:node /var/lib/areva
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "scripts/start-production.mjs"]
```

Create a `.dockerignore` so local dependencies, secrets and private records do not enter the image:

```text
.git
node_modules
dist
.local
artifacts
.env
.env.*
!.env.example
*.log
```

Keep any additional operator-specific private-data directories outside the Docker build context or explicitly exclude them. Retain `public/assets/wall-model`, `public/assets/vendor/onnx` and `assets/fonts`.

```bash
docker build -t areva-paints:local .
docker volume create areva-data
docker run -d --name areva-paints --restart unless-stopped \
  --env-file /etc/areva/areva.env \
  -p 127.0.0.1:3000:3000 \
  --mount source=areva-data,target=/var/lib/areva \
  areva-paints:local
```

The private environment file must use the container's data path `/var/lib/areva` and port 3000, not a host-only filesystem path. The image creates that directory for the non-root `node` user. A bind-mounted host directory also needs matching write permissions. Terminate HTTPS at your proxy, back up the named volume, and pin a suitable Node image patch/digest when establishing a production image policy.

### Separate static frontend + one backend

Use this only when the split is intentional:

1. Keep one persistent Node Web Service as the source of content, auth, private uploads and warranties.
2. Set `VITE_CONTENT_ORIGIN=https://your-backend.example.com` **before** the frontend build. Use a browser-accessible public origin.
3. Build the frontend with `npm ci --include=dev` and `npm run build`; publish `dist/` on the static host.
4. Configure the static host's client-route rewrite `/*` to `/index.html`.
5. Add the exact static-site origin to the backend's `PUBLIC_SITE_ORIGINS`; restart/redeploy the backend and rebuild the frontend when its build-time origin changes.
6. Open `/admin` and `/warranty` on the backend origin. Public CORS does not replace their same-origin private-session requirements.

The code contains a compatibility mapping from `areva-paint-new.onrender.com` to `https://areva-paint-new-admin.onrender.com`; on new hosts, configure the intended origin explicitly. Running two unrelated backend services with separate JSON directories creates different content stores. Static/PHP-only shared hosting needs a separate Node backend for this application.

## 9. Current data files, uploads and backups

Paths are relative to `CONTENT_DATA_DIR`; files are created when needed:

| File / directory               | What it stores                                                                                  | Exposure                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `content.json`                 | CMS arrays, revision, created account password material and private admin history               | Private. Public API responses select safe content fields. |
| `enquiries.json`               | Enquiries, contact details and assignment/product/dealer snapshots                              | Private.                                                  |
| `customer-reviews.json` | Customer submissions, contact details, permissions and moderation decisions | Private. Back up together with review media. |
| `review-media/` | Sanitized WebP, MP4 and WebM files | Private storage. Public reads require approval on the parent review. |
| `warranties.json`              | Registrations, login phone, purchase/site/receipt metadata, review and building-photo snapshots | Private.                                                  |
| `warranty-history-access.json` | Aggregated successful history lookups by registration and hashed session identifier             | Private; hashes are not login credentials.                |
| `warranty-uploads.json`        | Pending receipt metadata tied to scoped warranty sessions                                       | Private.                                                  |
| `warranty-site-uploads.json`   | Pending building-photo metadata tied to scoped warranty sessions                                | Private.                                                  |
| `uploads/`                     | Uploaded catalogue images, gallery videos, shade PDFs and document/terms PDFs                                   | Public through `/uploads/` after validation.              |
| `warranty-receipts/`           | Purchase receipt binaries                                                                       | Private authorized endpoints only.                        |
| `warranty-site-photos/`        | Building/application photo binaries                                                             | Private authorized endpoints only.                        |

Individual JSON writes use restricted temporary files, flush and atomic rename. That protects an individual file from partial writes; it is not a database transaction across files and does not coordinate multiple application processes.

| Upload type                     | Individual limit                       | Additional rule                                                                     |
| ------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------- |
| Public catalogue image          | 25 MiB                                 | JPEG, PNG or WebP with server signature checks.                                     |
| Public shade/document/terms PDF | 5 MiB                                  | PDF checked by the backend. Published document cards need 1–5 existing attachments. |
| Warranty purchase receipt       | 5 MiB                                  | PDF, JPEG, PNG or WebP; private and session-bound.                                  |
| Warranty building photo         | 5 MiB each                             | JPEG, PNG or WebP; up to five attached photos.                                      |
| Painter home-photo input        | 20 MiB / 40 megapixels before resizing | Browser-local; working image's longest side is capped at 1,200 pixels.              |

These are distinct budgets/limits. Full upload storage refuses additional uploads instead of deleting existing customer files.

### Back up, move and restore

1. Preserve the **entire matching data directory**, including all JSON, public uploads and private attachment folders. Code/Git history is not a content backup.
2. Use a consistent disk snapshot or pause application writes while taking a file-level copy. Store backups privately outside the running disk.
3. To move environments, stop writes/service, restore the matching directory at the destination, set `CONTENT_DATA_DIR`, and make it readable/writable by that service user.
4. Deploy the application/required assets and restart. Old sessions expire because sessions are process memory.
5. Verify saved catalogue content, admin access, enquiries, registrations, receipt/site-photo downloads and decision-PDF generation.

A new empty data root produces seeds; changing the path alone does not recover old content. If moving to SQL in the future, preserve the binary files too: SQL URL/key columns do not contain the image/PDF bytes.

## 10. Routes and API responsibilities

`GET /product/:id` serves the latest public product HTML directly; missing products return a branded HTTP 404. Admin-only `GET /api/admin/products/:id/qr`, `/qr.png` and `/qr.svg` return the permanent URL and on-demand QR exports. The existing `products.id` identifies each destination; no additional SQL table is needed.

| Route / route group                                                                  | Purpose / access                                                                                           |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `/`                                                                                  | Browser application entry and public presentation.                                                         |
| `/attached-page`                                                                     | Public preserved HTML adapted to saved CMS content. Aliases include `/areva-html` and `/attached-version`. |
| `/admin`                                                                             | Admin UI; API calls require a live admin session.                                                          |
| `/warranty`                                                                          | Public warranty/demo-phone entry, registration and reference-protected history.                            |
| `GET /api/health`                                                                    | Readiness and safe catalogue counts.                                                                       |
| `GET /api/content`                                                                   | Public CMS snapshot; private users/history are excluded and documents are filtered by publication.         |
| `GET /api/products`, `/api/products/:id`                                             | Catalogue reads and filtering.                                                                             |
| `GET /api/shades`, `/api/dealers`                                                    | Saved shade/family and dealer searches.                                                                    |
| `POST /api/reviews` | Submit for moderation with up to four attachments and 20 MiB total input. |
| `GET /api/reviews/media/:file` | Serve an attachment only while its review is approved. |
| `GET /api/admin/reviews`, `/api/admin/reviews/count`, `/api/admin/reviews/media/:file` | Private queue, pending count and media preview. |
| `PATCH /api/admin/reviews/:id` | Check the expected status, record the decision and confirm publication permissions where required. |
| `POST /api/calculator/estimate`                                                      | Validated product/quantity estimate; rates are not a configured selling-price backend.                     |
| `POST /api/enquiries`                                                                | Validated enquiry persistence; enquiry reads require admin.                                                |
| `/api/admin/login`, `/api/admin/logout`, `/api/admin/session`, `/api/admin/activity` | Admin sign-in/out, session state and inactivity handling.                                                  |
| `GET/PUT /api/admin/content`                                                         | Authorized full-content CMS reads/saves with revision-conflict checks.                                     |
| `/api/admin/upload`, `/api/admin/pdf-upload`                                         | Authorized public-media uploads.                                                                           |
| `/api/admin/history`                                                                 | Private activity history and filtering.                                                                    |
| `/api/admin/users`, `/api/auth/*`                                                    | Created account administration and role-scoped account authentication.                                     |
| `/api/warranty/options`, `/otp/request`, `/otp/verify`                               | Public form metadata and demo challenge exchange, under the `/api/warranty` prefix.                        |
| `/api/warranty/registrations`                                                        | Session-authorized, validated submissions.                                                                 |
| `/api/warranty/registrations/history`                                                | POSTed complete references checked against the session's immutable login phone.                            |
| `/api/warranty/registrations/report.pdf`                                             | Approved-customer PDF lookup, requiring session + complete reference.                                      |
| `/api/warranty/site-photos/*`, `/api/warranty/receipt`                               | Private session-bound uploads/reads; exact methods and IDs are in `src/server/`.                           |
| `/api/admin/warranties/*`                                                            | Authorized search, review, final-decision PDF and private receipt/site-photo retrieval.                    |
| `/api/project/*`                                                                     | Admin-only project/source packaging information/downloads.                                                 |
| `/uploads/*`                                                                         | Validated public media; private customer files are not mounted here.                                       |

The API code is authoritative for exact payloads, HTTP methods and limits. Wrong/unknown `/api` paths return JSON errors rather than the SPA document. Static frontend rewrites cannot implement these endpoints.

## 11. SQL setup, upgrades and runtime integration

### What is included

| File                                                                 | Use                                                                                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [database/schema.sql](database/schema.sql)                           | Canonical complete fresh schema; apply once to a new empty PostgreSQL application database/schema.                 |
| [database/seed-categories.sql](database/seed-categories.sql)         | Nine category definitions. It does not import products, dealers, shades or customer records.                      |
| [database/supabase-setup.sql](database/supabase-setup.sql)           | Generated one-time Supabase `areva` schema setup: complete schema + category seed + isolation/permission handling. |
| [database/migrations/](database/migrations/)                         | Manual, ordered upgrades for installations of earlier proposals.                                                   |
| [database/review-checks.sql](database/review-checks.sql)             | Read-only owner inspection for an existing installation.                                                           |
| [scripts/prepare_supabase_sql.cjs](scripts/prepare_supabase_sql.cjs) | Regenerates/compares the combined setup; never connects to a database.                                             |

### Fresh PostgreSQL

Use an authorized database owner and a new empty application database. Set a private CLI connection string outside Git/chat. These commands use `DATABASE_URL` only for **psql**, not the running application:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/seed-categories.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/review-checks.sql
```

In PowerShell, use `psql "$env:DATABASE_URL" ...`. The canonical unqualified DDL normally targets `public` on a fresh standalone PostgreSQL connection. Inspect the selected database/role/search path before applying it; do not run fresh setup on an existing installation. Each setup/upgrade file uses a transaction, and `ON_ERROR_STOP` prevents continuing after an error.

### Fresh Supabase

1. Select the intended Supabase project and sign in with SQL/database-management access.
2. Inspect existing application tables/schemas first. Use an empty `areva` setup; preserve existing `public`, `auth` and `storage` data.
3. Execute **only** `database/supabase-setup.sql`, once, as an authorized database owner (normally `postgres`). It creates the `areva` schema and includes categories.
4. Its final verification should show **26 tables, 9 categories and 26 RLS-enabled tables**. Select `areva` in Table Editor.
5. Do not also apply the fresh `schema.sql`, seed or historical migrations in this flow.

The wrapper deliberately stops if `areva` already exists or application table names are found in `public`. Inspect/migrate the existing installation instead of dropping schemas or creating competing copies. A Supabase project URL/anon key is not a database-owner credential; a Supabase Auth user is not an Areva website admin. See [Supabase setup details](docs/supabase-setup.md).

### Existing installations: numbered migrations

Track which upgrades have already been applied. There is no automatic migration runner/version table; table count alone is not a reliable migration version because many upgrades add fields/checks rather than tables. Back up first, inspect the current schema, then apply only missing files in order as the owner.

| Migration                                   | Purpose                                                                                                | Tables after the historical chain |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `001-users-and-activity.sql`                | Created users, shared login identifiers and activity history.                                          | 18                                |
| `002-shade-families-and-tones.sql`          | Shade/card family and tone metadata.                                                                   | 18                                |
| `003-gallery-reviews.sql`                   | Customer-review cards and related activity sections.                                                   | 19                                |
| `004-product-display-details.sql`           | Coverage/dilution/bases/packing/warranty display fields.                                               | 19                                |
| `005-private-access-guardrails.sql`         | Trigger namespace and direct-access restrictions.                                                      | 19                                |
| `006-warranty-registrations.sql`            | Private registration/receipt snapshots and initial constraints.                                        | 20                                |
| `007-warranty-review-and-filters.sql`       | Review metadata, manual approval and filter indexes.                                                   | 20                                |
| `008-final-warranty-decisions.sql`          | Locks final review changes with a trigger.                                                             | 20                                |
| `009-certifications-and-documents.sql`      | Document cards, attachments and product links.                                                         | 23                                |
| `010-gallery-project-categories.sql`        | Project categories and category/date index.                                                            | 23                                |
| `011-warranty-login-mobile.sql`             | Separate captured login phone; compatible legacy backfill.                                             | 23                                |
| `012-contact-and-review-integrity.sql`      | Contact digit/format and decision/reviewer requirements; conflicting legacy rows stop the transaction. | 23                                |
| `013-building-photos-and-product-terms.sql` | Private building-photo JSON validation and document category applicability.                            | 23                                |
| `014-customer-warranty-history.sql`         | Private successful-lookup aggregates and login-phone history index.                                    | 24                                |
| `015-length-width-area.sql` | Convert old wall-based products to area calculations and preserve floor products. | 24 |
| `016-catalogue-and-customer-reviews.sql` | Add Special Products, product PDFs, shade metadata, private customer reviews and media. Leave legacy testimonials separate. | 26 |

The migration chain starts from the older 15-table proposal and is regression-tested against the fresh schema in both `public` and `areva`. Fresh setup already includes the final result of all sixteen migrations. Migrations reject ambiguous installations; inspect conflicts rather than silently rewriting or discarding records.

For optional read-only inspection of an installed database:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/review-checks.sql
```

The review script chooses the existing `public` or `areva` installation using `site_state` and rejects an ambiguous pair. It checks RLS/table counts, private-role grants, constraint validation and data-quality counts. `published_document_without_attachment` and future-dated purchase counts are review findings; not every application rule is a table CHECK.

### Connecting SQL to the application: work still required

The repository has no runtime SQL driver/repository adapter, no automatic JSON import and no automatic Supabase Storage integration. A future cutover requires:

1. A verified target, backup and permission model for a dedicated server database role.
2. Parameterized SQL adapters replacing content/account/history/enquiry/warranty JSON readers and writers.
3. Transactions for full-content revision checks, child-row updates, audit events, user identifiers, submissions and final reviews.
4. Import of existing JSON with stable IDs, ordered arrays, snapshots, normalized logins, compatible scrypt hashes/salts and review/history data. Import catalogue parents before dependent child rows.
5. Public/private file migration or continued file storage; preserve URL/key mappings and authorization.
6. A design for sessions, challenges, temporary uploads and rate-limit state before adding replicas.
7. Backup/restore and production cutover tests, then an explicit deployment selecting that adapter.

The SQL category seed is not an import of the current site. Browser database keys must not replace the backend's authorization boundary.

## 12. SQL table inventory and relationships

The prepared schema has **26 application tables**. All are private at the database API-role level, even tables whose selected content is later published through Express.

| Table                                                           | What it is used for                                     | Current JSON/source counterpart                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`categories`](#table-categories)                               | Product catalogue categories.                           | Committed `CATEGORIES` metadata; referenced by `content.json` product/category fields.             |
| [`products`](#table-products)                                   | Product identity, calculations and technical details.   | `content.json` → `products`; shared frontend product types and admin technical fields.             |
| [`product_pack_sizes`](#table-product-pack-sizes)               | Numeric product pack sizes.                             | Each product's `availableSizes` array in `content.json`.                                           |
| [`product_surfaces`](#table-product-surfaces)                   | Recommended application surfaces.                       | `products[].specs.recommendedSurfaces` in `content.json`.                                          |
| [`dealers`](#table-dealers)                                     | Authorised dealer directory.                            | `content.json` → `dealers`.                                                                        |
| [`dealer_badges`](#table-dealer-badges)                         | Dealer labels.                                          | `dealers[].badges` in `content.json`.                                                              |
| [`landing_images`](#table-landing-images)                       | Homepage/landing slides.                                | `content.json` → `landingImages`.                                                                  |
| [`colours`](#table-colours)                                     | Published colour palette.                               | `content.json` → `colours`; admin import/manual entry; public palette/filtering.                   |
| [`colour_pairings`](#table-colour-pairings)                     | Suggested complementary shades.                         | `colours[].goesWellWith` in `content.json`.                                                        |
| [`shade_cards`](#table-shade-cards)                             | Downloadable shade PDFs.                                | `content.json` → `shadeCards`; files under public `uploads/`.                                      |
| [`gallery_projects`](#table-gallery-projects)                   | Project album cards.                                    | `content.json` → `galleryProjects`.                                                                |
| [`gallery_photos`](#table-gallery-photos)                       | Media within a project.                                | `galleryProjects[].photos` in `content.json`.                                                      |
| [`gallery_ads`](#table-gallery-ads)                             | Ads and campaign cards.                                 | `content.json` → `galleryAds`.                                                                     |
| [`gallery_reviews`](#table-gallery-reviews)                     | Private legacy testimonials.                               | `content.json` → `galleryReviews`.                                                                 |
| [`certifications`](#table-certifications)                       | Certifications, technical documents and warranty terms. | `content.json` → `certifications`; document management and product warranty-terms upload fields.   |
| [`certification_attachments`](#table-certification-attachments) | PDFs belonging to document cards.                       | `certifications[].attachments` in `content.json`; actual PDFs in public `uploads/`.                |
| [`certification_products`](#table-certification-products)       | Document-to-product links.                              | `certifications[].productIds` in `content.json`.                                                   |
| [`site_state`](#table-site-state)                               | Whole-site revision and history start.                  | `content.json` → `revision` and private admin-history start metadata.                              |
| [`enquiries`](#table-enquiries)                                 | Private customer enquiries.                             | Private `enquiries.json`.                                                                          |
| [`users`](#table-users)                                         | Created website accounts.                               | Private `users` array inside `content.json`.                                                       |
| [`user_login_identifiers`](#table-user-login-identifiers)       | Unique username/email namespace.                        | Uniqueness checks over the private created-account array; future SQL mirror maintained by trigger. |
| [`activity_events`](#table-activity-events)                     | Private administration audit trail.                     | Private `adminHistory.events` inside `content.json`.                                               |
| [`warranty_registrations`](#table-warranty-registrations)       | Private purchase registration and final review.         | Private `warranties.json`; receipt/site-photo binaries remain outside public roots.                |
| [`warranty_history_access`](#table-warranty-history-access)     | Private successful-history lookup aggregates.           | Private `warranty-history-access.json`.                                                            |
| [`customer_reviews`](#table-customer-reviews) | Customer submissions and moderation. | Private `customer-reviews.json`. |
| [`customer_review_media`](#table-customer-review-media) | Ordered media keys. | Review media arrays and private `review-media/`. |

### Main relationships

```mermaid
erDiagram
    customer_reviews ||--o{ customer_review_media : contains
    categories ||--o{ products : groups
    products ||--o{ product_pack_sizes : has
    products ||--o{ product_surfaces : recommends
    dealers ||--o{ dealer_badges : shows
    colours ||--o{ colour_pairings : suggests
    gallery_projects ||--o{ gallery_photos : contains
    certifications ||--o{ certification_attachments : downloads
    certifications ||--o{ certification_products : applies
    products ||--o{ certification_products : links
    users ||--o{ user_login_identifiers : identifies
    products o|--o{ enquiries : optional_product
    colours o|--o{ enquiries : optional_shade
    dealers o|--o{ enquiries : optional_assignment
    products o|--o{ warranty_registrations : optional_product
    dealers o|--o{ warranty_registrations : optional_dealer
    warranty_registrations ||--o{ warranty_history_access : audits
```

`site_state` and `activity_events` intentionally have no live entity/actor foreign keys. Landing images, shade-card PDFs, campaigns and legacy testimonials are independently ordered content. Certification category applicability is an array, while product applicability uses a link table. Warranty category/product/dealer display names are historical snapshots.

## 13. Complete SQL table and column reference

This section lists **all 246 columns across all 26 tables**, derived from the rechecked canonical schema. Types/defaults/nullability below are SQL definitions, not a statement that the live JSON-backed app writes these tables. Snake-case SQL names need explicit mapping from the application's camel-case JSON objects.

`Required = yes` means `NOT NULL` (including primary keys). An SQL default is used only when the column is omitted; supplying NULL does not invoke it. Record IDs are supplied by the application/import; `activity_events.event_sequence` is a separate generated ordering value, while that table's `id` is still application-supplied. The exact CHECK expressions and index definitions are in [schema.sql](database/schema.sql).

<a id="table-categories"></a>

### 1. `categories` — Product catalogue categories

Defines the catalogue/navigation groups and the parent category of each product. The seed contains interior, exterior, waterproofing, tile-adhesives, sealants, putty-primers, textures, chemicals and special-products.

**Current counterpart:** Committed `CATEGORIES` metadata; referenced by `content.json` product/category fields.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column         | SQL type       | Required | SQL default | Purpose                                                                                 |
| -------------- | -------------- | -------- | ----------- | --------------------------------------------------------------------------------------- |
| `id`           | `varchar(100)` | yes      | —           | Stable identifier supplied by the application/import; see the type and table key below. |
| `name`         | `varchar(100)` | yes      | —           | Display name.                                                                           |
| `icon`         | `text`         | yes      | `''::text`  | Category icon identifier/text.                                                          |
| `description`  | `text`         | yes      | `''::text`  | Public description text.                                                                |
| `accent_color` | `varchar(7)`   | yes      | —           | Six-digit HEX accent colour for the category.                                           |
| `position`     | `integer`      | yes      | `0`         | Display order. Non-negative; any table-specific upper bound is noted below.             |

**Rules and usage:** `accent_color` must match `#RRGGBB`. Products reference a category with `ON DELETE RESTRICT`. The current UI and document-category validation use the nine committed IDs.

<a id="table-products"></a>

### 2. `products` — Product identity, calculations and technical details

Stores a product card, its calculation configuration and technical/warranty display fields. Pack-size and recommended-surface lists are normalized into child tables.

**Current counterpart:** `content.json` → `products`; shared frontend product types and admin technical fields.

**Keys and relationships:**

- `FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT`
- `PRIMARY KEY (id)`

| Column                    | SQL type         | Required | SQL default                 | Purpose                                                                                 |
| ------------------------- | ---------------- | -------- | --------------------------- | --------------------------------------------------------------------------------------- |
| `id`                      | `varchar(100)`   | yes      | —                           | Stable identifier supplied by the application/import; see the type and table key below. |
| `category_id`             | `varchar(100)`   | yes      | —                           | Required FK to `categories.id`.                                                         |
| `name`                    | `varchar(150)`   | yes      | —                           | Display name.                                                                           |
| `tagline`                 | `varchar(500)`   | yes      | `''::character varying`     | Short public product summary.                                                           |
| `description`             | `text`           | yes      | —                           | Public description text.                                                                |
| `image_url`               | `text`           | yes      | —                           | Public image URL/path; image bytes are stored separately.                               |
| `coverage_sq_ft_per_unit` | `numeric`        | yes      | `0`                         | Numeric coverage in square feet per configured unit; 0 means not configured.            |
| `coverage_unit`           | `varchar(2)`     | yes      | `'L'::character varying`    | Unit for coverage/quantity: `L` or `kg`.                                                |
| `calculation_basis`       | `varchar(5)`     | yes      | `'area'::character varying` | Length × width for all products. `floor` fixes coats at one.                                                          |
| `recommended_coats`       | `smallint`       | yes      | `2`                         | Recommended coat count, 1–10.                                                           |
| `sheen`                   | `varchar(100)`   | yes      | —                           | Finish/sheen description, required.                                                     |
| `voc_level`               | `varchar(30)`    | yes      | —                           | One of `Zero VOC (<5g/L)`, `Low VOC (<30g/L)`, `Standard`.                              |
| `washability`             | `varchar(30)`    | yes      | —                           | One of `Class 1 (Scrubbable)`, `High Washable`, `Wipeable`, `Specialist`.               |
| `tintable`                | `boolean`        | yes      | `false`                     | Whether the product supports tinting.                                                   |
| `featured`                | `boolean`        | yes      | `false`                     | Whether the product is featured.                                                        |
| `drying_time`             | `text`           | yes      | `''::text`                  | Drying-time display text.                                                               |
| `recoat_time`             | `text`           | yes      | `''::text`                  | Recoat-time display text.                                                               |
| `thinned_with`            | `text`           | yes      | `''::text`                  | Thinner/cleaning medium display text.                                                   |
| `warranty_years`          | `numeric`        | yes      | `0`                         | Numeric advertised duration, 0–100; 0 means no duration configured.                     |
| `coverage_text`           | `varchar(300)`   | yes      | `''::character varying`     | Curated coverage text shown on product details.                                         |
| `dilution`                | `varchar(300)`   | yes      | `''::character varying`     | Curated dilution guidance.                                                              |
| `bases`                   | `varchar(100)[]` | yes      | `'{}'::character varying[]` | Ordered display base names; at most 30 non-null entries.                                |
| `packing`                 | `varchar(100)[]` | yes      | `'{}'::character varying[]` | Ordered display packing labels; at most 20 non-null entries.                            |
| `warranty_label`          | `varchar(100)`   | yes      | `''::character varying`     | Curated performance-warranty label.                                                     |
| `surface_preparation`     | `text`           | yes      | `''::text`                  | Surface preparation guidance.                                                           |
| `application_method`      | `text`           | yes      | `''::text`                  | Application-method guidance.                                                            |
| `spec_sheet_url` | `text` | no | — | Optional product specification PDF under `/uploads/` with a UUID filename. |
| `position`                | `integer`        | yes      | `0`                         | Display order. Non-negative; any table-specific upper bound is noted below.             |
| `created_at`              | `timestamptz`    | yes      | `now()`                     | Creation timestamp; the SQL default supplies the initial value.                         |
| `updated_at`              | `timestamptz`    | yes      | `now()`                     | Last-change timestamp. Future SQL writers must explicitly update it on change.          |

**Rules and usage:** Coverage is bounded 0–10,000 and is distinct from display `coverage_text`. The current JSON name `coverageSqFtPerLiter` is retained for compatibility even when the unit is kg; a future adapter must map it correctly. Terms PDF links use `certifications` and its applicability links, not a separate product-terms table. Product list order is indexed by category/position.

<a id="table-product-pack-sizes"></a>

### 3. `product_pack_sizes` — Numeric product pack sizes

Stores ordered numeric pack sizes used by product quantity calculations, independently of free-text packing labels.

**Current counterpart:** Each product's `availableSizes` array in `content.json`.

**Keys and relationships:**

- `PRIMARY KEY (product_id, "position")`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`

| Column       | SQL type       | Required | SQL default | Purpose                                                       |
| ------------ | -------------- | -------- | ----------- | ------------------------------------------------------------- |
| `product_id` | `varchar(100)` | yes      | —           | Owning product FK.                                            |
| `position`   | `smallint`     | yes      | —           | Pack-array index, 0–19.                                       |
| `size`       | `numeric`      | yes      | —           | Positive numeric pack size, greater than 0 and at most 1,000. |

**Rules and usage:** At most 20 positions per product are possible. The composite key preserves order. Deleting a product cascades to its pack rows.

<a id="table-product-surfaces"></a>

### 4. `product_surfaces` — Recommended application surfaces

Stores the ordered list of recommended surfaces for each product.

**Current counterpart:** `products[].specs.recommendedSurfaces` in `content.json`.

**Keys and relationships:**

- `PRIMARY KEY (product_id, "position")`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`

| Column         | SQL type       | Required | SQL default | Purpose                    |
| -------------- | -------------- | -------- | ----------- | -------------------------- |
| `product_id`   | `varchar(100)` | yes      | —           | Owning product FK.         |
| `position`     | `smallint`     | yes      | —           | Surface-array index, 0–29. |
| `surface_name` | `varchar(200)` | yes      | —           | Recommended surface name.  |

**Rules and usage:** At most 30 positions per product. Rows are removed when the product is deleted.

<a id="table-dealers"></a>

### 5. `dealers` — Authorised dealer directory

Stores public dealer contact/location details used by dealer search, enquiry assignment and warranty dealer selection.

**Current counterpart:** `content.json` → `dealers`.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column       | SQL type       | Required | SQL default | Purpose                                                                                 |
| ------------ | -------------- | -------- | ----------- | --------------------------------------------------------------------------------------- |
| `id`         | `varchar(100)` | yes      | —           | Stable identifier supplied by the application/import; see the type and table key below. |
| `name`       | `varchar(500)` | yes      | —           | Display name.                                                                           |
| `phone`      | `varchar(25)`  | yes      | —           | Public phone; permitted format plus 7–15 actual digits.                                 |
| `address`    | `varchar(500)` | yes      | —           | Public dealer address.                                                                  |
| `city`       | `varchar(500)` | yes      | —           | Public city.                                                                            |
| `state`      | `varchar(500)` | yes      | —           | Public state.                                                                           |
| `pin_code`   | `varchar(6)`   | yes      | —           | Six-digit Indian PIN code.                                                              |
| `position`   | `integer`      | yes      | `0`         | Display order. Non-negative; any table-specific upper bound is noted below.             |
| `created_at` | `timestamptz`  | yes      | `now()`     | Creation timestamp; the SQL default supplies the initial value.                         |
| `updated_at` | `timestamptz`  | yes      | `now()`     | Last-change timestamp. Future SQL writers must explicitly update it on change.          |

**Rules and usage:** Required contact/location fields are nonblank. Phone allows a leading +, digits, spaces, parentheses and hyphens; the separate digit-count check rejects punctuation-only values. Lowercase city and PIN lookups are indexed.

<a id="table-dealer-badges"></a>

### 6. `dealer_badges` — Dealer labels

Stores ordered public badges/labels belonging to a dealer.

**Current counterpart:** `dealers[].badges` in `content.json`.

**Keys and relationships:**

- `FOREIGN KEY (dealer_id) REFERENCES dealers(id) ON DELETE CASCADE`
- `PRIMARY KEY (dealer_id, "position")`

| Column      | SQL type       | Required | SQL default | Purpose                 |
| ----------- | -------------- | -------- | ----------- | ----------------------- |
| `dealer_id` | `varchar(100)` | yes      | —           | Owning dealer FK.       |
| `position`  | `smallint`     | yes      | —           | Badge-array index, 0–9. |
| `badge`     | `varchar(100)` | yes      | —           | Badge text.             |

**Rules and usage:** At most ten ordered badges per dealer; deleting the dealer removes its badge rows.

<a id="table-landing-images"></a>

### 7. `landing_images` — Homepage/landing slides

Stores the ordered CMS image slides with optional captions and recommended-product text.

**Current counterpart:** `content.json` → `landingImages`.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column                     | SQL type       | Required | SQL default             | Purpose                                                                                 |
| -------------------------- | -------------- | -------- | ----------------------- | --------------------------------------------------------------------------------------- |
| `id`                       | `varchar(100)` | yes      | —                       | Stable identifier supplied by the application/import; see the type and table key below. |
| `image_url`                | `text`         | yes      | —                       | Public image URL/path; image bytes are stored separately.                               |
| `label`                    | `varchar(150)` | yes      | `''::character varying` | Display label/caption.                                                                  |
| `subtitle`                 | `varchar(150)` | yes      | `''::character varying` | Secondary slide text / room-type description.                                           |
| `recommended_product_text` | `varchar(200)` | yes      | `''::character varying` | Free-text product recommendation; not a product FK.                                     |
| `position`                 | `integer`      | yes      | `0`                     | Display order. Non-negative; any table-specific upper bound is noted below.             |

**Rules and usage:** The image reference is required. Other labels may be empty. Changing/deleting metadata does not itself delete a public image file.

<a id="table-colours"></a>

### 8. `colours` — Published colour palette

Stores each shade's name, code, exact HEX value, explicit family and tone tags.

**Current counterpart:** `content.json` → `colours`; admin import/manual entry; public palette/filtering.

**Keys and relationships:**

- `PRIMARY KEY (code)`

| Column     | SQL type       | Required | SQL default    | Purpose                                                                                 |
| ---------- | -------------- | -------- | -------------- | --------------------------------------------------------------------------------------- |
| `code`     | `varchar(40)`  | yes      | —              | Shade identity. A normalized case-insensitive unique index also protects trimmed codes. |
| `printed_code` | `varchar(40)` | no | — | Original printed code when the selection key differs. |
| `published` | `boolean` | yes | `true` | Include this shade in the public palette. |
| `name`     | `varchar(150)` | yes      | —              | Display name.                                                                           |
| `hex`      | `varchar(7)`   | yes      | —              | Exact saved `#RRGGBB` value.                                                            |
| `family`   | `varchar(30)`  | yes      | —              | Explicit family metadata: 19 supported families plus five accepted legacy family names.   |
| `tones`    | `text[]`       | yes      | `'{}'::text[]` | Array of supported tone tags: Cool, Dark, Light, Pastel, Vibrant, Warm.                 |
| `position` | `integer`      | yes      | `0`            | Display order. Non-negative; any table-specific upper bound is noted below.             |

**Rules and usage:** The [family list](src/data/shadeFamilies.ts) defines 19 supported families. SQL also accepts five older colour families for import. HEX is validated; tones contain at most six allowed non-null values. The unique `upper(btrim(code))` index prevents codes differing only by case/outer spaces. Names are indexed for search. Family tags, not RGB guessing, drive current public filters.

<a id="table-colour-pairings"></a>

### 9. `colour_pairings` — Suggested complementary shades

Stores ordered complementary HEX values for a shade. A pairing can be a HEX value without being another saved colour code.

**Current counterpart:** `colours[].goesWellWith` in `content.json`.

**Keys and relationships:**

- `FOREIGN KEY (colour_code) REFERENCES colours(code) ON DELETE CASCADE`
- `PRIMARY KEY (colour_code, "position")`

| Column         | SQL type      | Required | SQL default | Purpose                                                                      |
| -------------- | ------------- | -------- | ----------- | ---------------------------------------------------------------------------- |
| `colour_code`  | `varchar(40)` | yes      | —           | Owning colour-code FK.                                                       |
| `position`     | `smallint`    | yes      | —           | Pairing-array index, 0–19.                                                   |
| `matching_hex` | `varchar(7)`  | yes      | —           | Suggested complementary `#RRGGBB`; intentionally not a FK to another colour. |

**Rules and usage:** Deleting a shade cascades to its pairing rows. Up to 20 positions per shade are available.

<a id="table-shade-cards"></a>

### 10. `shade_cards` — Downloadable shade PDFs

Stores public shade-card PDF references and their family/tone filter tags.

**Current counterpart:** `content.json` → `shadeCards`; files under public `uploads/`.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column     | SQL type       | Required | SQL default                       | Purpose                                                                                 |
| ---------- | -------------- | -------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| `id`       | `varchar(100)` | yes      | —                                 | Stable identifier supplied by the application/import; see the type and table key below. |
| `title`    | `varchar(150)` | yes      | —                                 | Public PDF/card heading.                                                                |
| `pdf_url`  | `text`         | yes      | —                                 | Public PDF URL/path; PDF bytes are stored separately.                                   |
| `family`   | `varchar(30)`  | yes      | `'All Shades'::character varying` | `All Shades` or one of the 19 supported shade families.                                  |
| `tones`    | `text[]`       | yes      | `'{}'::text[]`                    | Up to six supported, non-null tone tags.                                                |
| `position` | `integer`      | yes      | `0`                               | Display order. Non-negative; any table-specific upper bound is noted below.             |

**Rules and usage:** PDF URL/title are required. Family/tone metadata is stored independently of the individual `colours` rows; a PDF upload does not create accurate HEX values without parsed/entered shade data.

<a id="table-gallery-projects"></a>

### 11. `gallery_projects` — Project album cards

Stores a categorized project card, description, location and stable timestamps.

**Current counterpart:** `content.json` → `galleryProjects`.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column        | SQL type       | Required | SQL default                  | Purpose                                                                                 |
| ------------- | -------------- | -------- | ---------------------------- | --------------------------------------------------------------------------------------- |
| `id`          | `varchar(100)` | yes      | —                            | Stable identifier supplied by the application/import; see the type and table key below. |
| `category`    | `varchar(20)`  | yes      | `'other'::character varying` | One of interior, exterior, textures, waterproofing, commercial, other.                  |
| `title`       | `varchar(150)` | yes      | —                            | Project-card heading.                                                                   |
| `location`    | `varchar(200)` | yes      | `''::character varying`      | Project location text.                                                                  |
| `description` | `text`         | yes      | `''::text`                   | Public description text.                                                                |
| `position`    | `integer`      | yes      | `0`                          | Display order. Non-negative; any table-specific upper bound is noted below.             |
| `created_at`  | `timestamptz`  | yes      | `now()`                      | Creation timestamp; the SQL default supplies the initial value.                         |
| `updated_at`  | `timestamptz`  | yes      | `now()`                      | Last-change timestamp. Future SQL writers must explicitly update it on change.          |

**Rules and usage:** Category defaults to `other` for legacy compatibility. Latest/category/latest-and-position access paths are indexed. Project photos are child rows in `gallery_photos`.

<a id="table-gallery-photos"></a>

### 12. `gallery_photos` — Media within a project

Stores the ordered photos, videos and captions belonging to a project album.

**Current counterpart:** `galleryProjects[].photos` in `content.json`.

**Keys and relationships:**

- `PRIMARY KEY (project_id, id)`
- `FOREIGN KEY (project_id) REFERENCES gallery_projects(id) ON DELETE CASCADE`
- `UNIQUE (project_id, "position")`

| Column       | SQL type       | Required | SQL default             | Purpose                                                      |
| ------------ | -------------- | -------- | ----------------------- | ------------------------------------------------------------ |
| `id`         | `varchar(100)` | yes      | —                       | Photo identifier, scoped by the project in the composite PK. |
| `project_id` | `varchar(100)` | yes      | —                       | Owning project FK.                                           |
| `image_url`  | `text`         | yes      | —                       | Public image or video URL. Store the binary separately. |
| `caption`    | `varchar(300)` | yes      | `''::character varying` | Optional photo caption.                                      |
| `position`   | `smallint`     | yes      | —                       | Album position, 0–19; unique within the project.             |

**Rules and usage:** The composite PK is `(project_id, id)` and `(project_id, position)` is also unique. Deleting a project removes its photo metadata; it does not remove the image binary from public storage.

<a id="table-gallery-ads"></a>

### 13. `gallery_ads` — Ads and campaign cards

Stores digital/social campaign cards with an optional image, video or external destination.

**Current counterpart:** `content.json` → `galleryAds`.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column        | SQL type        | Required | SQL default             | Purpose                                                                                 |
| ------------- | --------------- | -------- | ----------------------- | --------------------------------------------------------------------------------------- |
| `id`          | `varchar(100)`  | yes      | —                       | Stable identifier supplied by the application/import; see the type and table key below. |
| `title`       | `varchar(150)`  | yes      | —                       | Campaign-card heading.                                                                  |
| `channel`     | `varchar(7)`    | yes      | —                       | Campaign channel: `digital` or `social`.                                                |
| `image_url`   | `text`          | yes      | `''::text`              | Public image or video URL. Store the binary separately. |
| `description` | `varchar(2000)` | yes      | `''::character varying` | Public description text.                                                                |
| `link_url`    | `text`          | yes      | `''::text`              | Optional external HTTPS destination.                                                    |
| `position`    | `integer`       | yes      | `0`                     | Display order. Non-negative; any table-specific upper bound is noted below.             |
| `created_at`  | `timestamptz`   | yes      | `now()`                 | Creation timestamp; the SQL default supplies the initial value.                         |
| `updated_at`  | `timestamptz`   | yes      | `now()`                 | Last-change timestamp. Future SQL writers must explicitly update it on change.          |

**Rules and usage:** At least an image or a destination is required. SQL checks an HTTPS prefix when a link is present; the application performs URL validation too. Channel/latest order is indexed.

<a id="table-gallery-reviews"></a>

### 14. `gallery_reviews` — Private legacy testimonials

Retains older CMS testimonials. Never infer customer consent or approval from a legacy entry. See [customer_reviews](#table-customer-reviews) for current submissions.

**Current counterpart:** `content.json` → `galleryReviews`.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column        | SQL type        | Required | SQL default             | Purpose                                                                                 |
| ------------- | --------------- | -------- | ----------------------- | --------------------------------------------------------------------------------------- |
| `id`          | `varchar(100)`  | yes      | —                       | Stable identifier supplied by the application/import; see the type and table key below. |
| `name`        | `varchar(150)`  | yes      | —                       | Reviewer/customer display name.                                                         |
| `detail`      | `varchar(200)`  | yes      | `''::character varying` | Optional role/location/customer-detail text.                                            |
| `review_text` | `varchar(2000)` | yes      | —                       | Required testimonial text.                                                              |
| `image_url`   | `text`          | yes      | `''::text`              | Optional portrait/public image URL.                                                     |
| `position`    | `integer`       | yes      | `0`                     | Display order. Non-negative; any table-specific upper bound is noted below.             |
| `created_at`  | `timestamptz`   | yes      | `now()`                 | Creation timestamp; the SQL default supplies the initial value.                         |
| `updated_at`  | `timestamptz`   | yes      | `now()`                 | Last-change timestamp. Future SQL writers must explicitly update it on change.          |

**Rules and usage:** Review text/name are nonblank and bounded. Latest/position ordering is indexed; this is curated CMS content rather than a public self-posting review queue.

<a id="table-certifications"></a>

### 15. `certifications` — Certifications, technical documents and warranty terms

Stores document cards, publication state, issue/validity metadata and product-type applicability. Warranty terms use `document_type=warranty`.

**Current counterpart:** `content.json` → `certifications`; document management and product warranty-terms upload fields.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column          | SQL type         | Required | SQL default                 | Purpose                                                                                 |
| --------------- | ---------------- | -------- | --------------------------- | --------------------------------------------------------------------------------------- |
| `id`            | `varchar(100)`   | yes      | —                           | Stable identifier supplied by the application/import; see the type and table key below. |
| `title`         | `varchar(150)`   | yes      | —                           | Public document-card heading.                                                           |
| `description`   | `varchar(2000)`  | yes      | —                           | Public description text.                                                                |
| `category_ids`  | `varchar(100)[]` | yes      | `'{}'::character varying[]` | Applicable product-type IDs; bounded array of the nine supported category IDs.         |
| `document_type` | `varchar(20)`    | yes      | —                           | certification, test_report, tds, sds, warranty or other.                                |
| `label`         | `varchar(80)`    | yes      | `''::character varying`     | Optional short label above the card heading.                                            |
| `issuer`        | `varchar(200)`   | yes      | `''::character varying`     | Issuing organisation.                                                                   |
| `reference`     | `varchar(100)`   | yes      | `''::character varying`     | Issuer/reference/document number.                                                       |
| `issued_on`     | `date`           | no       | —                           | Optional issue date.                                                                    |
| `valid_until`   | `date`           | no       | —                           | Optional expiry/validity date.                                                          |
| `published`     | `boolean`        | yes      | `false`                     | Whether Express may include the card in public content.                                 |
| `position`      | `integer`        | yes      | `0`                         | Display order. Non-negative; any table-specific upper bound is noted below.             |
| `created_at`    | `timestamptz`    | yes      | `now()`                     | Creation timestamp; the SQL default supplies the initial value.                         |
| `updated_at`    | `timestamptz`    | yes      | `now()`                     | Last-change timestamp. Future SQL writers must explicitly update it on change.          |

**Rules and usage:** Position is 0–99; issue/expiry dates are within 1900–2200 and correctly ordered when both exist. `category_ids` has at most nine non-null supported values and a GIN index; it is an array check, not a category FK. Product-specific applicability is normalized into `certification_products`. The backend requires 1–5 existing PDFs for published cards; a parent-table CHECK alone cannot assert child attachment existence. The review SQL detects published cards without attachments.

<a id="table-certification-attachments"></a>

### 16. `certification_attachments` — PDFs belonging to document cards

Stores the ordered public PDF attachments for a document/certification/terms card.

**Current counterpart:** `certifications[].attachments` in `content.json`; actual PDFs in public `uploads/`.

**Keys and relationships:**

- `FOREIGN KEY (certification_id) REFERENCES certifications(id) ON DELETE CASCADE`
- `UNIQUE (certification_id, "position")`
- `PRIMARY KEY (id)`

| Column             | SQL type       | Required | SQL default | Purpose                                                                                 |
| ------------------ | -------------- | -------- | ----------- | --------------------------------------------------------------------------------------- |
| `id`               | `varchar(100)` | yes      | —           | Stable identifier supplied by the application/import; see the type and table key below. |
| `certification_id` | `varchar(100)` | yes      | —           | Owning document-card FK.                                                                |
| `label`            | `varchar(150)` | yes      | —           | Download-link label.                                                                    |
| `pdf_url`          | `text`         | yes      | —           | Local `/uploads/<lowercase-UUID>.pdf` reference.                                        |
| `position`         | `integer`      | yes      | —           | Attachment position 0–4, unique within the document.                                    |

**Rules and usage:** Attachment IDs are globally unique. A document can have at most five unique positions. The SQL URL regex is supplemented by backend file-existence/signature checks. Deleting the card cascades to attachment metadata.

<a id="table-certification-products"></a>

### 17. `certification_products` — Document-to-product links

Many-to-many applicability links: a document may apply to several products, and a product may have several documents.

**Current counterpart:** `certifications[].productIds` in `content.json`.

**Keys and relationships:**

- `FOREIGN KEY (certification_id) REFERENCES certifications(id) ON DELETE CASCADE`
- `PRIMARY KEY (certification_id, product_id)`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE`

| Column             | SQL type       | Required | SQL default | Purpose                        |
| ------------------ | -------------- | -------- | ----------- | ------------------------------ |
| `certification_id` | `varchar(100)` | yes      | —           | Linked document-card FK.       |
| `product_id`       | `varchar(100)` | yes      | —           | Linked product FK.             |
| `position`         | `integer`      | yes      | `0`         | Optional link ordering, 0–199. |

**Rules and usage:** The composite PK prevents linking the same product/document twice. Both parent deletions cascade to this link row; product lookup is indexed. Category-wide terms remain in the document's category array.

<a id="table-site-state"></a>

### 18. `site_state` — Whole-site revision and history start

Stores the singleton revision used to detect stale full-content Save changes requests, plus when audit history began.

**Current counterpart:** `content.json` → `revision` and private admin-history start metadata.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column               | SQL type      | Required | SQL default | Purpose                                                                        |
| -------------------- | ------------- | -------- | ----------- | ------------------------------------------------------------------------------ |
| `id`                 | `smallint`    | yes      | —           | Singleton identifier; CHECK requires exactly the value 1.                      |
| `revision`           | `bigint`      | yes      | `0`         | Non-negative shared content revision.                                          |
| `updated_at`         | `timestamptz` | yes      | `now()`     | Last-change timestamp. Future SQL writers must explicitly update it on change. |
| `history_started_at` | `timestamptz` | no       | —           | Optional audit-history starting timestamp.                                     |

**Rules and usage:** Fresh schema inserts `(id=1, revision=0)`. Revision increments are application/transaction work; there is no automatic revision-update trigger.

<a id="table-enquiries"></a>

### 19. `enquiries` — Private customer enquiries

Stores contact requests, workflow status, optional live product/shade/dealer links and historical display snapshots.

**Current counterpart:** Private `enquiries.json`.

**Keys and relationships:**

- `FOREIGN KEY (assigned_dealer_id) REFERENCES dealers(id) ON DELETE SET NULL`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL`
- `FOREIGN KEY (shade_code) REFERENCES colours(code) ON DELETE SET NULL`

| Column                | SQL type       | Required | SQL default                    | Purpose                                                                                 |
| --------------------- | -------------- | -------- | ------------------------------ | --------------------------------------------------------------------------------------- |
| `id`                  | `varchar(100)` | yes      | —                              | Stable identifier supplied by the application/import; see the type and table key below. |
| `topic`               | `text`         | yes      | `'Request a quotation'::text`  | Enquiry subject, defaulting to Request a quotation.                                     |
| `full_name`           | `text`         | yes      | —                              | Customer name.                                                                          |
| `phone`               | `text`         | yes      | —                              | Required contact number with format and 7–15 digit checks.                              |
| `city`                | `text`         | yes      | `''::text`                     | Customer city.                                                                          |
| `product_id`          | `varchar(100)` | no       | —                              | Optional current product link; becomes NULL if the product is deleted.                  |
| `product_name`        | `text`         | yes      | `''::text`                     | Historical product-name snapshot.                                                       |
| `shade_code`          | `varchar(40)`  | no       | —                              | Optional current colour link; becomes NULL if the shade is deleted.                     |
| `shade_name`          | `text`         | yes      | `''::text`                     | Historical shade-name snapshot.                                                         |
| `message`             | `text`         | yes      | `''::text`                     | Customer message.                                                                       |
| `status`              | `varchar(20)`  | yes      | `'pending'::character varying` | pending, in_review or assigned_to_dealer.                                               |
| `assigned_dealer_id`  | `varchar(100)` | no       | —                              | Optional dealer assignment FK; becomes NULL on dealer deletion.                         |
| `assigned_depot_text` | `text`         | yes      | `''::text`                     | Historical free-text assignment/depot label.                                            |
| `created_at`          | `timestamptz`  | yes      | `now()`                        | Creation timestamp; the SQL default supplies the initial value.                         |

**Rules and usage:** Snapshot text remains when catalogue parents disappear. Creation time/status are indexed. This table contains private contact information and is never a public catalogue endpoint.

<a id="table-users"></a>

### 20. `users` — Created website accounts

Stores admin-created Admin/Customer/Architect/Builder accounts with scrypt password derivation material and revocation metadata.

**Current counterpart:** Private `users` array inside `content.json`.

**Keys and relationships:**

- `PRIMARY KEY (id)`

| Column             | SQL type       | Required | SQL default             | Purpose                                                                        |
| ------------------ | -------------- | -------- | ----------------------- | ------------------------------------------------------------------------------ |
| `id`               | `varchar(100)` | yes      | —                       | Created-account ID; the reserved environment-admin identity is prohibited.     |
| `username`         | `varchar(80)`  | yes      | —                       | Normalized lowercase login name, 3–80 permitted characters.                    |
| `email`            | `varchar(160)` | yes      | `''::character varying` | Normalized optional lowercase email; blank is allowed.                         |
| `name`             | `varchar(100)` | yes      | —                       | Account-holder display name.                                                   |
| `role`             | `varchar(9)`   | yes      | —                       | admin, customer, architect or builder.                                         |
| `active`           | `boolean`      | yes      | `true`                  | Whether sign-in/authorization is enabled.                                      |
| `password_hash`    | `varchar(128)` | yes      | —                       | 128 lowercase hexadecimal characters from the current scrypt derivation.       |
| `password_salt`    | `varchar(32)`  | yes      | —                       | 32 lowercase hexadecimal characters for the password salt.                     |
| `password_version` | `bigint`       | yes      | `1`                     | Positive revocation/version counter incremented for relevant password changes. |
| `created_at`       | `timestamptz`  | no       | `now()`                 | Creation timestamp; the SQL default supplies the initial value.                |
| `updated_at`       | `timestamptz`  | no       | `now()`                 | Last-change timestamp. Future SQL writers must explicitly update it on change. |

**Rules and usage:** The environment recovery admin is built from server configuration and is not a stored row or Supabase Auth user. The identifier trigger enforces one shared username/email namespace. Role/active access is indexed. Sessions/tokens are not stored in this table; nullable legacy account timestamps remain nullable in SQL.

<a id="table-user-login-identifiers"></a>

### 21. `user_login_identifiers` — Unique username/email namespace

Provides one normalized unique login namespace so one account's username cannot collide with another's email.

**Current counterpart:** Uniqueness checks over the private created-account array; future SQL mirror maintained by trigger.

**Keys and relationships:**

- `PRIMARY KEY (identifier)`
- `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

| Column       | SQL type       | Required | SQL default | Purpose                                                                            |
| ------------ | -------------- | -------- | ----------- | ---------------------------------------------------------------------------------- |
| `identifier` | `varchar(160)` | yes      | —           | Normalized nonblank lowercase username or email; PK supplies namespace uniqueness. |
| `user_id`    | `varchar(100)` | yes      | —           | Owning created-account FK.                                                         |

**Rules and usage:** The `users_sync_login_identifiers` trigger maintains this table after username/email insertion or change. If a user's username equals their own email, DISTINCT produces one identifier. Deleting a user cascades to its identifiers.

<a id="table-activity-events"></a>

### 22. `activity_events` — Private administration audit trail

Stores saved activity snapshots for account/content/upload operations, independently of whether the original actor/entity still exists.

**Current counterpart:** Private `adminHistory.events` inside `content.json`.

**Keys and relationships:**

- `UNIQUE (event_sequence)`
- `PRIMARY KEY (id)`

| Column           | SQL type       | Required | SQL default          | Purpose                                                                                 |
| ---------------- | -------------- | -------- | -------------------- | --------------------------------------------------------------------------------------- |
| `id`             | `varchar(100)` | yes      | —                    | Stable identifier supplied by the application/import; see the type and table key below. |
| `event_sequence` | `bigint`       | yes      | `generated identity` | Automatically generated unique positive identity sequence, used for event ordering.     |
| `occurred_at`    | `timestamptz`  | yes      | `now()`              | Event time.                                                                             |
| `actor`          | `text`         | yes      | —                    | Actor/login snapshot; intentionally not a users FK.                                     |
| `action`         | `varchar(20)`  | yes      | —                    | created, updated, deleted, reordered, uploaded, published, signed_in or signed_out.     |
| `section`        | `varchar(30)`  | yes      | —                    | Supported CMS/account section key, including certifications and uploads.                |
| `entity_id`      | `text`         | yes      | `''::text`           | Related entity ID snapshot; no live FK.                                                 |
| `label`          | `text`         | yes      | `''::text`           | Readable entity/event label.                                                            |
| `changed_fields` | `text[]`       | yes      | `ARRAY[]::text[]`    | Array of field names changed by the operation.                                          |
| `revision`       | `bigint`       | no       | —                    | Optional content revision at the event.                                                 |
| `file_url`       | `text`         | no       | —                    | Optional uploaded-file reference.                                                       |
| `bytes`          | `bigint`       | no       | —                    | Optional non-negative file size in bytes.                                               |

**Rules and usage:** Indexes support newest, section/action and entry-history lookups. Application code treats events as append-only; the SQL does not add a blanket UPDATE/DELETE-denial trigger for database owners. Identity sequences can have gaps.

<a id="table-warranty-registrations"></a>

### 23. `warranty_registrations` — Private purchase registration and final review

Stores the complete customer purchase/site/receipt snapshot, captured login phone, verification mode and review decision/history.

**Current counterpart:** Private `warranties.json`; receipt/site-photo binaries remain outside public roots.

**Keys and relationships:**

- `FOREIGN KEY (dealer_id) REFERENCES dealers(id) ON DELETE SET NULL`
- `UNIQUE (mobile, submission_id)`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL`
- `UNIQUE (receipt_file_key)`
- `UNIQUE (receipt_id)`
- `UNIQUE (reference)`

| Column               | SQL type        | Required | SQL default                           | Purpose                                                                              |
| -------------------- | --------------- | -------- | ------------------------------------- | ------------------------------------------------------------------------------------ |
| `id`                 | `uuid`          | yes      | —                                     | Registration UUID supplied by the backend/import.                                    |
| `reference`          | `varchar(100)`  | yes      | —                                     | Unique full customer registration reference.                                         |
| `submission_id`      | `uuid`          | yes      | —                                     | Client submission UUID used with mobile for idempotency.                             |
| `mobile`             | `varchar(13)`   | yes      | —                                     | Customer/contact phone in normalized +91 Indian mobile form.                         |
| `login_mobile`       | `varchar(13)`   | yes      | —                                     | Captured immutable entry/login-phone snapshot used for customer history.             |
| `verification_mode`  | `varchar(12)`   | yes      | —                                     | demo or future whatsapp verification snapshot.                                       |
| `mobile_verified`    | `boolean`       | yes      | `false`                               | Whether real verification occurred; demo rows must remain false.                     |
| `status`             | `varchar(20)`   | yes      | `'pending_review'::character varying` | pending_review, needs_information, approved or rejected.                             |
| `version`            | `integer`       | yes      | `1`                                   | Positive optimistic review version.                                                  |
| `review_notes`       | `varchar(2000)` | yes      | `''::character varying`               | Reviewer notes/reason; required for rejected or needs_information.                   |
| `reviewed_by`        | `text`          | yes      | `''::text`                            | Reviewer identity snapshot.                                                          |
| `reviewed_at`        | `timestamptz`   | no       | —                                     | Optional review timestamp, paired with reviewer identity.                            |
| `approval_confirmed` | `boolean`       | yes      | `false`                               | Explicit manual approval confirmation; allowed only for approved records.            |
| `review_history`     | `jsonb`         | yes      | `'[]'::jsonb`                         | Review-event snapshot array; SQL checks its JSON array shape.                        |
| `customer_name`      | `varchar(150)`  | yes      | —                                     | Registered customer name.                                                            |
| `email`              | `varchar(160)`  | yes      | `''::character varying`               | Optional customer email.                                                             |
| `alternate_mobile`   | `varchar(25)`   | yes      | `''::character varying`               | Optional alternate contact, validated when nonblank.                                 |
| `product_id`         | `varchar(100)`  | no       | —                                     | Optional live product FK, set NULL on deletion.                                      |
| `product_name`       | `varchar(150)`  | yes      | —                                     | Purchased-product name snapshot.                                                     |
| `category_id`        | `varchar(100)`  | yes      | —                                     | Historical product-type ID snapshot; not a live category FK.                         |
| `category_name`      | `varchar(100)`  | yes      | —                                     | Historical product-type name snapshot.                                               |
| `warranty_years`     | `numeric`       | yes      | `0`                                   | Purchased-product duration snapshot, 0–100.                                          |
| `warranty_label`     | `varchar(100)`  | yes      | `''::character varying`               | Purchased-product warranty-label snapshot.                                           |
| `purchase_date`      | `date`          | yes      | —                                     | Purchase date as a calendar date.                                                    |
| `quantity`           | `numeric`       | yes      | —                                     | Purchased positive quantity, at most 100,000.                                        |
| `pack_size`          | `varchar(100)`  | yes      | —                                     | Purchased pack label.                                                                |
| `batch_number`       | `varchar(100)`  | yes      | `''::character varying`               | Optional manufacturing/batch reference.                                              |
| `shade`              | `varchar(150)`  | yes      | `''::character varying`               | Optional purchased shade text.                                                       |
| `dealer_id`          | `varchar(100)`  | no       | —                                     | Optional live dealer FK, set NULL on deletion.                                       |
| `dealer_name`        | `varchar(200)`  | yes      | —                                     | Dealer name snapshot.                                                                |
| `dealer_phone`       | `varchar(25)`   | yes      | `''::character varying`               | Optional validated dealer-phone snapshot.                                            |
| `dealer_address`     | `varchar(500)`  | yes      | —                                     | Dealer address snapshot.                                                             |
| `dealer_city`        | `varchar(150)`  | yes      | —                                     | Dealer city snapshot.                                                                |
| `invoice_number`     | `varchar(100)`  | yes      | —                                     | Purchase invoice number.                                                             |
| `site_address`       | `varchar(500)`  | yes      | —                                     | Property/application address.                                                        |
| `city`               | `varchar(150)`  | yes      | —                                     | Site city.                                                                           |
| `state`              | `varchar(150)`  | yes      | —                                     | Site state.                                                                          |
| `pin_code`           | `varchar(6)`    | yes      | —                                     | Six-digit site PIN.                                                                  |
| `application_date`   | `date`          | no       | —                                     | Optional completion date, not earlier than purchase_date.                            |
| `painted_area`       | `numeric`       | no       | —                                     | Optional positive square-foot area, at most 100,000.                                 |
| `applicator_name`    | `varchar(150)`  | yes      | `''::character varying`               | Optional painter/applicator name.                                                    |
| `applicator_phone`   | `varchar(25)`   | yes      | `''::character varying`               | Optional validated applicator phone.                                                 |
| `notes`              | `varchar(2000)` | yes      | `''::character varying`               | Optional customer notes.                                                             |
| `contact_consent`    | `boolean`       | yes      | —                                     | Required true consent flag.                                                          |
| `receipt_id`         | `uuid`          | yes      | —                                     | Unique private receipt UUID.                                                         |
| `receipt_name`       | `varchar(150)`  | yes      | —                                     | Original/sanitized receipt filename shown to authorized users.                       |
| `receipt_mime`       | `varchar(30)`   | yes      | —                                     | PDF, PNG, JPEG or WebP MIME type.                                                    |
| `receipt_bytes`      | `integer`       | yes      | —                                     | Receipt size, 12 bytes through 5 MiB.                                                |
| `receipt_file_key`   | `varchar(100)`  | yes      | —                                     | Unique server-generated private file key, not a public URL or file bytes.            |
| `site_photos`        | `jsonb`         | yes      | `'[]'::jsonb`                         | JSON array of up to five private photo metadata objects: id, name, mime, bytes only. |
| `created_at`         | `timestamptz`   | yes      | `now()`                               | Creation timestamp; the SQL default supplies the initial value.                      |

**Rules and usage:** `mobile` and `login_mobile` require +91 followed by a ten-digit Indian mobile starting 6–9. `(mobile, submission_id)` is unique; reference, receipt ID and receipt file key are also unique. Positive quantity/area and contact/reviewer checks apply. Approval requires real non-demo verification or explicit manual confirmation with reviewer/time; rejected/information-requested rows require a nonblank reason and reviewer/time. The final-review trigger locks the specified review fields after approval/rejection, not every column on the row. Customer history is indexed by `(login_mobile, created_at DESC)`; other indexes serve mobile, invoice, product type/product, purchase date and review-status filters. Binary attachments and PDF generation are backend responsibilities.

<a id="table-warranty-history-access"></a>

### 24. `warranty_history_access` — Private successful-history lookup aggregates

Records successful customer registration/PDF-history access without duplicating the purchase row or storing raw authentication cookies.

**Current counterpart:** Private `warranty-history-access.json`.

**Keys and relationships:**

- `PRIMARY KEY (registration_id, session_hash)`
- `FOREIGN KEY (registration_id) REFERENCES warranty_registrations(id) ON DELETE CASCADE`

| Column              | SQL type      | Required | SQL default | Purpose                                                                     |
| ------------------- | ------------- | -------- | ----------- | --------------------------------------------------------------------------- |
| `registration_id`   | `uuid`        | yes      | —           | Accessed registration UUID FK.                                              |
| `session_hash`      | `varchar(64)` | yes      | —           | 64-character lowercase hexadecimal session audit hash; not a session token. |
| `first_accessed_at` | `timestamptz` | yes      | `now()`     | First successful lookup time for this registration/hash pair.               |
| `last_accessed_at`  | `timestamptz` | yes      | `now()`     | Most recent successful lookup time.                                         |
| `lookup_count`      | `integer`     | yes      | `1`         | Aggregate successful lookup count, 1–1,000,000.                             |

**Rules and usage:** The composite PK aggregates one registration/session-hash pair. Last access cannot precede first access. Registration deletion cascades to its audit aggregates; recent access is indexed. These records never grant authorization by themselves.

<a id="table-customer-reviews"></a>

### 25. `customer_reviews` — Private submissions and decisions

The server stores submissions in `customer-reviews.json`. The SQL design preserves the selected product as a snapshot so a catalogue change cannot erase the original review.

| Column | SQL type | Required | SQL default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | yes | — | Primary key supplied by the server. |
| `product_id` | `varchar(100)` | yes | — | Selected product ID at submission, without a live foreign key. |
| `product_name` | `varchar(150)` | yes | — | Product name at submission. |
| `name` | `varchar(100)` | yes | — | Reviewer name. Publish only with approval and name permission. |
| `phone` | `varchar(10)` | yes | — | Private Indian mobile number starting with 6–9. |
| `email` | `varchar(254)` | yes | — | Private contact email. |
| `place` | `varchar(120)` | yes | — | Private location. |
| `message` | `varchar(1500)` | yes | `''` | Optional comment. Publish only with approval and comment permission. |
| `rating` | `smallint` | yes | — | Integer from 1 to 5. |
| `name_consent` | `boolean` | yes | `false` | Permission to publish the name. |
| `comment_consent` | `boolean` | yes | `false` | Permission to publish the comment. |
| `status` | `varchar(8)` | yes | `'pending'` | Pending reviews remain private. Decisions are `approved` or `rejected`. |
| `submitted_at` | `timestamptz` | yes | `now()` | Submission time. |
| `decided_at` | `timestamptz` | no | — | Null exactly while pending. A decision cannot predate submission. |

<a id="table-customer-review-media"></a>

### 26. `customer_review_media` — Private attachments

Each row maps one item in the review's media array to a file in `review-media/`. The server uses Sharp to re-encode images and Mediabunny to remux video without source metadata. Check parent approval on every public read.

| Column | SQL type | Required | SQL default | Purpose |
| --- | --- | --- | --- | --- |
| `review_id` | `uuid` | yes | — | Foreign key to `customer_reviews.id`. Deleting the review cascades to its attachment rows. |
| `position` | `smallint` | yes | — | Slot 0–3. Together with `review_id` forms the primary key. |
| `file_key` | `varchar(41)` | yes | — | Unique UUID filename ending in .webp, .mp4 or .webm. |

## 14. SQL constraints, triggers, indexes and access

### Relationships and deletion behaviour

- **RESTRICT:** a product's category cannot be removed while that product references it.
- **CASCADE:** deleting a parent removes its normalized child metadata: numeric product packs/surfaces, dealer badges, project media, customer review media, document attachments/product links, account login identifiers and registration history-access aggregates.
- **SET NULL:** deleting a product, shade or dealer preserves enquiry/registration rows and their historical name/contact snapshots while clearing the optional live FK.
- Cascade rules affect database rows, not image/PDF files. File lifecycle remains an application/storage responsibility.

### Functions and triggers

| Function / trigger                                                                | Purpose                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sync_user_login_identifiers()` / `users_sync_login_identifiers`                  | Maintains the unique username/email namespace after account insert or username/email update, with schema-qualified lookups.                                                                                                                 |
| `valid_warranty_site_photos(jsonb)`                                               | Validates the private photo metadata array: up to five objects, unique canonical IDs, only id/name/mime/bytes keys, permitted image MIME, integer size 12 bytes–5 MiB, bounded nonblank/control-free names. Used by the registration CHECK. |
| `prevent_final_warranty_review_changes()` / `warranty_registrations_final_review` | Rejects changes to status, review notes/reviewer/time, approval confirmation, review history or version once the old status is approved/rejected.                                                                                           |

There are **two application triggers**. `valid_warranty_site_photos` is a CHECK helper, not a third trigger. Trigger functions use constrained search paths; login-identifier lookups qualify the trigger table's schema.

### Indexes and query use

The reviewed fresh schema has **63 indexes**, including primary-key and unique-constraint backing indexes. Maintained access paths include:

| Query area             | Indexes / indexed fields                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product/category lists | Product category + position; child composite keys.                                                                                               |
| Dealer searches        | `lower(city)` and PIN.                                                                                                                           |
| Shades                 | Unique normalized code, `lower(name)`, pairing keys.                                                                                             |
| Gallery                | Latest/position indexes; project category/latest and campaign channel/latest.                                                                    |
| Customer reviews | Status and newest submission, review/position primary key and unique media file key. |
| Documents/terms        | Published/position, category-array GIN and product-to-document lookup.                                                                           |
| Enquiries              | Creation time and status/creation time.                                                                                                          |
| Accounts               | Role/active, unique login-identifier key and identifier owner.                                                                                   |
| Activity               | Sequence/newest, section, action, and entity entry-history lookup.                                                                               |
| Warranties             | Created time, contact mobile, login-mobile/created time, normalized invoice number, product type/product, purchase date and status/created time. |
| Customer history audit | Registration/session composite key and recent access time.                                                                                       |

A future SQL adapter must use these real access patterns and measure its production queries. Merely adding a foreign key does not automatically create every useful referencing-column index in PostgreSQL.

### Access and row-level security

All 26 application tables enable RLS. There are no general browser policies; direct privileges are revoked from `PUBLIC`, `anon`, `authenticated` and `service_role` where those roles exist. The Supabase wrapper also restricts schema, sequence and function access. Public website content is intended to be served through the authenticated/filtered Express architecture rather than direct browser database access.

The database owner can still administer/import data. A future server SQL role needs deliberately granted permissions and an explicit RLS strategy; this repository does not provision a production database login. A privileged Supabase role/key must not be put into frontend variables. Current website accounts and Supabase Auth remain separate systems.

### Important distinctions found during review

1. **`updated_at` is not automatically maintained.** Its default sets the initial value; the application/SQL adapter must update it on subsequent changes.
2. **Revision increments are explicit.** A future adapter must check/increment `site_state.revision` transactionally with content and audit writes.
3. **Final-review immutability is scoped.** The trigger protects listed review fields; it is not a blanket lock on every purchase/contact column.
4. **Published-document completeness is an application rule.** The backend checks existing attachments; the read-only SQL report identifies published cards without them.
5. **Review JSON and arrays still require application validation.** For example, SQL requires `review_history` to be an array; semantic event validation belongs in the backend. Photo JSON has the stricter dedicated function above.
6. **Files, sessions and pending uploads are separate.** Tables store public URLs/private metadata, not binary attachments or current in-memory sessions/challenges/rate limits. The two pending-upload JSON stores do not have dedicated SQL tables in this proposal.
7. **The painter has no SQL table.** Its wall masks, primer, brush strokes and Undo state are local browser data; downloaded images are customer exports, not automatically persisted registrations.
8. **No hosted database was changed during this review.** Repository SQL and both fresh/upgrade paths were exercised in disposable local PostgreSQL/PGlite databases.

## 15. Verification and code-review results

See [the dated comment/documentation review](docs/code-review-2026-12-03.md) for the scope, corrected gaps and verification evidence.

### Commands for development / CI

Run these before pruning development tools:

```bash
npm ci --include=dev
node scripts/prepare_supabase_sql.cjs --check
npm run lint
npm test
npm run build
npm audit --omit=dev --audit-level=moderate
npm audit --audit-level=moderate
```

The tests use temporary data directories, random fixture credentials and isolated PGlite databases. They do not migrate the hosted database or change production customer records. SQL coverage includes fresh schema, complete 001–016 upgrade chains in `public` and `areva`, preservation of legacy records, constraints, triggers, direct-role restrictions and generated-SQL drift.

Then, in a disposable deployment checkout, verify the production dependency shape:

```bash
npm prune --omit=dev
npm run check:production
```

The CI workflow is [.github/workflows/checks.yml](.github/workflows/checks.yml). It runs install, SQL drift check, types, tests, build, both dependency audits, pruning and the startup smoke test.

### Verification history

SQL counts were rechecked on 13 December 2026. Other results below describe the 3 December 2026 review.

| Check                                                        | Result                                                                                                                                                     |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh install from a disposable copy of the committed source | `npm ci --include=dev` succeeded using Node 24.22.1 / npm 11.9.0.                                                                                          |
| TypeScript                                                   | `npm run lint` passed.                                                                                                                                     |
| Documented development first run                             | Passed from the fresh install: .env admin login, public/admin/warranty/product pages, Vite source transformation, QR generation and demo warranty options. |
| Source comments                                              | 243 module-level function definitions checked; syntax-tree comparison found no executable changes in the 41 edited TS/TSX/JS files.                        |
| Application and database regression suite                    | 98 tests passed; no failures/skips, including four QR regressions.                                                                                         |
| Clean build, prune and real production startup               | Passed with a disposable private store, PNG/SVG QR generation and no Vite runtime dependency.                                                              |
| Product QR browser checks (2 December 2026)                  | Copy link, PNG/SVG downloads, saved edits, mobile spacing, direct visits without JavaScript and static-frontend routing passed in headless Chromium.       |
| Fresh standalone schema in local PGlite                      | 26 tables, 246 columns, 17 FKs, 63 indexes, two application triggers, nine category seeds.                                                                |
| Fresh Supabase `areva` setup in local PGlite                 | Same counts and relational contract.                                                                                                                       |
| RLS / direct role access                                     | All 26 tables have RLS; no direct table grants to the three checked API roles.                                                                             |
| Canonical/generated SQL                                      | `prepare_supabase_sql.cjs --check` passed without rewriting SQL.                                                                                           |
| Locked production dependency audit                           | Zero reported advisories.                                                                                                                                  |
| Locked complete dependency audit                             | Zero reported advisories.                                                                                                                                  |

Audit counts are point-in-time registry results. Re-run checks when changing dependencies, Node, database schema or hosting configuration. This review verified Linux and local SQL fixtures; it did not deploy to Render/VPS/Docker or inspect a live hosted database.

### Export the source for another environment

The production build creates both archives. To regenerate them separately, run the following command from the project root.

```bash
npm run package:source
```

This produces `artifacts/source/areva-paints-fullstack.zip` and `artifacts/source/areva-paints-code.zip` with supporting scripts, SQL, documentation and fonts/public assets. The packaging script excludes private data, hidden directories, symlinks and existing ZIPs. Use the full checkout/archive for deployment; browser text-only source exports can omit binary assets/fonts. Archives stay outside public static roots and their web download endpoints require admin authorization.

## 16. Troubleshooting and further documentation

| Symptom                                            | What to check                                                                                                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin asks for a configured password               | Set a private `ADMIN_PASSWORD` of at least 12 characters on the **backend** service, then restart. A frontend build variable cannot configure backend authentication. |
| Blank page or missing JS/CSS                       | Confirm the build completed, the full app/asset tree was deployed, and client routes are served/re-written correctly.                                                 |
| Website works but APIs are 404                     | Use the Express Web Service rather than Vite preview/static-only hosting; check `/api/health` and the backend origin.                                                 |
| Production tries to import Vite after pruning      | Set the exact `NODE_ENV=production`; build before pruning. Development dependencies are required for dev/test commands.                                               |
| CMS changes disappear after deploy                 | Verify disk persistence, the exact `CONTENT_DATA_DIR`, and that the frontend points at the intended single backend.                                                   |
| Public images/PDFs are missing                     | Restore matching uploaded files with their JSON metadata; check public content URLs and storage mount.                                                                |
| Receipt/site photos are unavailable                | Verify private directories, current authorization/session and matching saved metadata; these files are not public `/uploads/` assets.                                 |
| Admin signs out after inactivity                   | Five minutes is the configured idle policy. Reload saved content after signing in again.                                                                              |
| Proxy/custom-domain login behaves incorrectly      | Use HTTPS, same-origin private pages, exact public origins and the actual trusted proxy-hop count; forward `Host` and `X-Forwarded-Proto`.                            |
| Large image upload returns 413                     | Allow base64 request overhead at the proxy; keep backend individual/combined limits in mind.                                                                          |
| Upload returns 507                                 | The configured quota/full disk has refused a new file. Review storage/retention and backups; the app does not delete existing files to make space.                    |
| OTP does not arrive by WhatsApp/SMS                | Current entry is on-screen demo only. Provider integration and real verification are still future backend work.                                                       |
| Entering a phone does not list every registration  | History is intentionally scoped by session login phone and complete known references; demo entry is not proof of phone ownership.                                     |
| SQL tables remain empty after Admin saves          | The live store is still private JSON; a SQL adapter/import is not configured.                                                                                         |
| Supabase Table Editor does not show Areva tables   | Select the `areva` schema after authorized fresh setup; check that you chose the intended project.                                                                    |
| SQL setup reports an existing/ambiguous schema     | Inspect the existing installation/version and apply only missing migrations. Do not rerun fresh setup or drop existing records.                                       |
| Migration 012 stops on conflicts                   | Read the reported counts and deliberately correct the legacy contact/review conflicts before retrying; the failed transaction does not silently rewrite them.         |
| Saved final decision has no PDF download           | Use the protected report endpoint/list action; deploy `assets/fonts/` and verify the current admin/customer authorization. Customer PDFs require approved status.     |
| Uploaded-home wall selection is unavailable        | Wait for the local model download/encoding, retain the bundled ONNX/WASM assets, and use a supported WebAssembly browser.                                             |
| Brush crosses an unexpected architectural boundary | Inspect the selected outline. Brush is clipped to that detected mask; detection can be imperfect on ambiguous photos.                                                 |
| Camera cannot open                                 | Use HTTPS or localhost, grant camera permission and check browser/device support.                                                                                     |
| Windows PowerShell blocks npm                      | Use `npm.cmd` rather than changing execution policy.                                                                                                                  |

### Feature and technical guides

- [Product pages, QR downloads and print-domain setup](docs/product-qr-codes.md)
- [Admin setup and operations](ADMIN.md)
- [Database layout and JSON mapping](docs/database-layout.md)
- [Supabase project/setup guide](docs/supabase-setup.md)
- [Warranty registration and review](docs/warranty-registration.md)
- [Customer warranty history](docs/customer-warranty-history.md)
- [Customer decision PDFs and demo OTP](docs/customer-warranty-pdfs-and-random-otp.md)
- [Building photos and product warranty terms](docs/building-photos-and-warranty-terms.md)
- [Certifications and documents](docs/certifications-and-documents.md)
- [Wall painting and brush implementation](docs/photo-paint-selection.md)
- [Admin navigation and inactivity policy](docs/admin-navigation-and-sessions.md)
- [Gallery categories](docs/gallery-project-categories.md)
- [Shared brand/header behaviour](docs/shared-brand-and-page-headers.md)
- [Security review](docs/security-review.md)
- [Model/runtime licenses and provenance](public/assets/wall-model/README.md)
- [Server PDF font licenses](assets/fonts/README.md)
- [Additional technical documentation](AREVA_TECHNICAL_DOCUMENTATION.md)

When an older feature guide and executable source differ, use the current code, canonical SQL and this dated review for installation/storage status. In particular, none of these guides turns prepared SQL or planned WhatsApp delivery into an active backend integration.

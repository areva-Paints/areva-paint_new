# Areva Paints — Complete Technical Documentation

> **Historical technical notes.** This document includes earlier design snapshots. Use the current [README installation and module guide](README.md), [canonical SQL schema](database/schema.sql) and [Supabase setup](docs/supabase-setup.md) for a new installation. The current table/column reference, QR feature, startup commands and integration status are maintained in the README; use the numbered migrations for existing SQL installations.

**Reviewed:** 11 November 2026

**Repository:** https://github.com/areva-Paints/areva-paint_new

**Application baseline:** GitHub `main` at `7d0656e` — illustrated cards for all eight product categories, individual accounts/logout and private activity history included

**Scope:** frontend, backend, content storage, APIs, authentication, uploads, deployment, testing and proposed PostgreSQL database, including complete table definitions below.

This is a source-code review and technical handover, not a claim that every browser/device or live deployment has been tested. It covers the application entry points, components, public HTML runtime, admin modules, server routes, configuration, packaging scripts, tests and local SQL proposal. Images and prebuilt ZIP archives are assets, not additional application frameworks. Comments and marketing labels have been checked against implemented code where they differ.

## Contents

1. Current implementation and technology stack
2. Architecture and data flow
3. Frontend features and source files
4. Admin portal and publishing workflow
5. Backend services and API reference
6. Authentication and validation
7. Storage, uploads and persistence
8. Calculator behaviour
9. Configuration and deployment
10. Build, testing and maintenance
11. Implemented features, demos and remaining work
12. PostgreSQL column dictionary and relationships
13. Complete PostgreSQL schema
14. Category seed SQL
15. Admin activity history implementation
16. Individual accounts and logout implementation
17. PostgreSQL review and upgrade SQL

## 1. Current implementation and technology stack

The website uses **React + TypeScript** for the app shell, React Studio and admin portal, plus an existing **HTML/CSS/JavaScript public website** displayed in an iframe by default. **Node.js + Express** serves APIs, uploads and dynamically updated public HTML. **Vite** handles development and frontend builds.

**SQL is proposed, not connected:** admin content and enquiries use private persistent JSON files on `CONTENT_DATA_DIR`. There is no PostgreSQL driver, ORM or active `DATABASE_URL` integration in the current application. The PostgreSQL files included in this document are a prepared design, validated separately.

### Application and build dependencies

Versions below are declared ranges. The committed `package-lock.json` freezes resolved versions; use `npm ci` for reproducible installation.

| Technology/package | Declared version | Actual role |
| --- | --- | --- |
| Node.js | Render configuration: 24.22.1 | JavaScript server/runtime |
| React / react-dom | ^19.0.1 | Components, rendering, hooks and UI state |
| TypeScript | ^5.8.0 | Shared types and compile-time checks |
| Express | ^4.21.2 | HTTP APIs, middleware, cookies, static files |
| Vite | ^8.3.0 | Development middleware and frontend production build |
| @vitejs/plugin-react | ^6.1.1 | React integration with Vite |
| Tailwind CSS / @tailwindcss/vite | ^4.3.3 | Utility CSS and Vite processing |
| tsx | ^4.21.0 | Runs the TypeScript server directly in development and production |
| lucide-react | ^0.546.0 | React interface icons |
| pdfjs-dist | ^6.5.438 | Browser PDF text extraction and worker |
| jszip | ^3.10.2 | Client-side source ZIP downloads and packaging script |
| dotenv | ^17.2.3 | Loads server environment configuration |
| autoprefixer | ^10.4.21 | Declared CSS tooling dependency; Vite's configured CSS plugin is Tailwind |
| @types/* packages | See package.json | Development type declarations for Node, React, Express, ZIP/archive packages |
| PDFKit / fontkit | See package.json | Server-side warranty decision PDFs and Unicode font coverage |
| motion | ^12.23.24 | React studio animation; public layouts also use CSS/browser animation |
| @electric-sql/pglite | See package.json | Development-only PostgreSQL engine for isolated schema and permission tests |

### Native browser and Node APIs

| API | Usage |
| --- | --- |
| Fetch / JSON | Public content loading, admin login/save/upload, enquiries, download manifest |
| Canvas 2D / ImageData | Room recolouring, original/painted comparisons, undo and camera frame processing |
| MediaDevices.getUserMedia | Camera preview and camera-based colour visualizer |
| FileReader / Blob / object URLs | Image uploads, downloads and browser file handling |
| HTML dialog / keyboard events | Admin editors, project albums and ad previews |
| localStorage / storage events | Saved shades and same-origin admin-save notifications |
| requestAnimationFrame / timers | Camera/game rendering, carousel behaviour, five-second product flips |
| matchMedia / visibilitychange | Reduced-motion preferences and pausing hidden-tab animations |
| Node fs/path | JSON storage, static assets and upload files |
| Node crypto | Random session/upload IDs, salted scrypt password hashes and timing-safe credential comparison |
| node:test / node:assert | Automated backend/import regression checks |

No Next.js, React Router, Redux, Sequelize, Prisma or production PostgreSQL connector is used in the reviewed application.

## 2. Architecture and data flow

```mermaid
flowchart TD
  Visitor[Visitor browser] --> Shell[React shell: src/main.tsx and App.tsx]
  Shell --> HTML[Default embedded public HTML]
  Shell --> Studio[Optional React Studio]
  Admin[Admin browser: /admin] --> AdminAPI[Authenticated Express admin APIs]
  AdminAPI --> Store[Current JSON content store]
  AdminAPI --> Files[Current uploaded files on disk]
  HTML --> Legacy[Express dynamic HTML renderer]
  Legacy --> Store
  Studio --> Content[Public /api/content]
  Content --> Store
  HTML --> Files
  Studio --> Files
  Enquiry[React enquiry submission] --> EnquiryAPI[Express /api/enquiries]
  EnquiryAPI --> Enquiries[Private enquiries.json]
  AdminAPI -. future repository adapter .-> SQL[Proposed PostgreSQL tables]
  EnquiryAPI -. future persistent repository .-> SQL
```

### Browser entry points

- `src/main.tsx` checks the pathname: `/admin` mounts `AdminPage`; other paths mount `ContentProvider` and `App`.
- `App` initially selects the attached HTML view. `AttachedPageViewer` loads the dynamic website in an iframe. The React Studio button switches to the React component layout.
- The `split` branch exists in `App`, but it is not the default view and has no normal exposed selector in the reviewed navigation.
- There is no central routing library. The attached public site uses hash navigation; React Studio primarily uses section scrolling and component state.
- The server serves the dynamic attached page at `/assets/aistudio/areva-paints_a2364c60.html`, `/attached-page`, `/areva-html` and `/attached-version`.

### Shared content

`ContentProvider` loads `/api/content` through `src/site-content.ts`. It reloads on window focus and on the same-origin `areva-content-updated` storage event. `AttachedPageViewer` reloads its iframe when the shared content revision changes.

The server's `legacyPage()` reads the original public HTML, injects the saved product/dealer/colour/calculator/landing data and gallery markup, then applies the corporate reference layout. The original HTML is an input template; admin updates are not written back into that source file.

This refresh mechanism is event/focus based. It is not WebSocket or server-push synchronization, and storage events do not cross different origins.

## 3. Frontend features and source files

### Public website and appearance

| Source | Responsibility |
| --- | --- |
| `src/App.tsx` | Coordinates the public views, shared selected shade and modal state |
| `src/components/AttachedPageViewer.tsx` | Default iframe, refresh, fullscreen and React Studio switch |
| `public/assets/aistudio/areva-paints_a2364c60.html` | Existing single-file public HTML/CSS/JavaScript template and embedded imagery |
| `src/admin/legacy-page.ts` | Inserts saved CMS content into the public template |
| `src/admin/reference-layout.ts` | Generates corporate home/category layout and specification markup |
| `public/assets/reference-layout.js` | Public hash navigation, category views, product flip behaviour and view lifecycle |
| `public/assets/landing-theme.css` | Public violet/gold theme and coloured home-category cards |
| `src/reference-theme.css` | Corporate theme for the React site |
| `src/product-category.css` | React category cards, product rows and circular badges |
| `src/components/CategorySceneCard.tsx`, `src/data/categoryArt.ts` | Shared illustrated category cards and their eight static image/colour palettes |
| `public/assets/category-scenes.css` | Shared image-above-copy cards, light hub background and responsive four/two/one-column grid |
| `public/assets/page-gradient.css` | Purple/magenta/orange header banners with light page bodies; Home, Products, navigation and admin excluded |
| `src/components/CategoryLandingHero.tsx`, `src/data/categoryLandings.ts`, `public/assets/category-landings.css` | Selected-category full-width banners, feature labels, new scene assets and navigation controls |
| `src/components/DreamsHero.tsx`, `public/assets/dreams-hero.css` | Brand hero, wordmark panel and static campaign artwork |
| `src/index.css` | Tailwind import, global fonts, custom utilities and animations |
| `index.html` | Root HTML, page metadata, Google Font links and app mount point |

The current home has one **Solutions for every surface** category section. Its category cards place the existing room/surface photograph above a white caption panel with a bold title, arrow and readable description. A light grey section background and purple/gold serif heading follow the supplied layout reference. Desktop uses four columns, tablet widths two and narrow phones one. The primer landing artwork now includes AREVA PAINTS printed on the painter’s back. The main HTML site and React Studio share `CategorySceneCard`; category-page headers now use separate full-width scenes through `CategoryLandingHero`, with white/gold titles, four range highlights and working Explore Products / All categories controls. These decorative images are code configuration, while individual product photographs and landing campaigns remain admin-managed. They require no new PostgreSQL content table.

The main Products link (`#products`) opens Interior Paints by default. Home retains the category hub (`#solutions`), and **All categories** returns there; `#products/all` remains the complete catalogue. Category links above each banner highlight the selected range. Public category routes are:

| Route | Category |
| --- | --- |
| `#products/interior` | Interior Paints |
| `#products/exterior` | Exterior Paints |
| `#products/waterproofing` | Waterproofing Solutions |
| `#products/tile-adhesives` | Tile Adhesives |
| `#products/sealants` | Joint Sealants |
| `#products/putty-primers` | Wall Putty & Primers |
| `#products/textures` | Textures & Finishes |
| `#products/chemicals` | Construction Chemicals |
| `#products/all` | Complete catalogue |

### Functional modules

| Module | Main implementation | Behaviour |
| --- | --- | --- |
| Landing carousel | Public HTML/renderer; `HeroSlider.tsx` | Published landing images, captions/subtitles and ordering; original slides when none are configured |
| Catalogue | `ProductCatalog.tsx`, reference layout | Eight categories, product descriptions, search/sort in React, product details and enquiry prefills |
| Product badge | `ProductFlipBadge.tsx`, public reference script | Round AREVA/name face and saved photo face alternate every 5 seconds; click switches immediately; reduced-motion and hidden-tab handling |
| Product details/photo | `ProductDetailModal.tsx`, `ProductImageZoom.tsx` | Technical specifications, product image inspection and enquiry actions |
| Reviews | `GalleryReviews.tsx`, public gallery renderer | Approved ratings and attachments with separately permitted names and comments |
| Colour library | `ColorTicker.tsx`, `ColorVisualizer.tsx` | Saved/admin-managed names, codes, HEX, 19 families and six overlapping tone filters; shared collection heading and shade browser beside the room preview |
| Room visualizer | `ColorVisualizer.tsx` and public template | Room presets or uploaded photo, canvas recolouring, tolerance controls, undo/reset, comparisons, saved shades and print/export-related actions |
| Camera visualizer | `LiveCameraARVisualizer.tsx` and public template | Camera permission, tap/sample colour processing, finish/opacity/sensitivity controls, freeze frame and fallback simulation |
| Calculator | `PaintCalculator.tsx`, public template | Wall/floor area, coverage, coats, safety allowance and estimates |
| Project Gallery | `ProjectGallery.tsx`, `project-gallery-page.ts`, `project-gallery.js` | Project albums, captions, thumbnails, keyboard navigation and image fallback |
| Ads Gallery | `GalleryAds.tsx`, same public gallery runtime | Projects/Ads/Reviews tabs, Digital/Social media filters, image previews and external HTTPS campaign links |
| Dealer search | `DealersAndServices.tsx`, public template | Saved dealer names, location/PIN filtering, contact and WhatsApp actions |
| Enquiry | `EnquiryModal.tsx`, public forms | React POST submission and WhatsApp handoff; public HTML forms use client-side lead/WhatsApp interactions |
| Shade-card download | `ShadeLibrary.tsx` | Published PDF downloads filtered by family/tone |
| Navigation/footer | `Navbar.tsx`, `Footer.tsx`, `GrandCtaBanner.tsx` | Section navigation, calls to action and modal launch controls |
| Colour game | `ColorSplashArcade.tsx` | Interactive browser game using timers, animation and client state |
| Source download | `ProjectDownloadModal.tsx` | Prebuilt ZIP downloads or client-side ZIP creation from source manifest |
| Painter loyalty | `PainterLoyaltyPortal.tsx` | Demonstration dashboard/scanner/wallet/withdrawal interactions; no connected rewards/payment ledger |
| Sample ordering | `SwatchSampleOrderModal.tsx` | Local swatch/shipping/confirmation flow; no connected order fulfilment or payment service |
| Improvement roadmap | `ImprovementRoadmapModal.tsx` | Informational UI, not an implementation of every listed capability |

`Hero.tsx` and `InspirationGallery.tsx` remain source components, but are not rendered by the current main `App` layout. Room preset selection remains part of the visualizer. Finding a file in `src/components` does not mean it is an active standalone page.

### Visualizer technology clarification

The implementation uses camera video and Canvas 2D colour/pixel processing. Although some labels mention “WebXR/AR,” no active `navigator.xr` session implementation or AI wall-segmentation service was identified. Camera rendering speed depends on device/browser; there is no demonstrated guaranteed 60 fps requirement. Camera access requires browser permission and a secure context, and iframe permissions can affect availability.

## 4. Admin portal and publishing workflow

The admin has seven sidebar sections:

| Section | Editable content |
| --- | --- |
| Activity history | Admin-only saved actions, uploads, dates, grouped tabs, filters and pagination |
| Users | Admin-only creation of Admin/Customer/Architect/Builder accounts, reset passwords and disable/enable |
| Landing images | Image, optional caption/subtitle/recommended product text, order and removal |
| Products | Name, category, photo, descriptions, all technical specs, free-text finish/coverage/dilution, bases/packing lists, numeric calculator settings, tintable/featured and warranty fields |
| Authorised dealers | Business/contact/location/PIN details and service badges |
| Colours & shade cards | Individual shades, name/code search, 19 families, six tone tags, classified PDF uploads and reviewed text imports |
| Gallery | Projects and campaigns support images and videos. Customer reviews use an independent moderation queue. |

The former Paint coverage tab was removed because it edited the same products. **Products → Edit is the single place for coverage settings.**

### Editor modules

- `AdminPage.tsx`: authentication UI, navigation, product/dealer/landing editors, workspace and overall save.
- `ProjectGalleryManager.tsx`: project albums, multi-image uploads, cover/order and captions.
- `GalleryAdsManager.tsx`: ad title/channel, image and/or campaign link, optional description, search and filter.
- `GalleryReviewsManager.tsx` handles decisions. `GalleryReviews.tsx` displays only the server’s approved public fields.
- `ColourManager.tsx`, `ShadeMetadataFields.tsx`: manual colours, family/tone tags, classified shade cards and import review.
- `ActivityHistory.tsx`, `activity.ts`, `activity-types.ts`: saved-event detection, private history and grouped tab definitions.
- `UsersManager.tsx`, `accounts.ts`, `user-types.ts`: account administration, password hashing, role-aware sessions and logout.
- `ImagePreview.tsx`: previews, image-load checks and unavailable states.
- `colour-import.ts`: explicit row parser, code validation and import-preview errors.
- `pdf-import.ts`: PDF.js browser worker reads selectable text, up to 50 pages.
- `admin.css`: responsive admin layout, tables, forms and native-dialog styling.

### Save lifecycle

1. Sign in through `/api/admin/login`; the server issues an HttpOnly cookie.
2. Read the authenticated content workspace and its `revision`.
3. Upload assets as needed. Uploading creates the file but does not by itself publish a content entry.
4. **Apply to workspace** stages edits; the footer's **Save changes** publishes the workspace.
5. Landing images, project albums and ads also offer direct save-to-website actions.
6. The PUT sends the full content object. Server validation checks fields and references, then rejects stale revisions with HTTP 409.
7. A successful save preserves gallery creation dates and only updates gallery modification dates when that entry changes; the global revision increases once.
8. The server writes public content and its private saved-history events atomically, preserving private user records; the admin announces the new revision to same-origin public tabs.

Deleted list entries are removed from content on save. Uploaded files are not automatically garbage-collected when an entry is deleted.

### PDF import behaviour

PDF upload stores a reference file. PDF.js extracts selectable text for a preview. Import rows must explicitly provide a name, code and HEX value; the importer does not derive accurate HEX values from scanned/printed colour photographs. Imported rows are reviewed before saving. Duplicate existing codes are skipped rather than silently overwritten. The reviewed file remains downloadable even when its text cannot be imported. Select a family/tone default before uploading; review or override metadata for each detected row. Optional import columns support `Name | Code | #HEX | Family | Warm+Light`. Public downloads use the same family/tone metadata; general PDFs appear across families. `src/data/shadeFamilies.ts` defines the shared taxonomy and compatibility grouping for old records; `ShadeLibrary.tsx` and `public/assets/shade-library.css` supply the public/admin filter interface. New colours require explicit HEX values and are not inferred from the reference screenshots.

## 5. Backend services and API reference

`server.ts` is the Express entry point. `src/admin/routes.ts` mounts below `/api`. `content-store.ts` supplies the saved/default content to both public APIs and HTML rendering.

### Public/read and enquiry APIs

| Method | Endpoint | Input / purpose |
| --- | --- | --- |
| GET | `/api/health` | Health, uptime, environment and content counts |
| GET | `/api/content` | Complete shared public content including revision |
| GET | `/api/products` | Optional category and search filters |
| GET | `/api/products/:id` | One product, or 404 |
| GET | `/api/shades` | Optional family, tone and name/code search; returns family list and tone counts |
| GET | `/api/dealers` | Optional state filter |
| POST | `/api/calculator/estimate` | Length, width, coats and product ID; returns estimated material and packaging |
| POST | `/api/enquiries` | Topic, full name, phone, city, optional product/shade/message; persists a private enquiry ticket |
| GET | `/api/enquiries` | Private saved enquiry list; requires an admin session |
| GET | `/api/content/legacy-image/:index` | Extracts an existing embedded product image as a normal image response |
| GET | `/uploads/<filename>` | Uploaded image or PDF; PDFs use download disposition |

### Authenticated administration APIs

| Method | Endpoint | Behaviour |
| --- | --- | --- |
| POST | `/api/admin/login` | Validate environment admin or a created active Admin account, issue session cookie |
| GET | `/api/admin/session` | Confirm a valid current session |
| POST | `/api/admin/logout` | Revoke session token and clear cookie |
| GET | `/api/admin/content` | Read current workspace content |
| PUT | `/api/admin/content` | Validate and save full content with revision check |
| POST | `/api/admin/upload` | JSON data URL, JPEG/PNG/WebP upload; returns 201 and file URL |
| POST | `/api/admin/pdf-upload` | JSON PDF data URL; returns 201 and file URL |
| GET | `/api/admin/history` | Private events/summary; tab, section, action, search and pagination filters |
| GET / POST | `/api/admin/users` | Admin-only safe account list / create account |
| PATCH | `/api/admin/users/:id` | Admin-only active flag and/or password reset; no role editing |

Login is public but rate limited; logout is idempotent and clears the appropriate cookie. All other admin routes require an active Admin session. Public accounts use `POST /api/auth/login`, `GET /api/auth/session` and `POST /api/auth/logout`, with a separate cookie and no access to administration. Uploads use JSON/base64, not multipart/form-data or Multer.

### Website and download endpoints

| Endpoint | Purpose |
| --- | --- |
| `/admin` | React admin entry served by the Vite/production SPA shell |
| `/assets/aistudio/areva-paints_a2364c60.html` | Dynamic attached website response, before normal static asset serving |
| `/attached-page`, `/areva-html`, `/attached-version` | Dynamic website aliases |
| `/api/project/download`, `/areva-paints-fullstack.zip` | Admin-only private full-stack archive (if generated) |
| `/api/project/download-code`, `/areva-paints-code.zip` | Admin-only private code archive (if generated) |
| `/api/project/source-files` | Admin-only text-file manifest used for browser JSZip downloads |
| `/api/project/info` | Informational architecture summary; some descriptive labels are broader than implemented capabilities |

Attached-page aliases use one dynamic handler; duplicate unreachable static handlers have been removed. Production uses `dist/index.html` as its SPA fallback; normal public assets are served from `public/` and the compiled frontend from `dist/`.

## 6. Authentication and validation

### Current accounts and authentication

- The recovery admin is configured by `ADMIN_USERNAME`/`ADMIN_PASSWORD`, alongside up to 200 privately stored created accounts. An active created admin can sign in even when the environment recovery password is unset.
- A recovery password must have at least 12 characters. `ADMIN_TEST_LOGIN=true` supplies the documented temporary test credential only outside production and when no configured password is present. Production ignores that flag.
- Only admins create users, with fixed roles `admin`, `customer`, `architect`, `builder`. Public Customer/Architect/Builder sign-in validates a real stored account and the selected role. There is no public self-registration.
- Created passwords have 12–128 characters and use Node scrypt, a random 16-byte salt and a 64-byte derived key; salts/hashes are stored as HEX. Environment password comparisons use SHA-256 digests and timing-safe comparison without persisting that password.
- Username/email identifiers are normalized and unique across both fields and the reserved environment username. Role changes through PATCH are rejected. Admins can reset passwords and disable/enable created accounts, with self-disable/last-admin checks.
- Sessions use random 32-byte tokens, an in-memory token map and an 8-hour expiry.
- Separate cookies: `areva_admin` and `areva_user`; HttpOnly, SameSite=Strict, Secure when Express recognizes HTTPS. Protected requests recheck active status, role and `passwordVersion`; password reset and active-status changes revoke previous sessions. Logout deletes the token and clears its cookie.
- Login attempts are limited after eight failures within a 15-minute window per detected client IP.
- Session and login-attempt maps reset on server restart and are not shared between replicas.
- Admin responses use `Cache-Control: no-store`. Mutating admin/auth requests require JSON, reject cross-site Fetch Metadata and require any Origin header to match the detected server origin. Checks and admin authentication run before large-body parsing.
- Proxy configuration matters on Render because HTTPS is terminated before forwarding to Node.

### Content validation

The admin server validates required text, category identifiers, colour codes/HEX/families, numeric bounds, image URLs, file existence and collection sizes. Newer gallery/colour fields are preserved when older clients omit them. HTML fields are escaped and embedded JSON escapes `<` to avoid terminating script blocks. Ad links require validated HTTPS URLs; external links use safe new-tab attributes.

Public read-only content/assets use an explicit origin allowlist. Admin/auth/source APIs do not grant cross-origin access. Production CSP uses a per-response nonce for the legacy executable inline script, plus object/base/form/frame restrictions. Admin pages prohibit framing. See `docs/security-review.md` for exact protections and limits. Admin-only account creation and password reset are implemented; email-based password recovery and public self-registration are not. `readContent()` excludes private users/history even from the admin editing payload.

## 7. Storage, uploads and persistence

| Data | Current location | Persistence behaviour |
| --- | --- | --- |
| CMS content | `CONTENT_DATA_DIR/content.json` | Saved JSON, survives only if its disk survives |
| Created accounts | Private `users` in the same JSON file | Includes salts/hashes/version; safe API responses omit credentials |
| Admin history | Private `adminHistory` in the same JSON file | Event IDs/order/times and `startedAt`; saved atomically with related changes |
| Default CMS values | `legacy-seed.json`, `paintsData.ts` and `shadeCards2025.ts` | Bundled catalogue and shade library |
| Customer reviews | `customer-reviews.json` and `review-media/` | Private submissions and attachments |
| Uploaded files | `CONTENT_DATA_DIR/uploads/` | UUID filenames, retained separately from content |
| Existing embedded images | Public HTML plus legacy-image endpoint | Existing assets remain available |
| Enquiries | `CONTENT_DATA_DIR/enquiries.json` | Private atomic persistence; UUID-based tickets; no generated sample customer record |
| Admin/public sessions and login attempts | Maps in `accounts.ts` | Lost on restart; eight-hour session expiry |
| Favourite shades | Browser localStorage | Local to browser/origin, not a customer account |
| Game/sample/reward UI state | React/client memory | No connected durable order/payment/reward store |

Default data directory: `.local/content`. `saveContent()` creates the directory, writes a uniquely named temporary file with mode 0600, flushes it and renames it over `content.json`. The same private writer persists enquiries. The store uses synchronous filesystem access and assumes one Node process with a writable disk. Atomic rename avoids partially written files, but this is not a multi-process database or distributed lock.

### Upload limits

| Item | Limit / implementation |
| --- | --- |
| Images | JPEG, PNG or WebP, up to 25 MiB per image |
| Image request body | 36 MB JSON parser limit to accommodate base64 encoding |
| PDF shade cards | Up to 5 MiB; PDF header and trailing EOF validation |
| Content save / PDF upload / other JSON | 10 MiB / 8 MiB / 64 KiB request limits |
| Upload directory | 512 MiB default shared budget; `UPLOAD_STORAGE_MB` configures it |
| Product count | 1–200, with at least one positive-coverage product |
| Dealers / landing slides | Up to 500 / 12 |
| Colours / PDF references | 1–5,000 / up to 50 |
| Projects / ads | Up to 100 each |
| Photos per project | 1–20 |
| Pack sizes / surfaces | 1–20 sizes / up to 30 surfaces |

Image validation checks declared format and file signatures; the editor also checks image loading. This is not server-side re-encoding or image optimization. PDF responses are downloads, and uploaded responses include `X-Content-Type-Options: nosniff`.

PostgreSQL would store **asset URLs**, not replace the image/PDF storage itself. Backups must include both the database/content file and uploaded assets.

## 8. Calculator behaviour

The product's coverage, unit and coat setting are read from shared content. A coverage value of 0 means “Not set” and excludes it from usable estimates.

Surface area is `length × width` in square feet. Required material is `area × coats ÷ coverage`, plus the safety allowance. Floor products use one coat.

The React and attached public calculators offer an allowance from 0–30%, initially 10%. The standalone REST estimate endpoint currently fixes the allowance at 10% and rounds up to the nearest half unit. The React calculator also uses half-unit rounding.

The React calculator and REST endpoint use a hard-coded 20/10/4/1 pack distribution; they do not optimize against each product's `availableSizes` list. Unit labels support L or kg. These behaviours should be reconciled before treating calculations as a final procurement/order engine. There is no live product-pricing database or checkout total.

## 9. Configuration and deployment

### Environment variables

| Variable | Current role |
| --- | --- |
| `PORT` | Node listening port; default 3000 |
| `NODE_ENV` | `production` serves dist; otherwise mounts Vite development middleware |
| `ADMIN_USERNAME` | Recovery admin username; default admin; reserved against created identifiers |
| `ADMIN_PASSWORD` | Server-only recovery admin password, at least 12 characters |
| `ADMIN_TEST_LOGIN` | Explicit temporary demo login toggle; disabled in Render blueprint |
| `CONTENT_DATA_DIR` | Persistent JSON and uploads directory |
| `TRUST_PROXY_HOPS` | Explicit number of trusted reverse-proxy hops |
| `RENDER` | Render platform flag; when true, defaults trust to one proxy hop |
| `VITE_CONTENT_ORIGIN` | Build-time public-content backend origin |
| `DISABLE_HMR` | Disable Vite hot-reload/file watching for managed preview scenarios |
| `DATABASE_URL` | Proposed SQL connection secret; currently not read by the application |

No real passwords, session tokens or database connection secrets belong in this document or Git. `.gitignore` excludes `.env*` except `.env.example`, `.local/`, node_modules and build output.

### Existing Render design

`render.yaml` describes a **Node Web Service** using a Starter plan and a 1 GB persistent disk mounted at `/var/data/areva`, with `CONTENT_DATA_DIR` pointed there. It declares Node 24.22.1, production mode, one trusted proxy hop and `/api/health` as the health endpoint.

Build command: `npm ci --include=dev && npx vite build`

Start command: `npm start`

The blueprint does not automatically change an already-created service. Authentication, content saving, uploads and enquiries require a running Node Web Service; a Render Static Site alone cannot run them. An ephemeral deployment without persistent storage can lose uploaded files and CMS edits on redeploy.

### Public Static Site plus backend

`src/site-content.ts` maps `areva-paint-new.onrender.com` to `https://areva-paint-new-admin.onrender.com` for public content and the embedded HTML. Root-relative product/landing/gallery/PDF paths are resolved against this backend. Other installations use `VITE_CONTENT_ORIGIN`, or their own origin when unset.

This helper covers shared public content and the iframe. Several other React requests, including enquiries and source downloads, still use relative `/api/...` URLs directly. On a separate Static Site these need suitable API routing or code changes; the content-origin setting alone does not proxy every endpoint. Admin should be accessed on the Node service. Deploy both services when their frontend builds need updates.

External dependencies include Google Fonts, WhatsApp links and any externally configured image/ad URLs. Saved content can use uploaded files without requiring an external image host. There is no active email/SMS delivery, payment gateway or AI inference backend identified.

## 10. Build, testing and maintenance

### Commands

```bash
# Install application packages using the current repository convention.
npm ci --include=dev

# Development: Express + Vite on the same server/port.
npm run dev

# TypeScript checks (the script is named lint, but it is tsc --noEmit).
npm run lint

# Frontend build without regenerating existing downloadable ZIPs.
npx vite build

# Production frontend build (does not regenerate source archives).
npm run build

# Explicit operator-only source archive generation.
npm run package:source

# Production runtime, after dist has been built.
NODE_ENV=production npm start

# Current regression checks; isolated temporary storage and test servers.
npm test
```

`npm start` runs TypeScript through tsx; it does not execute a separately compiled server binary. `npm run preview` is Vite's frontend preview and does not replace the Express backend. The TypeScript configuration uses ES2022, ESNext modules, bundler resolution and JSX; `strict` is not enabled in the reviewed tsconfig, so “lint passed” is not a strict-mode audit or ESLint result.

### Test coverage and checks performed during this work

| Check | Scope |
| --- | --- |
| `tests/admin.test.mjs` | Login/auth, uploads, content validation, revision conflicts, public rendering, calculator data and persistence |
| `tests/colour-import.test.mjs` | Explicit name/code/HEX row parsing without inferred colours |
| `tests/project-gallery.test.mjs` | Albums, photo validation, ordering, old-content compatibility and persistence |
| `tests/gallery-ads.test.mjs` | Ads publication, validation, dates, escaping, older clients and restart persistence |
| `tests/admin-history.test.mjs` | Private saved events, meaningful changes, grouped filters, conflicts and restart persistence |
| `tests/users.test.mjs` | Admin-only user management, hashes, identifier races, role separation, revocation and persistence |
| Local browser checks | Product/category navigation, uploads, gallery/ads, shared content origin, responsive layouts, coloured cards and retained product coverage/calculator behaviour |
| SQL proposal check | Isolated PostgreSQL/PGlite execution; default-content mapping plus fresh/upgrade paths, private users/identifiers/history and transactional rollback |

These results concern the local code and isolated data used during changes. They do not certify the latest live database (none is connected), current Render deployment or every demo UI flow. A documentation-only update does not require regeneration of the frontend archives.

Vite's config now uses `import.meta.url`, removing the `__dirname` config-loader warning. A large main-chunk warning remains. Dependencies are locked, CI runs build/type/API/SQL checks and npm audit, and the unused vulnerable archive dependency chain has been removed. See the dated security review for actual results and remaining work.

### Repository file map

```text
server.ts                          Express server and public APIs
src/main.tsx                       React/admin entry selection
src/App.tsx                        Public view and modal coordination
src/components/                    Public React UI, visualizers and demos
src/admin/AdminPage.tsx             Admin workspace and editors
src/admin/*Manager.tsx              Project/ads editors
src/admin/ColourManager.tsx         Colour/PDF management
src/admin/routes.ts                Protected content/history APIs, saving and uploads
src/admin/accounts.ts              Authentication, role checks and private user management
src/admin/activity.ts              Saved-content event detection
src/admin/content-store.ts         Current JSON persistence
src/admin/content-types.ts         CMS shapes
src/admin/legacy-page.ts           Dynamic public HTML content injection
src/admin/reference-layout.ts      Corporate public markup
src/admin/project-gallery-page.ts  Project/Ads public markup
src/admin/legacy-seed.json          Existing product/dealer defaults
src/data/paintsData.ts              Categories, React defaults and presets
src/types/index.ts                 Product/colour/enquiry interfaces
public/assets/aistudio/            Existing HTML source
public/assets/*.css, *.js          Public layout and gallery runtime
artifacts/source/areva-paints-*.zip Private operator archives (ignored by Git)
scripts/pack_windows_zip.cjs        JSZip archive generation
render.yaml                        Render blueprint
vite.config.ts                     React/Tailwind Vite plugins
index.html                         Metadata/fonts/root HTML
ADMIN.md                           Admin operating instructions
database/schema.sql                Proposed PostgreSQL tables
database/seed-categories.sql        Proposed category inserts
database/migrations/001-users-and-activity.sql  Upgrade from the original 15-table proposal
docs/database-layout.md            Dedicated database guide
tests/                             Current Node regression checks
```

The packaging script currently includes selected root files, src and public assets; it does not automatically include all new database/docs/test files. API-served prebuilt ZIPs can therefore lag GitHub. Regenerate/update packaging intentionally when a complete downloadable handover is required.

## 11. Implemented features, demos and remaining work

| Area | Current status / next work |
| --- | --- |
| CMS products/dealers/colours/landing/gallery/ads | Implemented with JSON storage and disk uploads |
| Shared coverage editor | Implemented in Products; duplicate sidebar removed |
| PostgreSQL | Schema and category seed prepared/tested; driver, repository, migration and deployment still required |
| Enquiries | API persists private enquiry JSON; SQL adapter remains pending |
| Enquiry list access | GET `/api/enquiries` requires an admin session |
| Submission confirmation | React enquiry UI can show a locally generated ticket even when the API fails; confirmation should be tied to confirmed server persistence |
| Customer/architect/builder login | Real server-backed role-aware login/logout; business order/reward features remain separate demos |
| Rewards/QR payouts | Simulated UI; requires actual account, scan verification, ledger and payment integration |
| Swatch orders/shipping | Local demonstration flow; requires persistent orders, fulfilment and payment integration if offered commercially |
| Camera/AR | Browser camera/canvas recolouring; simulated fallback exists; no verified WebXR tracking/AI segmentation |
| PostgreSQL accounts/history | Included in the current 19-table proposal; adapter/live import still required, recovery admin remains in server settings |
| Multi-instance scale | JSON files and session/limit maps require shared persistence and concurrency/session work before horizontal scaling |
| Media backups | Back up files separately from SQL; existing disk/object storage remains necessary |
| Calculator consistency | Unify UI/API allowance, packaging and floor-coat semantics if a single authoritative estimating service is required |
| Contact destinations | Several head-office WhatsApp links are hard-coded; confirm business destinations before operational use |

These are observations for technical handover. This document does not implement the listed remaining work or change existing functionality.

## 12. PostgreSQL column dictionary and relationships

Use the [table inventory and relationships](README.md#12-sql-table-inventory-and-relationships) and [column dictionary](README.md#13-complete-sql-table-and-column-reference). The current SQL design includes 26 tables and 246 columns. [Database layout](docs/database-layout.md) covers data ownership, private reviews and backup boundaries.

## 13. Complete PostgreSQL schema

The maintained source is [database/schema.sql](database/schema.sql). For a fresh Supabase installation use [the generated setup](docs/supabase-setup.md) instead. Neither path imports JSON or connects the running website.

## 14. Category seed SQL

[The seed](database/seed-categories.sql) supplies nine product categories including Special Products. It is included in the generated Supabase setup.

## 15. Admin activity history addendum — 9 November 2026

The admin now includes a private Activity history section and per-entry update ages. The original architecture review above remains a baseline; this addendum describes the new history implementation.

| Source | Responsibility |
| --- | --- |
| `src/admin/activity-types.ts` | Shared event/section/action and paginated response types |
| `src/admin/activity.ts` | Server-generated event IDs, timestamps, meaningful field diffs and content/photo/order events |
| `src/admin/ActivityHistory.tsx` | Private searchable/filterable history, pagination, relative dates and one shared minute clock |
| `src/admin/content-store.ts` | Atomic content-plus-history persistence and public/private separation |
| `src/admin/routes.ts` | Protected `GET /api/admin/history`, session-bound actor, login/logout and upload recording |
| `tests/admin-history.test.mjs` | Privacy, metadata spoof resistance, meaningful changes, filter/pagination and restart regression |

Events contain id, at, actor, action, section, entityId, label, changed field names and optional revision/file URL/byte count. Actions are created, updated, deleted, reordered, uploaded, published, signed_in and signed_out. File display names are bounded and never used as disk paths. The session identifies the actual signed-in admin username, whether created or environment-configured. Passwords and session tokens are excluded.

Private events live under `adminHistory` inside the persisted JSON document. `readContent()` strips this area before public rendering, public APIs and admin content editing. Valid content saves append their events in the same atomic file replacement; failed validations/conflicts do not create content-change events. Separate successful uploads and authentication events preserve the content revision. There is no history-edit/delete endpoint. No retention trimming is implemented; the current store remains intended for one process with persistent disk, not a high-volume distributed audit service.

The history endpoint uses no-store caching, requires an admin session, and accepts section, action, search, page and pageSize filters; page size is capped at 50. It returns a page plus latest entry/section timestamps. Relative dates refresh every minute and exact times use the viewer's locale/timezone. Older unknown dates are labelled untracked; existing gallery dates may be shown. People sharing one admin credential cannot be distinguished retrospectively; created admin accounts provide separate usernames for future actions. Unsaved drafts and historical events before tracking began cannot be reconstructed.

The original 15-table PostgreSQL proposal predated history. The 11 November review above now includes private `activity_events`, append ordering and the history start date in its 18-table proposal; the app remains unconnected. The future importer must preserve existing event IDs/timestamps and commit content changes and events in one database transaction. Never return private audit events in the public SiteContent response. This feature does not execute SQL or change database deployment.


### Activity history tabs — 9 November 2026

Activity history has All activity, Gallery, Colours & shade cards, Landing images, Products and Authorised dealers tabs. The shared `ACTIVITY_TABS` definition maps Gallery to project/photo/ad sections and Colours to colour/PDF sections. `GET /api/admin/history?tab=gallery` applies this group before the existing section, action, search and pagination filters. Omitting tab retains the old API behaviour; an unknown tab returns HTTP 400. Switching tabs resets filters and page; tab controls support keyboard arrows, Home and End. This changes only the private history view, not stored events or public content.


## 16. Individual accounts and logout addendum — 9 November 2026

Individual accounts and logout are included in the current architecture sections above; this implementation detail is retained for handover. `UsersManager.tsx` provides admin-only account creation, search, password resets and disable/enable controls. `user-types.ts` defines Admin, Customer, Architect and Builder roles. Top-bar and sidebar Logout controls revoke the admin session. `AccountAccess.tsx` and `public/assets/account-access.js` provide real role-aware public login/logout; `legacy-page.ts` removes the original fake sign-in handlers from the served template without rewriting the original HTML asset.

`src/admin/accounts.ts` owns authentication, user-management endpoints and session checks. The environment-configured admin remains a read-only recovery account; created admins can authenticate independently even if the environment password is later unset. Created passwords require 12–128 characters and use Node scrypt (64-byte derived keys, random 16-byte salts). No plaintext password is persisted, logged or returned. Usernames/emails are case-insensitively unique across both identifiers and the reserved environment username. Conflicts are rechecked after asynchronous hashing. Roles are fixed at creation; a role-change PATCH is rejected. There is no public self-registration or email reset service.

| Endpoint | Access / purpose |
| --- | --- |
| POST `/api/admin/login` | Environment admin or created active Admin credentials |
| GET `/api/admin/session` | Validated admin identity; safe public account fields only |
| POST `/api/admin/logout` | Origin-checked, idempotent cookie clearing and session revocation |
| GET / POST `/api/admin/users` | Admin only; list safe fields / create account |
| PATCH `/api/admin/users/:id` | Admin only; active flag and/or new password |
| POST `/api/auth/login` | Customer, Architect or Builder credentials; optional selected role must match |
| GET `/api/auth/session` | Current non-admin account only |
| POST `/api/auth/logout` | Origin-checked public-account logout |
| GET `/api/enquiries` | Admin-only; this is also reflected in the current API reference above |

Admin and public sessions use separate HttpOnly SameSite=Strict cookies (`areva_admin` / `areva_user`) and random 32-byte tokens in memory, with eight-hour expiry. Every protected request rechecks the current stored role, active flag and credential version. Password resets and disabling/enabling increment that version; old sessions stay invalid. Admin self-disabling and removing the last active admin are blocked. Environment credentials cannot be edited through the user API. Login limits apply across both login endpoints, with attempts counted before expensive asynchronous hashing. Server-side checks enforce all permissions independently of visible controls.

Private user records live in `users` inside `CONTENT_DATA_DIR/content.json`, alongside private adminHistory and public CMS content. `readContent()` strips both private areas. `saveUsers()` atomically writes accounts with their history events, and ordinary content/history saves preserve the latest account records. Fields are id, username, email, name, role, active, createdAt, updatedAt, passwordHash, passwordSalt and passwordVersion. The environment admin is synthesized from server settings, not stored as a password record. Role-management events are available under the Users history section in All activity.

The same persistent-disk and single-process limitations apply. This does not implement a PostgreSQL connector. The 11 November revision now includes `users`, `user_login_identifiers` and `activity_events`, with a one-time upgrade for the earlier 15-table design. The backend adapter and live-data import remain to be implemented. New public-account authentication does not make the existing sample-order/payment/loyalty demos into backend business systems. Split-origin deployments use a top-level backend sign-in page to allow first-party session cookies.

`tests/users.test.mjs` covers access denial for anonymous/non-admin requests, role/cookie separation, hashed storage, safe responses, duplicate identifiers/concurrent creation, password reset and disable revocation, old-client content saves, origin checks, audit actors, and restart persistence with the bootstrap password removed. Browser checks cover the actual creation/login/logout controls and responsive layouts.


## 17. PostgreSQL review and upgrade SQL

Use the [upgrade sequence](README.md#11-sql-setup-upgrades-and-runtime-integration) for existing installations and [read-only checks](database/review-checks.sql) after migration. Use the [current admin guide](ADMIN.md) for customer review moderation. The following dated notes describe previous releases.

## Security review — 14 November 2026

See [security-review.md](docs/security-review.md) for findings, implemented controls, validation and remaining production work. Source APIs/ZIPs now require admin authentication; enquiries are private durable JSON; public content is allowlisted; request limits and production browser headers are enforced; fresh SQL and migration 005 restrict application-table access. No live Supabase migration or deployment was performed. Warranty Registration now uses the separately documented demo entry flow; real OTP delivery remains deferred.


## Warranty Registration — 14 November 2026

See [the warranty guide](docs/warranty-registration.md) for routes, form fields, private receipt handling, admin search, scoped demo sessions and migration 006. Fresh SQL includes 20 tables. Runtime registrations persist on the existing private volume; neither SQL connectivity nor Meta WhatsApp delivery is active. Demo entries remain unverified and pending review.


## Warranty review controls — 15 November 2026

The admin registration view supports manual approval/rejection/information requests with confirmation, notes, authenticated reviewer/time, private review history and stale-write protection. Search now combines product/status filters with inclusive registration-date (IST) or purchase-date ranges. Migration 007 adds review metadata and adjusts the approval guard without marking demo phones verified. Runtime storage remains private JSON; no live database or provider integration is changed.


## Final warranty decisions and decision PDFs — 15 November 2026

Final Approved/Rejected decisions save before the dialog closes and the PDF download begins. The backend blocks further review changes; pending/information-needed records remain editable. PDFKit/fontkit and local licensed Noto fonts generate branded, multi-page private reports from saved record/review snapshots. The original receipt stays separate. Admin-only report endpoints recheck access and limit jobs; failed downloads preserve the decision and can be retried. Migration 008 adds matching SQL finality without a new table. The live database, OTP provider and deployment were not modified by this local implementation.

## Certifications and documents — 15 November 2026

Admin-managed document cards replace the example certification cards. Heading/description/type, label, issuer/reference, issue/validity dates, linked products and up to five PDFs are supported. Public cards and per-product downloads share one renderer, while hidden cards are excluded from public content. Uploaded PDFs are public attachments rather than private warranty receipts. JSON storage remains active; SQL migration 009 prepares three restricted tables (23 total). See [the guide](docs/certifications-and-documents.md) for validation, lifecycle and import mapping.

## Admin navigation and five-minute inactivity — 15 November 2026

The sidebar is independently scrollable on desktop; mobile retains its two-column top navigation. Backend admin sessions enforce five-minute inactivity expiry and the existing eight-hour absolute cap. Trusted UI input triggers bounded activity heartbeats; ordinary background API requests do not refresh sessions. The frontend clears private workspace/editor state on expiry and coordinates activity/sign-out across tabs with a separate non-secret session identifier. Scoped idle logout cannot revoke or clear a newer login; manual logout retains cookie clearing. Other account and warranty-entry session rules are unchanged. See [the session guide](docs/admin-navigation-and-sessions.md) and `tests/admin-idle.test.mjs`. No SQL schema or live database changes are required.

## Gallery design and categories — 16 November 2026

Public/admin Gallery tabs are Projects, Ads & Campaigns and Customer Reviews, with a highlighted selection. Project cards show the first photo, category badge, title/description and album action. Shared Interior/Exterior/Textures/Waterproofing/Commercial/Other categories support public/admin filtering. Existing projects default to Other; old clients preserve saved categories. Migration 010 prepares the corresponding SQL column/index without adding tables or changing live storage. See [the Gallery guide](docs/gallery-project-categories.md).

## Explore Areva resource hub — 16 November 2026

About Areva (`#about`) uses a shared React/server-rendered six-card resource hub. Company history moves to a distinct `#our-story` view with original content/style retained; documents (`#certs`) also have their own view. Cards link to story, dealers (`#portals`), documents, Customer Care (`#contact`), top-level Warranty Registration and secured admin access. React links resolve against the configured content backend for split deployments. Hash navigation, history, focus and active About links handle the new views. No database/authentication model changes are required. See [docs/explore-areva.md](docs/explore-areva.md) for routing and validation.

## Shared page headers, official logo and warranty entry phone — 17 November 2026

Public banners (except Home and Products) now share gradient, Georgia heading sizes and copy typography. Public/admin navigation and sign-in share the official Areva logo. Warranty purchase invoice number and purchase date appear together; `loginMobile` is a server-session snapshot shown in admin search/details and private PDFs. Existing JSON uses the saved mobile as fallback. Prepared SQL migration 011 backfills the new `login_mobile` column without changing final reviews. See [the header guide](docs/shared-brand-and-page-headers.md) and [warranty guide](docs/warranty-registration.md).


## Maintenance review — 18 November 2026

The current stack, JSON persistence, production dependency split and Render Web Service setup are documented in [README.md](README.md). See [the review findings](docs/code-review-2026-11-18.md) for the contact validation fix, prepared migration 012, read-only SQL checks and remaining limitations. Historical sections above do not imply an active PostgreSQL adapter or a live deployment.


## Building photos and warranty terms — 22 November 2026

See [the feature guide](docs/building-photos-and-warranty-terms.md) for private building photos in warranty registration, product-type warranty document assignments, product-editor PDF upload, badge navigation and prepared SQL migration 013. Existing table count stays at 23, runtime storage stays private JSON and no live database is changed.

## Customer warranty history — 22 November 2026

Warranty entry opens My registrations after mobile/demo code entry. Only records whose full references are supplied and whose login phone matches the current session are returned; phone entry alone cannot enumerate records. New references are remembered in the browser, and prior references can be entered manually. History shows minimal product/date/status summaries, preserves unfinished drafts and offers new registration. Prepared migration 014 adds the login-phone/created-date index and the private warranty_history_access table. Successful lookups aggregate registration IDs, hashed session identifiers, first/last access timestamps and counts in private warranty-history-access.json. Raw tokens and purchase details are excluded. Audit retention is bounded to 90 days and 10,000 rows; warranty registrations are preserved. Runtime remains JSON and real WhatsApp verification is not enabled. See [the customer history guide](docs/customer-warranty-history.md).

# Website administration

Open `/admin` to manage the website. For a new computer or server, first follow
[the full-project installation guide](README.md#5-install-the-full-project-linux-macos-and-windows).
The admin interface has **nine sections**:

| Section                      | What you can manage                                                                                        | Public result                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Certifications and documents | Published PDF cards, descriptions, attachments and product/category applicability                          | Certifications, product downloads and warranty terms      |
| Warranty registrations       | Search purchases, inspect private receipts/building photos, review applications and download decision PDFs | Reference-authorized customer history and approved PDFs   |
| Users                        | Create Admin, Customer, Architect and Builder accounts; disable/enable and reset passwords                 | Role-scoped sign-in; account administration stays private |
| Activity history             | Saved actions, upload names and update dates                                                               | Admin only                                                |
| Gallery                      | Project/category albums, digital/social ads and customer reviews                                           | Public Gallery tabs                                       |
| Colours & shade cards        | Exact shade values, explicit families/tones and reference PDFs                                             | Colour library and painting palette                       |
| Landing images               | JPEG/PNG/WebP slides, captions, subtitles and order                                                        | Homepage carousel and React hero                          |
| Products                     | Images, descriptions, technical/calculator fields, warranty terms and QR exports                           | Catalogue, permanent product details and calculator       |
| Authorised dealers           | Business/contact/address/PIN details and service badges                                                    | Dealer search and enquiry routing                         |

Website-content edits are staged in the browser workspace. Select **Apply to
workspace**, then **Save changes** to publish the accepted revision. An editor
with **Save to website** can publish directly. The Users and Warranty review
actions use their own protected APIs; they are saved independently of a pending
website-content revision.

**Certifications and documents** is the landing section after sign-in.
Existing visitors can reload to see published updates; React views also refresh
on window focus. Simultaneous CMS saves use revision checks. Keep at least one
product for the calculator. With no custom landing images, the original homepage
slides remain available.

Coverage, material unit, area calculation and recommended coats are managed under
**Products → Edit** and feed the same public calculator. There is no separate
Paint coverage tab or configured product-pricing backend.

After saving, use **Products → QR code** to copy the permanent product link or
download PNG/SVG artwork. Product IDs must stay available for printed packaging;
set the permanent public domain before printing. See [QR setup](docs/product-qr-codes.md).

## Start and sign in

1. Use Node.js 24 and install dependencies with `npm ci`.
2. Set `ADMIN_PASSWORD` in the server environment or an ignored `.env` file to a unique password of at least 12 characters. Never commit a real password. Without it, the server-configured admin login is disabled. Existing created admin accounts can still sign in; if none exist, administration stays disabled.
3. Run `npm run dev`, then open `/admin`. Sign in with username `admin` (or your `ADMIN_USERNAME`) and the configured password.

Authentication uses an HttpOnly, SameSite=Strict cookie, an eight-hour maximum session age, a five-minute admin inactivity limit and a login attempt limit. Sessions expire when the server restarts. Use HTTPS when deployed publicly. Render is detected automatically through its platform-provided `RENDER=true` variable and trusts one proxy hop. On other hosts, if HTTPS terminates at a trusted reverse proxy, configure Express proxy trust via `TRUST_PROXY_HOPS` (for example `1` for exactly one trusted proxy) so secure cookies and origin checks use the correct protocol. Do not enable proxy trust on a server directly accessible by untrusted clients.

A development-only test login (ignored in production) is available only when explicitly enabled with `ADMIN_TEST_LOGIN=true` and no `ADMIN_PASSWORD` is configured. Normal administration requires a unique configured password. This remains the server-configured recovery/admin account. Additional individual accounts are managed in Users; password recovery is performed by an admin reset rather than an email recovery service.

## Storage and deployment

Content is saved atomically to `.local/content/content.json`; uploaded images go in `.local/content/uploads/`. Set `CONTENT_DATA_DIR` to an absolute path on a persistent volume in production. Back up this directory. It is ignored by Git and must remain outside any publicly served directory. This implementation is intended for one Node server process with a writable disk; use a shared database/object store before scaling to multiple replicas or deploying on an ephemeral filesystem.

The initial admin catalog preserves all 18 products and 13 dealers from the default embedded website. Product images embedded in the original HTML remain accessible through `/api/content/legacy-image/:index`. Existing calculator coverage is retained, including the 50 sq ft/L moisture coating. Products absent from the original calculator use the React catalog's coverage when available, otherwise coverage is marked **Not set** (stored as zero) and the product is excluded from estimates until an admin configures it. Prices are not managed here; the embedded calculator directs visitors to a dealer instead of inventing an estimate for newly added products.

CMS saves update private JSON rather than rewrite the public template on disk. Each served HTML response receives saved content; React views consume the same `/api/content` snapshot. Source ZIPs are generated on demand from the maintained code/assets, exclude customer data and require admin authorization for web downloads. They are not a backup of the private content directory.

## Validation

- `npm run lint` — TypeScript checks.
- `npx vite build` — frontend build without rewriting tracked ZIP downloads.
- `node --import tsx --test tests/admin.test.mjs` — starts an isolated server and temporary storage, checks sign-in and access control, file validation, content validation, revision conflicts, public products/dealers/calculator, escaped HTML output, logout and persistence across server restarts.

Local server/browser checks may require the cloud command sandbox's supported escalation mechanism.

## Render deployment and temporary test login

A plain `Not Found` at both `/admin` and `/api/health` indicates that Render is not serving the current Express application. Use a **Node Web Service**, not a Static Site: admin authentication, saving and uploads require the backend. A static-site rewrite alone will not enable these functions.

For an existing Web Service, select the repository's `main` branch, set the build command to `npm ci --include=dev && npm run build`, and the start command to `npm start`. Set `NODE_ENV=production` and `TRUST_PROXY_HOPS=1` behind Render's proxy, then deploy the latest commit. After deployment, `/api/health` must return JSON and `/admin` must show the login form. If this is currently a Static Site, create a Web Service and use its URL; editing this repository cannot change an existing Render service's type.

For temporary testing, set `ADMIN_TEST_LOGIN=true` in Render's Environment settings and leave `ADMIN_PASSWORD` unset or empty. Sign in with username **admin** and password **ArevaTest2026!**. These are public testing credentials; do not enable them for a site containing real customer data. To disable the test login, set `ADMIN_TEST_LOGIN=false` and set a unique `ADMIN_PASSWORD` of at least 12 characters. `ADMIN_USERNAME` defaults to `admin`; a configured password always takes precedence over the test password. Redeploy/restart after changing environment settings.

`render.yaml` supplies an optional Blueprint for a Node Web Service with a persistent disk. Its `starter` service and disk require a paid Render plan. It keeps testing login disabled until you explicitly enable it. For a free Web Service, configure the build/start commands manually and note that saved content and uploads will not survive redeploys without external persistent storage. Adding this file does not automatically reconfigure an existing Render service or trigger a Blueprint deployment.

If sign-in reports **Cross-origin requests are not allowed** on Render, redeploy the proxy-detection fix or set `TRUST_PROXY_HOPS=1` in the service Environment settings and restart. The browser uses HTTPS while the application receives HTTP from Render; proxy trust restores the correct external protocol without disabling origin protection.

## Colours, search and PDF shade cards

Open **Colours & shade cards** in `/admin`. Add individual names, unique colour codes, six-digit HEX values (for example `#B3CCD5`), a colour family and optional tone tags. The built-in palette has 892 unique shade keys across ten PDF cards. The editor supports 19 families. Keep the printed code for display when it differs from a shade’s unique key. Choose which shades to publish, then save. Hiding a shade keeps it available for later edits.

**All Shades** shows the whole library. The **Cool, Dark, Light, Pastel, Vibrant, Warm** filters show counts and allow overlapping tags, so one shade can be both Warm and Light. Admin and the public visualizer use the same families, search and filters. Search the library by name or code, edit existing colours, or remove colours while retaining at least one. Select **Apply to workspace** and **Save changes** to update the public website's searchable palette and React visualizers.

The public Colour Visualizer places **THE AREVA COLOUR COLLECTION**, **Explore the Colour Spectrum** and its description immediately below the page banner. Its original-shade total uses the current saved library size. On desktop, the room preview and shade browser share one two-column workspace: families, search, tones and shade cards start beside the room controls, with a compact Painting with label for the current shade. The extra room-introduction paragraph and separate selected-shade/share card are removed. Saving shades remains available on the swatch hearts; React quotation/export actions sit with the room toolbar. On narrow screens the panels stack. The same layout is used by both public renderers.

Select the **PDF upload colour family** and optional tone tags, then upload a PDF shade card up to 5 MB. Choose **All Shades** for a mixed-family document. Each saved PDF also has editable family/tone fields. Public downloads appear in the matching family (general PDFs remain available in every family). The PDF is retained as a downloadable reference, and the browser reads selectable text from up to 50 pages to build an import preview. Each import row must explicitly contain a colour name, code and HEX value, such as `Coastal Mist | AR901 | #B3CCD5`. Commas, tabs and whitespace-separated rows are also supported. Rows without family/tone columns use the selected **Import defaults**; optionally use `Golden Dawn | AR950 | #F6D24A | Yellows | Warm+Light` to supply metadata per row. Review and edit the detected names/codes, families and tone tags, remove unwanted rows, then choose **Add reviewed colours** and **Save changes**. Existing codes are skipped instead of being overwritten. You can also paste rows directly into the import field.

Scanned/image-only, encrypted, or visually arranged PDF swatches may not produce usable rows. These PDFs remain reference downloads; add their colours manually using the manufacturer's HEX values. The importer does not infer HEX values from photographs, printed swatches or names. PDF processing runs in a lazily loaded browser worker. Uploaded PDFs are served as downloads. Titles, colour records and PDF links persist with the site's existing content storage; old six-family records receive a compatibility grouping based on their saved HEX, without changing shade names, codes or HEX values. Admins can review and correct that initial grouping. New entries use explicit admin metadata; no additional shades are invented.

SQL deployments created before this change need `database/migrations/002-shade-families-and-tones.sql` once. It detects an existing `areva` or `public` schema and stops if both contain a colour table; fresh installations already include these columns. This does not connect the current JSON-backed site to SQL.

Limits: 5,000 colours and 50 shade-card PDFs. Downloads are public after saving. Removing a PDF from the list removes its published link; the uploaded file remains on disk, like uploaded product images. Use `node --import tsx --test tests/admin.test.mjs tests/colour-import.test.mjs` to run the palette/import regression checks.

## Publishing landing images and using the public site

The landing-image editor now has **Save to website**, which checks that the image loads and publishes it immediately. **Apply to workspace** keeps a draft and still requires the footer's **Save changes** button. An “unsaved changes” notice means the public site has not been updated. Broken image links are blocked before publishing; an “Image unavailable” card means you must edit the entry and upload the file again. The server also rejects references to missing uploaded files.

After a successful save, use **Open updated homepage**. An already-open homepage on the same Web Service refreshes its embedded content when another admin tab publishes a new revision. Returning focus to a public tab also checks for updates. Uploaded files and content still require the persistent disk described above to survive Render redeployments.

The existing `areva-paint-new.onrender.com` Static Site now reads public content and the embedded homepage from `https://areva-paint-new-admin.onrender.com`, so both deployed portals use the same store. Uploaded image and PDF URLs resolve against that backend. Deploy the latest commit on **both** Render services for this connection to take effect. Other deployments can set `VITE_CONTENT_ORIGIN` to their backend origin at build time; otherwise the frontend uses its own origin. Administration remains on the Web Service.

Landing and product image uploads support JPEG, PNG and WebP files up to **25 MB**. The image upload endpoint allows 36 MB of JSON to accommodate base64 encoding; other JSON requests retain their existing limits. PDF shade cards remain limited to 5 MB. For landing slides, only the image is required: caption/alt text, subtitle and recommended product are optional. An image-only slide does not show an empty caption box.

## Project photo gallery

The public **Gallery → Projects** tab opens real project albums, separate from the room colour visualizer. In **Admin → Gallery → Projects**, choose **Add project**, enter a project name and upload photos or videos. Select JPEG, PNG, WebP, MP4 or WebM files up to 25 MiB each, with up to 20 items per project and 100 projects. Location, project description and individual captions are optional. Use **Use as cover**, **Move earlier** and the remove control to arrange the album.

Select **Save project to website** to publish directly, or **Apply to workspace** followed by the footer's **Save changes**. New or changed albums appear first. Unrelated product or dealer changes do not change gallery ordering. Public visitors can open each project to browse photos, videos, captions and thumbnails, using arrows or the keyboard. The Gallery tab remains available with a simple empty state until the first project is published. Existing saved content upgrades automatically to an empty project list without changing products, colours or landing slides.

Removing a project from the admin list stages its removal until **Save changes**. Uploaded files remain on disk, matching existing image storage behaviour. The same persistent storage and shared-backend settings apply. Run `node --import tsx --test tests/project-gallery.test.mjs` after building to check publication, validation, ordering, upgrades and persistence.

## Corporate reference layout

The supplied four-page concept now guides the public website's violet/gold theme, serif headings, home solution links and horizontal product specification cards. Home, Products, Colour Visualizer and Paint Calculator have separate views; Gallery stays in the main navigation, with services, company details, dealers, documents, contact and administration under **More**. Existing section links and enquiry prefills open the appropriate view. Product specifications and photography continue to come from the admin content store; the reference's sample products, coverage values and warranty claims do not replace saved catalogue data.

Selecting a product type opens its own category page (for example, `#products/interior`) with a category heading and filtered collection. Refresh and browser Back/Forward preserve that selection; **All product types** and the main **Products** link return to the same image-based category section on Home (`#solutions`). This single section contains all nine categories; **View all products** (`#products/all`) opens the complete catalogue. Product rows show the details first, followed by a round Areva/name badge. Upload a PDF under **Specifications** when creating or editing a product. **View specifications & photo** opens that PDF in a dialog. Without an upload the page tries published product or category literature, then the photo and details. Close with Cancel, × or Escape to stay on the product page. Mobile layouts keep the same text-then-badge order.

The round product visual starts with the Areva/product name and automatically switches between the name and saved product photograph every **5 seconds**. Click or tap to change the face immediately and restart the five-second delay; Enter and Space also work. Category changes start again with the name. Images keep their proportions, and failed or missing photos leave the name visible. Automatic changes pause in hidden tabs and with reduced-motion settings; manual switching remains available and becomes instant for reduced motion.

Both calculators offer a 0–30% safety allowance, defaulting to the existing 10%. Quotes include the selected allowance. Camera capture stops when leaving the public visualizer view. The optional React Studio retains its existing tools with the same corporate colour theme. For local review, run `npm run dev` and open the server on port 3000; use the public navigation and `/admin` with your configured credentials.

## Gallery Ads

Use **Admin → Gallery → Ads → Add ad** to add a campaign. Choose **Digital** or **Social media**, enter a title and add an image or video, an HTTPS video/post/campaign link, or both. Description is optional. JPEG, PNG, WebP, MP4 and WebM files support **25 MiB** each; up to 100 ads can be saved. **Save ad to website** saves directly; **Apply to workspace** and the footer's **Save changes** can be used to stage edits. Deletion is staged until saving.

Customers find these under **Gallery → Ads**, with **All**, **Digital** and **Social media** filters. Image creatives open in a full preview; configured video/post links open in a new tab. New or edited ads appear first. Existing projects, landing images and product data are preserved, including when an older admin client saves content without the Ads field. Run `node --import tsx --test tests/gallery-ads.test.mjs` to check validation, publication, safe rendering, compatibility and persistence.

## Gallery Reviews

1. Customers open **Gallery → Customer Reviews** or `/review`, choose a product, enter contact details and place, and give a rating from 1 to 5. A comment and up to four JPEG, PNG, WebP, MP4 or WebM files are optional. The combined limit is 20 MiB.
2. Open **Admin → Gallery → Reviews**. Check the pending submission and preview each attachment. Check the comment and media for personal information before approval.
3. Choose **Approve** or **Reject**. Decisions take effect immediately, separately from **Save changes**. Pending and rejected items stay private.
4. Check the public gallery. Approved ratings and media are visible. The name and comment each need permission. For an older approved review, confirm missing permissions only after obtaining the customer’s consent. Phone, email, place and product remain private.

Back up `customer-reviews.json` and `review-media/` together under `CONTENT_DATA_DIR`. Keep both outside public folders. A redeploy on temporary storage can erase them.

## Homepage campaign hero

The opening homepage hero uses a shared live heading and working Products/Colour Visualizer links over a locally served, compressed room-and-paint background. The admin-managed landing carousel appears directly below it under **Latest from Areva**. Uploading or reordering Landing images changes that carousel; it does not replace the designed opening hero. The same opening hero appears in React Studio, followed by its existing room-preview and shade controls.

## Admin-only update dates and history

Open **Activity history** to review successful sign-ins/sign-outs, image/PDF uploads, saved additions, edits, deletions, reordering and website saves. Choose **Gallery**, **Colours & shade cards**, **Landing images**, **Products** or **Authorised dealers** to see only that area’s history. Gallery includes projects, photos and ads; Colours & shade cards includes colour and PDF events. **All activity** also includes account events, general uploads and website-save summaries. Search by entry, filename or admin username, filter by action and browse pages within the selected tab. Gallery and Colours offer an extra activity-type filter. Switching tabs resets the filters and returns to the first page. Each event shows its exact local date/time and relative age (for example **3 days ago**), the signed-in admin username, changed field names and the website revision where applicable. Passwords, session tokens and complete before/after customer records are not logged.

Content cards/rows show **Updated … ago**. Hover the age for an exact timestamp. Gallery dates already known before this feature remain usable; other older entries show **Not tracked yet** until a meaningful saved change occurs. Tracking starts on deployment/use; past actions cannot be reconstructed. Unsaved drafts and failed validation/conflict attempts are not recorded as changes. Uploading logs a file event immediately; a separate saved entry is required to publish it.

History is generated by the server and stored in a private `adminHistory` area of `CONTENT_DATA_DIR/content.json`. Content and its save-history events are written together with the existing atomic rename. Public content/HTML and even the admin content payload omit that private area; only authenticated **GET /api/admin/history** returns it. There is no UI/API for editing or clearing history. Operator filesystem access can still alter the file, so this is operational history, not a tamper-proof compliance log.

The same persistent disk/backup requirements apply. Keep the entire content file when backing up; a future PostgreSQL migration must preserve history separately from public CMS data. The history is not silently trimmed. It follows the current single-process JSON store model. Separate created admin accounts are identified by their own username. If several people share the same credentials, history cannot distinguish those people. Run `node --import tsx --test tests/admin-history.test.mjs` for privacy, change detection, filtering, revision conflicts and restart checks.

## Product technical fields and warranty

In **Products**, choose **Add product** or **Edit** and select **Save product to website**. The editor stays open if validation or saving fails. When other edits are pending, **Save all changes to website** publishes the full workspace. To defer publication, choose **Keep in workspace only**. Drafts exist only in this browser tab until you select **Save changes**. Save before refreshing or leaving the page to enable QR downloads.

**Products → Edit** configures the complete public product record: free-text finish/sheen, description/tagline, coverage text/range, dilution, drying and recoat times, thinner/cleaning medium, comma-separated bases, comma-separated display packing, numeric calculator pack sizes, recommended surfaces, application/preparation, VOC level, washability, tintable/featured flags and warranty years/label. All products use length × width in feet. Numeric coverage, material unit, coats and allowance determine the quantity. Floor products use a single coat. Zero numeric coverage excludes a product from estimates; free-text coverage does not change calculations. Packing display labels may include units or descriptions; the calculator still uses its separate positive numeric sizes.

Bases preserve text such as `017`. Display packing falls back to numeric sizes and units when empty. Optional blank display fields are omitted or use their existing defaults. The product summary and specifications/photo view use the saved details in both public renderers. Positive warranty years show a gold badge in the upper-right of the dark product summary, with only the duration and configured warranty label. Zero hides the badge; an empty label uses **Performance warranty***. Existing records and five-second product photo/name flipping remain supported. An older client that omits the new optional technical properties preserves their saved values; explicitly empty strings/lists clear them.

SQL installations need `database/migrations/004-product-display-details.sql` once. It adds `coverage_text`, `dilution`, `bases`, `packing`, `warranty_label` and makes `sheen` free text up to 100 characters. It reuses existing `warranty_years`, numeric pack-size and calculator columns. Fresh schema/setup already includes the changes; no live SQL connection or migration is performed by the UI. Check with `node --import tsx --test tests/product-details.test.mjs`.

## Product category illustrations

The public product-category hub uses nine image-first cards configured in `src/data/categoryArt.ts`, with each full-width photo above a white title/description panel. The hub has a light grey background, purple/gold serif section heading and bold sans-serif card titles; the responsive grid uses four, two or one column. Each selected range now opens a separate full-width photo banner with a white-and-gold heading, four descriptive feature icons, **Explore Products** (scrolls/focuses that range) and **All categories** (returns to the hub). The banners use `src/data/categoryLandings.ts`, shared `CategoryLandingHero.tsx` markup and local `landing-*.webp` scenes. Both renderers share the design, with a stacked mobile composition. The Wall Putty & Primers banner uses a separate branded image with AREVA PAINTS printed on the painter’s back. These decorative category illustrations do not replace individual product photographs managed in **Products**; specifications, enquiries and the five-second product-photo flip remain in place. No database or Supabase change is needed for these banners.

Select **Special Products** in the product editor’s Category dropdown to list a new or existing item at `#products/special-products` after saving.

The selected product range is highlighted in purple in the category links above its landing banner. All nine ranges are available there; selecting another changes its banner and product list. On narrow screens, the links scroll horizontally and automatically reveal the selected range. The main HTML site's category links also preserve direct URLs and browser Back/Forward behaviour. React Studio uses the same navigation and selected styling with its existing state-based category selection.

The main **Products** navigation opens the **Interior Paints** landing banner by default, with that category highlighted. The home-page **Solutions for every surface** cards and **All categories** button still open the category hub; **View all products** still opens the complete catalogue.

## Public page backgrounds

The public **Services** cards use decorative gradient panels above white text areas, matching the supplied warm pink/purple, cyan/blue/violet and mint/green/blue reference. All four services retain their descriptions and **Book this** actions. The scoped rules in `public/assets/landing-theme.css` use four, two or one column according to screen width; the existing booking form and WhatsApp handoff remain in place. No content or database changes are needed.

Only the header banners of the visualizer, calculator, gallery, services, About, authorised dealers, documents and Contact use the purple → magenta → orange gradient in `public/assets/page-gradient.css`. Content below uses a light background with the existing cards and forms. Home, Products (including category photos and banners), the navigation header and admin portal keep their previous appearance. Both public renderers use the shared header treatment; no database migration is needed.

## Users, roles and logout

A **Logout** button appears in the top bar and sidebar. It invalidates the current admin session and clears its cookie; unsaved content prompts before leaving. **Users → Create user** is available only after admin sign-in. Enter full name, unique username, optional email, role and an initial password of 12–128 characters. Share credentials privately. Only admins can create accounts; there is no public registration endpoint.

| Role      | Sign-in location      | Permissions                                           |
| --------- | --------------------- | ----------------------------------------------------- |
| Admin     | Admin tab or `/admin` | Manage website content, history and all created users |
| Customer  | Public Customer tab   | Sign in to own account; no admin access               |
| Architect | Public Architect tab  | Sign in to own account; no admin access               |
| Builder   | Public Builder tab    | Sign in to own account; no admin access               |

Created accounts can use their username or optional email, case-insensitively. The selected public account type must match the stored role. The Admin tab opens the dedicated admin portal. Public sign-in now checks real server credentials instead of the template's demo login. This does not add order fulfilment, saved cross-device project data or payments to the public account welcome screen.

Created accounts are stored privately in the existing content file, with a separate random salt and scrypt-derived password hash. Passwords cannot be viewed after creation and are never returned by user-list/session APIs. Content saves, uploads and history preserve these private records. No user list, hashes or salts are included in public content. The user limit is 200 created accounts, in addition to the existing server-configured admin. This feature uses the current JSON store; it does not connect PostgreSQL.

Admins can disable/enable accounts and reset passwords. These actions invalidate existing sessions immediately; re-enabling does not revive old sessions. You cannot disable your own account or the last active admin. The server-configured admin stays reserved and read-only in Users: change its credentials in server settings. A created admin who resets their own password is returned to sign-in. Admin sessions expire after five minutes without interaction, eight hours at most, or server restart; other account roles retain the existing eight-hour limit. User creation and account-management changes are recorded in private Activity history under Users, with the actual acting admin username.

Both the HTML site and React Studio support account sign-in/logout. In a split Static Site/backend deployment, sign-in opens the backend site at top level so browser restrictions on third-party cookies do not turn login into a false success. Administration remains on the backend. Viewing the enquiry list (`GET /api/enquiries`) now also requires an admin session; public enquiry submission is unchanged.

Back up the entire content file and keep its persistent disk. Existing created accounts survive restarts/redeployments only when that storage survives. Future PostgreSQL migration must include private user credentials/roles and session-revocation versions, alongside the separate activity events. Run `node --import tsx --test tests/users.test.mjs` for authorization, role separation, password storage, collision checks, session revocation, privacy and restart checks.

## Security and operations review (14 November 2026)

See [security-review.md](docs/security-review.md). Admin/auth writes require JSON and same-origin browser requests; upload authentication runs before large request parsing. Production ignores `ADMIN_TEST_LOGIN`. Source manifests and every ZIP path now require admin authentication. Session expiry, role separation, user disable/reset revocation and existing save-conflict protection remain in place.

Enquiries submitted to the API now persist privately in `CONTENT_DATA_DIR/enquiries.json`, with validated contact fields, UUID ticket IDs and a five-request/15-minute per-IP limit. There is no automatic SMS/email delivery. Include this file with the full private content file and uploads in backups. Existing process-memory enquiries cannot be recovered retrospectively. Image/PDF uploads share a configurable 512 MiB budget; capacity errors preserve existing media and require an operator to review storage.

Use one Node process with persistent private storage. Session/rate-limit maps are local to that process. The SQL schema and migration 005 include private-access guardrails, but no database connection or live migration was performed. Changing a SQL file alone does not move the site's records. Warranty Registration now has a separately documented demo-only entry flow; real OTP delivery remains deferred.

## Warranty registrations

Open **Warranty registrations** to search the private registration table by reference, customer/mobile, product/type, dealer/invoice, batch, site or notes. Filter by product type and select **View details** to read all fields and download the private purchase receipt. This view is separate from CMS Save changes. New demo entries start pending review. Admins can now record a manual purchase decision while leaving mobile verification unchanged; certificates are not generated.

The public **Warranty Registration** tab opens `/warranty`: mobile → displayed demo code **123456** → full product/dealer/site form → required private receipt → reference confirmation. No SMS/WhatsApp message is sent. Back up `warranties.json`, `warranty-uploads.json` and `warranty-receipts/` under the persistent data directory. Fresh SQL now has 20 tables; existing 19-table installations need migration 006. The website still uses JSON until the database adapter is implemented. See [warranty-registration.md](docs/warranty-registration.md) for all fields, guardrails, configuration and the later Meta integration.

### Warranty approvals and date filters — 15 November 2026

In **Warranty registrations → View / review → Review & approval**, choose a decision and add notes. Approving requires confirmation that the purchase and private receipt have been reviewed; a missing receipt blocks approval. Rejection and information requests require a reason. Save the review using the decision button. The record shows its actual status, reviewer/time and review history. Demo OTP flags stay unverified even after manual approval, and no notification or warranty start date is generated.

Use **Review status**, **Date field**, **From date** and **To date** alongside search/product type. Registration-date boundaries are inclusive in IST; Purchase date filters use the saved purchase date. Either date can be open-ended; Reset filters clears all selections. Existing SQL databases that already have migration 006 need **007-warranty-review-and-filters.sql** once; current runtime data continues to use the private JSON store.

### Final decisions and PDFs — 15 November 2026

Saving **Approved** or **Rejected** now closes the details dialog and returns to the registrations list, with automatic Decision PDF download. Final records show **View details** and **Decision PDF**; the decision form is no longer shown and further status/note edits are blocked by the backend. Pending review/Needs information remain reviewable. The PDF contains all saved registration details, decision/review notes, reviewer/time and history. Receipts remain separate private downloads. If generation fails, the decision stays saved and **Download decision PDF** can be retried from the confirmation banner or record. Existing SQL installations after migration 007 need migration 008; fresh setup includes it.

## Certifications and documents

Open **Certifications and documents → Add document** to create a card with heading, description, type, optional issuer/reference/dates, linked products and up to five PDFs (5 MiB each). **Save document card** saves immediately; use **Show on website** to publish/hide it. Arrows and removal are saved with **Save changes**. Public cards and product download links use the same saved data. Uploads have public URLs; private warranty receipts remain separate. See [the documents guide](docs/certifications-and-documents.md).

## Sidebar navigation and inactivity sign-out

The desktop sidebar scrolls vertically to reach every section and the logout controls, including on short screens. On small screens, the navigation stays at the top and wraps into two columns. Admins are signed out after **five minutes without interaction**, even with an editor open or unsaved changes. Keyboard, pointer, touch and wheel activity extend the idle deadline; background content/history/session requests do not. Tabs sharing the same admin session coordinate activity and sign-out. Returning after a sleeping or backgrounded tab checks expiry before accepting new activity. Sign in again after automatic sign-out; unsaved edits are discarded. See [the session guide](docs/admin-navigation-and-sessions.md).

## Gallery categories and cards

In **Gallery → Projects**, assign Interior, Exterior, Textures, Waterproofing, Commercial or Other. The cover photo appears above the name and description, with a category badge. Search or filter projects by category. **Save project to website** updates the public card and filters in both website views. Existing albums default to Other until assigned. Ads & Campaigns and Customer Reviews remain alongside Projects. See [the Gallery guide](docs/gallery-project-categories.md).

## Public Explore Areva navigation

The public **About Areva** page is a resource hub. Resource Centre opens your published document cards; Dealer Network opens the existing directory; Warranty & Support opens `/warranty`; Partner Login opens the secured `/admin` portal. The original story remains at `#our-story`. No new account role or admin configuration section is introduced. See [the guide](docs/explore-areva.md).

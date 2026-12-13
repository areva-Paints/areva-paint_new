# Areva Paints SQL database layout

The running Node server uses private JSON and file storage. PostgreSQL is a prepared design. Creating tables alone does not move the website’s content or switch its storage. Back up the complete [data directory](../README.md#9-current-data-files-uploads-and-backups) before changing hosting or storage.

## Installation and upgrades

- For a new PostgreSQL installation, run [schema.sql](../database/schema.sql) followed by [seed-categories.sql](../database/seed-categories.sql). The seed supplies nine categories, including Special Products.
- For a new Supabase installation, follow [Supabase setup](supabase-setup.md) and use the generated setup file once.
- For an existing installation, back it up, identify the last applied [numbered migration](../database/migrations/) and rehearse only the missing migrations in order. Do not run fresh setup over existing data. Migration 015 updates area calculations. Migration 016 adds product PDFs, colour visibility, printed codes and review moderation. It stops when both schemas contain an installation.
- Run [review-checks.sql](../database/review-checks.sql) as the owner. Investigate missing tables, disabled row security, direct API-role grants or integrity warnings before importing data.

## Main tables and their columns

The fresh schema contains **26 tables, 246 columns, 17 foreign keys and 63 indexes**. Each link opens the full column dictionary, including nullability and defaults.

| Table | Responsibility |
| --- | --- |
| [`categories`](../README.md#table-categories) | Stable catalogue groups used by products and category navigation. |
| [`products`](../README.md#table-products) | Product identity, length × width calculation settings and optional uploaded specification PDF. |
| [`product_pack_sizes`](../README.md#table-product-pack-sizes) | Ordered numeric packs used by quantity calculations, separate from display packing text. |
| [`product_surfaces`](../README.md#table-product-surfaces) | Ordered recommended surfaces for each product. |
| [`dealers`](../README.md#table-dealers) | Public dealer contact snapshots with format and digit-count validation. |
| [`dealer_badges`](../README.md#table-dealer-badges) | Ordered dealer labels shown beside public contact details. |
| [`landing_images`](../README.md#table-landing-images) | Ordered CMS campaign images and optional captions. |
| [`colours`](../README.md#table-colours) | Shade codes are unique selection keys. Printed codes may repeat. Only published shades are visible. |
| [`colour_pairings`](../README.md#table-colour-pairings) | Ordered complementary HEX values; these are not colour-code foreign keys. |
| [`shade_cards`](../README.md#table-shade-cards) | Public PDF shade references with family/tone filters. |
| [`gallery_projects`](../README.md#table-gallery-projects) | Categorized project cards with stable identity and server-owned timestamps. |
| [`gallery_photos`](../README.md#table-gallery-photos) | Ordered project photos or videos. image_url also accepts MP4 and WebM paths. |
| [`gallery_ads`](../README.md#table-gallery-ads) | Digital/social campaign cards with optional image or video paths and HTTPS destinations. |
| [`gallery_reviews`](../README.md#table-gallery-reviews) | Legacy admin testimonials retained privately. Never infer approval or consent from these rows. |
| [`customer_reviews`](../README.md#table-customer-reviews) | Private customer submissions. Keep product snapshots after catalogue edits. Approval releases the rating and media. Name and comment permissions are independent. No public response should include contact, place or product fields. |
| [`customer_review_media`](../README.md#table-customer-review-media) | Up to four ordered, private attachments per submission. Store sanitized keys only. The service checks parent approval on every public read and enforces the 20 MiB input limit. |
| [`certifications`](../README.md#table-certifications) | Document cards with publication state, issuer, reference and validity dates. |
| [`certification_attachments`](../README.md#table-certification-attachments) | Up to five ordered local PDF attachments per document card. |
| [`certification_products`](../README.md#table-certification-products) | Many-to-many document/product links for product-page downloads. |
| [`site_state`](../README.md#table-site-state) | A single revision row for optimistic full-content saves. |
| [`enquiries`](../README.md#table-enquiries) | Private contact requests with historical product/shade/dealer snapshots. |
| [`users`](../README.md#table-users) | Private created accounts and password derivation metadata; the recovery admin stays in server configuration. |
| [`user_login_identifiers`](../README.md#table-user-login-identifiers) | A shared unique namespace for usernames/emails, maintained by the account trigger. |
| [`activity_events`](../README.md#table-activity-events) | Append-only application audit snapshots without foreign keys to deleted content. |
| [`warranty_registrations`](../README.md#table-warranty-registrations) | Private purchase, login-phone, receipt and review snapshots with explicit demo-verification boundaries. |
| [`warranty_history_access`](../README.md#table-warranty-history-access) | Aggregate successful customer history lookups without duplicating purchase data. Session hashes are private audit identifiers, never authorization credentials. |

## Relationships

See the [relationship diagram](../README.md#12-sql-table-inventory-and-relationships) and [deletion rules](../README.md#14-sql-constraints-triggers-indexes-and-access). Preserve historical purchase and product snapshots. Deleting a parent row can remove child metadata. The application must manage the associated files separately.

## Images, PDFs and administration

- Product specifications point to uploaded PDFs. Published literature can still supply a fallback. A colour’s unique key may differ from its printed code.
- Project and campaign `image_url` fields also accept video references. The review queue instead uses private filenames and checks the parent approval on every media read.
- Keep legacy `gallery_reviews` separate from customer submissions. New reviews start pending. Only approved ratings and media are public. Name and comment require separate permission.
- Keep all tables behind the backend. The setup enables row-level security and revokes direct access from public API roles. A future adapter must enforce session permissions, ownership, file limits and revision checks.

## Local verification

Run from the repository root after installing dependencies.

```sh
node scripts/prepare_supabase_sql.cjs --check
node --import tsx --test tests/migration-chain.test.mjs tests/database-security.test.mjs
```

These checks use disposable PGlite databases. They compare the fresh and upgraded schemas, table descriptions and README inventory. After editing the schema or seed, regenerate the bundled SQL with `node scripts/prepare_supabase_sql.cjs` and rerun the checks.

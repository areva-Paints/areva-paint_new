/* Apply once after 015. Keep legacy reviews private and preserve existing category edits.
 * Upgrade exactly one installation without reading or modifying the running JSON store.
 */
BEGIN;
DO $$
BEGIN
  IF to_regclass('areva.site_state') IS NOT NULL AND to_regclass('public.site_state') IS NOT NULL THEN
    RAISE EXCEPTION 'Two Areva installations found. Inspect before migrating.';
  ELSIF to_regclass('areva.site_state') IS NOT NULL THEN
    PERFORM set_config('search_path', 'areva, pg_catalog', true);
  ELSIF to_regclass('public.site_state') IS NOT NULL THEN
    PERFORM set_config('search_path', 'public, pg_catalog', true);
  ELSE
    RAISE EXCEPTION 'No Areva installation found. Use the complete setup for a new database.';
  END IF;
END;
$$;
INSERT INTO categories (id, name, icon, description, accent_color, position)
VALUES ('special-products', 'Special Products', '⭐', 'Explore specialist coatings and finishes for projects with specific surface requirements.', '#784297', 8)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE products ADD COLUMN spec_sheet_url text CHECK (spec_sheet_url ~ '^/uploads/[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}\.pdf$');
ALTER TABLE colours ADD COLUMN printed_code varchar(40) CHECK (btrim(printed_code) <> ''),
  ADD COLUMN published boolean NOT NULL DEFAULT true;
ALTER TABLE colours DROP CONSTRAINT colours_family_check,
  ADD CONSTRAINT colours_family_check CHECK (family IN (
    'Oranges', 'Yellows', 'Greens', 'Blues', 'Violets', 'Earth Tones',
    'Classic Neutrals', 'Dark Accents', 'Whispering Whites', 'Reds & Pinks',
    'Fresh Greens', 'Calm Blues', 'Soft Pastels', 'Royal Purples', 'Terracotta',
    'Modern Greys', 'Sunny Yellows', 'Ocean Teals',
    'Warm Neutrals', 'Earthy & Clay', 'Coastal & Blues',
    'Lush Greens', 'Vibrant Accents', 'Urban Greys'
  ));
ALTER TABLE shade_cards DROP CONSTRAINT shade_cards_family_check,
  ADD CONSTRAINT shade_cards_family_check CHECK (family IN ('All Shades', 'Warm Neutrals',
    'Fresh Greens', 'Calm Blues', 'Soft Pastels', 'Royal Purples', 'Terracotta',
    'Modern Greys', 'Sunny Yellows', 'Ocean Teals',
    'Oranges', 'Yellows', 'Greens', 'Blues', 'Violets', 'Earth Tones',
    'Classic Neutrals', 'Dark Accents', 'Whispering Whites', 'Reds & Pinks'));
ALTER TABLE certifications DROP CONSTRAINT certifications_category_ids_check,
  ADD CONSTRAINT certifications_category_ids_check CHECK (
    cardinality(category_ids) <= 9 AND array_position(category_ids, NULL) IS NULL AND
    category_ids <@ ARRAY['interior','exterior','waterproofing','tile-adhesives','sealants','putty-primers','textures','chemicals','special-products']::varchar(100)[]
  );

/* Private customer submissions. Keep product snapshots after catalogue edits.
 * Approval releases the rating and media. Name and comment permissions are independent.
 * No public response should include contact, place or product fields.
 */
CREATE TABLE customer_reviews (
  id uuid PRIMARY KEY,
  product_id varchar(100) NOT NULL CHECK (btrim(product_id) <> ''),
  product_name varchar(150) NOT NULL CHECK (btrim(product_name) <> ''),
  name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
  phone varchar(10) NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  email varchar(254) NOT NULL CHECK (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  place varchar(120) NOT NULL CHECK (btrim(place) <> ''),
  message varchar(1500) NOT NULL DEFAULT '',
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  name_consent boolean NOT NULL DEFAULT false,
  comment_consent boolean NOT NULL DEFAULT false,
  status varchar(8) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  CHECK ((status = 'pending') = (decided_at IS NULL)),
  CHECK (decided_at >= submitted_at)
);
CREATE INDEX customer_reviews_queue_idx ON customer_reviews(status, submitted_at DESC);

/* Up to four ordered, private attachments per submission. Store sanitized keys only.
 * The service checks parent approval on every public read and enforces the 20 MiB input limit.
 */
CREATE TABLE customer_review_media (
  review_id uuid NOT NULL REFERENCES customer_reviews(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 3),
  file_key varchar(41) NOT NULL UNIQUE CHECK (
    file_key ~ '^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}\.(webp|mp4|webm)$'
  ),
  PRIMARY KEY (review_id, position)
);

/* Keep review records and file keys inaccessible to browser/API roles. */
ALTER TABLE customer_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_review_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_reviews, customer_review_media FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') LOOP
    EXECUTE format('REVOKE ALL ON TABLE customer_reviews, customer_review_media FROM %I', role_name);
  END LOOP;
END;
$$;

/* Table descriptions are visible in PostgreSQL and Supabase schema inspectors. */
COMMENT ON TABLE categories IS 'Stable catalogue groups used by products and category navigation.';
COMMENT ON TABLE products IS 'Product identity, length × width calculation settings and optional uploaded specification PDF.';
COMMENT ON TABLE product_pack_sizes IS 'Ordered numeric packs used by quantity calculations, separate from display packing text.';
COMMENT ON TABLE product_surfaces IS 'Ordered recommended surfaces for each product.';
COMMENT ON TABLE dealers IS 'Public dealer contact snapshots with format and digit-count validation.';
COMMENT ON TABLE dealer_badges IS 'Ordered dealer labels shown beside public contact details.';
COMMENT ON TABLE landing_images IS 'Ordered CMS campaign images and optional captions.';
COMMENT ON TABLE colours IS 'Shade codes are unique selection keys. Printed codes may repeat. Only published shades are visible.';
COMMENT ON TABLE colour_pairings IS 'Ordered complementary HEX values; these are not colour-code foreign keys.';
COMMENT ON TABLE shade_cards IS 'Public PDF shade references with family/tone filters.';
COMMENT ON TABLE gallery_projects IS 'Categorized project cards with stable identity and server-owned timestamps.';
COMMENT ON TABLE gallery_photos IS 'Ordered project photos or videos. image_url also accepts MP4 and WebM paths.';
COMMENT ON TABLE gallery_ads IS 'Digital/social campaign cards with optional image or video paths and HTTPS destinations.';
COMMENT ON TABLE gallery_reviews IS 'Legacy admin testimonials retained privately. Never infer approval or consent from these rows.';
COMMENT ON TABLE customer_reviews IS 'Private customer submissions. Keep product snapshots after catalogue edits. Approval releases the rating and media. Name and comment permissions are independent. No public response should include contact, place or product fields.';
COMMENT ON TABLE customer_review_media IS 'Up to four ordered, private attachments per submission. Store sanitized keys only. The service checks parent approval on every public read and enforces the 20 MiB input limit.';
COMMENT ON TABLE certifications IS 'Document cards with publication state, issuer, reference and validity dates.';
COMMENT ON TABLE certification_attachments IS 'Up to five ordered local PDF attachments per document card.';
COMMENT ON TABLE certification_products IS 'Many-to-many document/product links for product-page downloads.';
COMMENT ON TABLE site_state IS 'A single revision row for optimistic full-content saves.';
COMMENT ON TABLE enquiries IS 'Private contact requests with historical product/shade/dealer snapshots.';
COMMENT ON TABLE users IS 'Private created accounts and password derivation metadata; the recovery admin stays in server configuration.';
COMMENT ON TABLE user_login_identifiers IS 'A shared unique namespace for usernames/emails, maintained by the account trigger.';
COMMENT ON TABLE activity_events IS 'Append-only application audit snapshots without foreign keys to deleted content.';
COMMENT ON TABLE warranty_registrations IS 'Private purchase, login-phone, receipt and review snapshots with explicit demo-verification boundaries.';
COMMENT ON TABLE warranty_history_access IS 'Aggregate successful customer history lookups without duplicating purchase data. Session hashes are private audit identifiers, never authorization credentials.';

COMMIT;

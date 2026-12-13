-- Proposed PostgreSQL 16+ schema for Areva Paints.
-- Review-only: the application uses private JSON files, not a PostgreSQL adapter.
-- Apply ONCE to a new, empty database. This file does not migrate existing data.
-- Fresh install equivalent to migrations 001–016. See docs/database-layout.md.
BEGIN;

/* Stable catalogue groups used by products and category navigation. */
CREATE TABLE categories (
  id varchar(100) PRIMARY KEY,
  name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
  icon text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  accent_color varchar(7) NOT NULL CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0)
);

/* Product identity, length × width calculation settings and optional uploaded specification PDF. */
CREATE TABLE products (
  id varchar(100) PRIMARY KEY,
  category_id varchar(100) NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
  tagline varchar(500) NOT NULL DEFAULT '',
  description text NOT NULL CHECK (btrim(description) <> ''),
  image_url text NOT NULL CHECK (btrim(image_url) <> ''),
  coverage_sq_ft_per_unit numeric NOT NULL DEFAULT 0
    CHECK (coverage_sq_ft_per_unit BETWEEN 0 AND 10000),
  coverage_unit varchar(2) NOT NULL DEFAULT 'L' CHECK (coverage_unit IN ('L', 'kg')),
  calculation_basis varchar(5) NOT NULL DEFAULT 'area' CHECK (calculation_basis IN ('area', 'floor')),
  recommended_coats smallint NOT NULL DEFAULT 2 CHECK (recommended_coats BETWEEN 1 AND 10),
  sheen varchar(100) NOT NULL CHECK (btrim(sheen) <> ''),
  voc_level varchar(30) NOT NULL CHECK (voc_level IN ('Zero VOC (<5g/L)', 'Low VOC (<30g/L)', 'Standard')),
  washability varchar(30) NOT NULL CHECK (washability IN ('Class 1 (Scrubbable)', 'High Washable', 'Wipeable', 'Specialist')),
  tintable boolean NOT NULL DEFAULT false,
  featured boolean NOT NULL DEFAULT false,
  drying_time text NOT NULL DEFAULT '',
  recoat_time text NOT NULL DEFAULT '',
  thinned_with text NOT NULL DEFAULT '',
  warranty_years numeric NOT NULL DEFAULT 0 CHECK (warranty_years BETWEEN 0 AND 100),
  coverage_text varchar(300) NOT NULL DEFAULT '',
  dilution varchar(300) NOT NULL DEFAULT '',
  bases varchar(100)[] NOT NULL DEFAULT '{}' CHECK (cardinality(bases) <= 30 AND array_position(bases, NULL) IS NULL),
  packing varchar(100)[] NOT NULL DEFAULT '{}' CHECK (cardinality(packing) <= 20 AND array_position(packing, NULL) IS NULL),
  warranty_label varchar(100) NOT NULL DEFAULT '',
  surface_preparation text NOT NULL DEFAULT '',
  application_method text NOT NULL DEFAULT '',
  spec_sheet_url text CHECK (spec_sheet_url ~ '^/uploads/[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}\.pdf$'),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_position_idx ON products(category_id, position);

/* Ordered numeric packs used by quantity calculations, separate from display packing text. */
CREATE TABLE product_pack_sizes (
  product_id varchar(100) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 19),
  size numeric NOT NULL CHECK (size > 0 AND size <= 1000),
  PRIMARY KEY (product_id, position)
);

/* Ordered recommended surfaces for each product. */
CREATE TABLE product_surfaces (
  product_id varchar(100) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 29),
  surface_name varchar(200) NOT NULL,
  PRIMARY KEY (product_id, position)
);

/* Public dealer contact snapshots with format and digit-count validation. */
CREATE TABLE dealers (
  id varchar(100) PRIMARY KEY,
  name varchar(500) NOT NULL CHECK (btrim(name) <> ''),
  phone varchar(25) NOT NULL CHECK (phone ~ '^\+?[0-9 ()-]{7,25}$'),
  CONSTRAINT dealers_phone_digits_check CHECK (length(regexp_replace(phone, '[^0-9]', '', 'g')) BETWEEN 7 AND 15),
  address varchar(500) NOT NULL CHECK (btrim(address) <> ''),
  city varchar(500) NOT NULL CHECK (btrim(city) <> ''),
  state varchar(500) NOT NULL CHECK (btrim(state) <> ''),
  pin_code varchar(6) NOT NULL CHECK (pin_code ~ '^[0-9]{6}$'),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dealers_city_idx ON dealers(lower(city));
CREATE INDEX dealers_pin_idx ON dealers(pin_code);

/* Ordered dealer labels shown beside public contact details. */
CREATE TABLE dealer_badges (
  dealer_id varchar(100) NOT NULL REFERENCES dealers(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 9),
  badge varchar(100) NOT NULL,
  PRIMARY KEY (dealer_id, position)
);

/* Ordered CMS campaign images and optional captions. */
CREATE TABLE landing_images (
  id varchar(100) PRIMARY KEY,
  image_url text NOT NULL CHECK (btrim(image_url) <> ''),
  label varchar(150) NOT NULL DEFAULT '',
  subtitle varchar(150) NOT NULL DEFAULT '',
  recommended_product_text varchar(200) NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0)
);

/* Shade codes are unique selection keys. Printed codes may repeat. Only published shades are visible. */
CREATE TABLE colours (
  code varchar(40) PRIMARY KEY CHECK (btrim(code) <> ''),
  printed_code varchar(40) CHECK (btrim(printed_code) <> ''),
  published boolean NOT NULL DEFAULT true,
  name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
  hex varchar(7) NOT NULL CHECK (hex ~ '^#[0-9A-Fa-f]{6}$'),
  family varchar(30) NOT NULL CHECK (family IN (
    'Oranges', 'Yellows', 'Greens', 'Blues', 'Violets', 'Earth Tones',
    'Classic Neutrals', 'Dark Accents', 'Whispering Whites', 'Reds & Pinks',
    'Fresh Greens', 'Calm Blues', 'Soft Pastels', 'Royal Purples', 'Terracotta',
    'Modern Greys', 'Sunny Yellows', 'Ocean Teals',
    'Warm Neutrals', 'Earthy & Clay', 'Coastal & Blues',
    'Lush Greens', 'Vibrant Accents', 'Urban Greys'
  )),
  tones text[] NOT NULL DEFAULT '{}' CHECK (tones <@ ARRAY['Cool', 'Dark', 'Light', 'Pastel', 'Vibrant', 'Warm']::text[] AND cardinality(tones) <= 6 AND array_position(tones, NULL) IS NULL),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0)
);
CREATE UNIQUE INDEX colours_code_case_insensitive_idx ON colours(upper(btrim(code)));
CREATE INDEX colours_name_idx ON colours(lower(name));

-- Existing goesWellWith values are HEX strings, not references to colour codes.
/* Ordered complementary HEX values; these are not colour-code foreign keys. */
CREATE TABLE colour_pairings (
  colour_code varchar(40) NOT NULL REFERENCES colours(code) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 19),
  matching_hex varchar(7) NOT NULL CHECK (matching_hex ~ '^#[0-9A-Fa-f]{6}$'),
  PRIMARY KEY (colour_code, position)
);

/* Public PDF shade references with family/tone filters. */
CREATE TABLE shade_cards (
  id varchar(100) PRIMARY KEY,
  title varchar(150) NOT NULL CHECK (btrim(title) <> ''),
  pdf_url text NOT NULL CHECK (btrim(pdf_url) <> ''),
  family varchar(30) NOT NULL DEFAULT 'All Shades' CHECK (family IN ('All Shades', 'Warm Neutrals',
    'Fresh Greens', 'Calm Blues', 'Soft Pastels', 'Royal Purples', 'Terracotta',
    'Modern Greys', 'Sunny Yellows', 'Ocean Teals',
    'Oranges', 'Yellows', 'Greens', 'Blues', 'Violets', 'Earth Tones',
    'Classic Neutrals', 'Dark Accents', 'Whispering Whites', 'Reds & Pinks')),
  tones text[] NOT NULL DEFAULT '{}' CHECK (tones <@ ARRAY['Cool', 'Dark', 'Light', 'Pastel', 'Vibrant', 'Warm']::text[] AND cardinality(tones) <= 6 AND array_position(tones, NULL) IS NULL),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0)
);

/* Categorized project cards with stable identity and server-owned timestamps. */
CREATE TABLE gallery_projects (
  id varchar(100) PRIMARY KEY,
  category varchar(20) NOT NULL DEFAULT 'other' CHECK (category IN ('interior', 'exterior', 'textures', 'waterproofing', 'commercial', 'other')),
  title varchar(150) NOT NULL CHECK (btrim(title) <> ''),
  location varchar(200) NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gallery_projects_latest_idx ON gallery_projects(updated_at DESC, position DESC);
CREATE INDEX gallery_projects_category_latest_idx ON gallery_projects(category, updated_at DESC, position DESC);

/* Ordered project photos or videos. image_url also accepts MP4 and WebM paths. */
CREATE TABLE gallery_photos (
  id varchar(100) NOT NULL,
  project_id varchar(100) NOT NULL REFERENCES gallery_projects(id) ON DELETE CASCADE,
  image_url text NOT NULL CHECK (btrim(image_url) <> ''),
  caption varchar(300) NOT NULL DEFAULT '',
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 19),
  PRIMARY KEY (project_id, id),
  UNIQUE (project_id, position)
);

/* Digital/social campaign cards with optional image or video paths and HTTPS destinations. */
CREATE TABLE gallery_ads (
  id varchar(100) PRIMARY KEY,
  title varchar(150) NOT NULL CHECK (btrim(title) <> ''),
  channel varchar(7) NOT NULL CHECK (channel IN ('digital', 'social')),
  image_url text NOT NULL DEFAULT '',
  description varchar(2000) NOT NULL DEFAULT '',
  link_url text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (btrim(image_url) <> '' OR btrim(link_url) <> ''),
  CHECK (link_url = '' OR link_url ~* '^https://')
);
CREATE INDEX gallery_ads_latest_idx ON gallery_ads(channel, updated_at DESC, position DESC);

/* Legacy admin testimonials retained privately. Never infer approval or consent from these rows. */
CREATE TABLE gallery_reviews (
  id varchar(100) PRIMARY KEY CHECK (btrim(id) <> ''),
  name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
  detail varchar(200) NOT NULL DEFAULT '',
  review_text varchar(2000) NOT NULL CHECK (btrim(review_text) <> ''),
  image_url text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gallery_reviews_latest_idx ON gallery_reviews(updated_at DESC, position DESC);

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

-- Public document cards are curated through the backend. Files remain in uploads.
/* Document cards with publication state, issuer, reference and validity dates. */
CREATE TABLE certifications (
  id varchar(100) PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]+$'),
  title varchar(150) NOT NULL CHECK (btrim(title) <> ''),
  description varchar(2000) NOT NULL CHECK (btrim(description) <> ''),
  category_ids varchar(100)[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(category_ids) <= 9 AND array_position(category_ids, NULL) IS NULL AND
    category_ids <@ ARRAY['interior','exterior','waterproofing','tile-adhesives','sealants','putty-primers','textures','chemicals','special-products']::varchar(100)[]
  ),
  document_type varchar(20) NOT NULL CHECK (document_type IN ('certification', 'test_report', 'tds', 'sds', 'warranty', 'other')),
  label varchar(80) NOT NULL DEFAULT '',
  issuer varchar(200) NOT NULL DEFAULT '',
  reference varchar(100) NOT NULL DEFAULT '',
  issued_on date CHECK (issued_on BETWEEN DATE '1900-01-01' AND DATE '2200-12-31'),
  valid_until date CHECK (valid_until BETWEEN DATE '1900-01-01' AND DATE '2200-12-31'),
  published boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (issued_on IS NULL OR valid_until IS NULL OR issued_on <= valid_until)
);
CREATE INDEX certifications_public_order_idx ON certifications(published, position);
CREATE INDEX certifications_categories_idx ON certifications USING gin(category_ids);
/* Up to five ordered local PDF attachments per document card. */
CREATE TABLE certification_attachments (
  id varchar(100) PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]+$'),
  certification_id varchar(100) NOT NULL REFERENCES certifications(id) ON DELETE CASCADE,
  label varchar(150) NOT NULL CHECK (btrim(label) <> ''),
  pdf_url text NOT NULL CHECK (pdf_url ~ '^/uploads/[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}\.pdf$'),
  position integer NOT NULL CHECK (position BETWEEN 0 AND 4),
  UNIQUE (certification_id, position)
);
/* Many-to-many document/product links for product-page downloads. */
CREATE TABLE certification_products (
  certification_id varchar(100) NOT NULL REFERENCES certifications(id) ON DELETE CASCADE,
  product_id varchar(100) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 199),
  PRIMARY KEY (certification_id, product_id)
);
CREATE INDEX certification_products_product_idx ON certification_products(product_id);

-- One shared revision protects the existing full-content Save changes workflow.
/* A single revision row for optimistic full-content saves. */
CREATE TABLE site_state (
  id smallint PRIMARY KEY CHECK (id = 1),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  history_started_at timestamptz
);
INSERT INTO site_state(id, revision) VALUES (1, 0);

-- The current enquiry API stores names. Keep these snapshots even after deletion.
/* Private contact requests with historical product/shade/dealer snapshots. */
CREATE TABLE enquiries (
  id varchar(100) PRIMARY KEY,
  topic text NOT NULL DEFAULT 'Request a quotation',
  full_name text NOT NULL CHECK (btrim(full_name) <> ''),
  phone text NOT NULL CHECK (btrim(phone) <> ''),
  CONSTRAINT enquiries_phone_format_check CHECK (
    phone ~ '^\+?[0-9 ()-]{7,25}$' AND length(regexp_replace(phone, '[^0-9]', '', 'g')) BETWEEN 7 AND 15
  ),
  city text NOT NULL DEFAULT '',
  product_id varchar(100) REFERENCES products(id) ON DELETE SET NULL,
  product_name text NOT NULL DEFAULT '',
  shade_code varchar(40) REFERENCES colours(code) ON DELETE SET NULL,
  shade_name text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_review', 'assigned_to_dealer')),
  assigned_dealer_id varchar(100) REFERENCES dealers(id) ON DELETE SET NULL,
  assigned_depot_text text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enquiries_created_idx ON enquiries(created_at DESC);
CREATE INDEX enquiries_status_idx ON enquiries(status, created_at DESC);

-- Created accounts only. The server-configured recovery admin is not a stored user.
/* Private created accounts and password derivation metadata; the recovery admin stays in server configuration. */
CREATE TABLE users (
  id varchar(100) PRIMARY KEY CHECK (btrim(id) <> '' AND id <> 'environment-admin'),
  username varchar(80) NOT NULL
    CHECK (username = lower(btrim(username)) AND username ~ '^[a-z0-9][a-z0-9._@+-]{2,79}$'),
  email varchar(160) NOT NULL DEFAULT ''
    CHECK (email = lower(btrim(email)) AND (email = '' OR email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
  role varchar(9) NOT NULL CHECK (role IN ('admin', 'customer', 'architect', 'builder')),
  active boolean NOT NULL DEFAULT true,
  password_hash varchar(128) NOT NULL CHECK (password_hash ~ '^[0-9a-f]{128}$'),
  password_salt varchar(32) NOT NULL CHECK (password_salt ~ '^[0-9a-f]{32}$'),
  password_version bigint NOT NULL DEFAULT 1 CHECK (password_version >= 1),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX users_role_active_idx ON users(role, active);

-- One namespace prevents a username from colliding with another user's email.
-- A user whose username equals their own email needs only one identifier row.
/* A shared unique namespace for usernames/emails, maintained by the account trigger. */
CREATE TABLE user_login_identifiers (
  identifier varchar(160) PRIMARY KEY
    CHECK (btrim(identifier) <> '' AND identifier = lower(btrim(identifier))),
  user_id varchar(100) NOT NULL REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX user_login_identifiers_user_idx ON user_login_identifiers(user_id);

-- Maintained transactionally, including JSON import and concurrent account creation.
CREATE FUNCTION sync_user_login_identifiers() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  -- Qualify with the trigger table's schema; never resolve a caller-controlled path.
  EXECUTE format('DELETE FROM %I.user_login_identifiers WHERE user_id = $1', TG_TABLE_SCHEMA)
    USING NEW.id;
  EXECUTE format($sql$
    INSERT INTO %I.user_login_identifiers(identifier, user_id)
      SELECT DISTINCT value, $1
      FROM (VALUES ($2), (NULLIF($3, ''))) AS identifiers(value)
      WHERE value IS NOT NULL
  $sql$, TG_TABLE_SCHEMA) USING NEW.id, NEW.username, NEW.email;
  RETURN NEW;
END;
$$;
CREATE TRIGGER users_sync_login_identifiers
  AFTER INSERT OR UPDATE OF username, email ON users
  FOR EACH ROW EXECUTE FUNCTION sync_user_login_identifiers();

-- Private saved events, not content. No FK to deleted entities or recovery admins.
/* Append-only application audit snapshots without foreign keys to deleted content. */
CREATE TABLE activity_events (
  id varchar(100) PRIMARY KEY CHECK (btrim(id) <> ''),
  event_sequence bigint GENERATED BY DEFAULT AS IDENTITY UNIQUE
    CHECK (event_sequence > 0),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL CHECK (btrim(actor) <> ''),
  action varchar(20) NOT NULL CHECK (action IN (
    'created', 'updated', 'deleted', 'reordered', 'uploaded',
    'published', 'signed_in', 'signed_out'
  )),
  section varchar(30) NOT NULL CHECK (section IN (
    'landingImages', 'products', 'dealers', 'colours', 'shadeCards',
    'galleryProjects', 'galleryPhotos', 'galleryAds', 'galleryReviews', 'certifications', 'uploads',
    'website', 'account', 'users'
  )),
  entity_id text NOT NULL DEFAULT '',
  label text NOT NULL DEFAULT '',
  changed_fields text[] NOT NULL DEFAULT ARRAY[]::text[],
  revision bigint CHECK (revision >= 0),
  file_url text,
  bytes bigint CHECK (bytes >= 0)
);
CREATE INDEX activity_events_newest_idx ON activity_events(event_sequence DESC);
CREATE INDEX activity_events_section_idx ON activity_events(section, event_sequence DESC);
CREATE INDEX activity_events_action_idx ON activity_events(action, event_sequence DESC);
CREATE INDEX activity_events_entry_idx ON activity_events(section, entity_id, event_sequence DESC)
  WHERE action IN ('created', 'updated') AND entity_id <> '';

-- Customer submissions and private receipt metadata; never exposed to browser database roles.
/* Match the private JSON photo snapshot; reject paths, unknown fields and invalid metadata. */
CREATE FUNCTION valid_warranty_site_photos(value jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT CASE WHEN value IS NULL OR jsonb_typeof(value) <> 'array' THEN false ELSE
    jsonb_array_length(value) <= 5 AND
    (SELECT count(DISTINCT photo->>'id') FROM jsonb_array_elements(value) AS photo) = jsonb_array_length(value) AND
    NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(value) AS photo
      WHERE CASE WHEN jsonb_typeof(photo) <> 'object' THEN true ELSE NOT COALESCE(
        jsonb_typeof(photo) = 'object' AND
        photo - ARRAY['id','name','mime','bytes']::text[] = '{}'::jsonb AND
        jsonb_typeof(photo->'id') = 'string' AND photo->>'id' ~ '^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' AND
        jsonb_typeof(photo->'name') = 'string' AND length(photo->>'name') BETWEEN 1 AND 150 AND btrim(photo->>'name') <> '' AND photo->>'name' !~ '[[:cntrl:]]' AND
        jsonb_typeof(photo->'mime') = 'string' AND photo->>'mime' IN ('image/jpeg','image/png','image/webp') AND
        CASE WHEN jsonb_typeof(photo->'bytes') = 'number' THEN
          (photo->>'bytes')::numeric BETWEEN 12 AND 5242880 AND trunc((photo->>'bytes')::numeric) = (photo->>'bytes')::numeric
        ELSE false END,
        false
      ) END
    )
  END;
$$;
REVOKE ALL ON FUNCTION valid_warranty_site_photos(jsonb) FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %I.valid_warranty_site_photos(jsonb) FROM %I', current_schema(), role_name);
  END LOOP;
END;
$$;

/* Private purchase, login-phone, receipt and review snapshots with explicit demo-verification boundaries. */
CREATE TABLE warranty_registrations (
  id uuid PRIMARY KEY,
  reference varchar(100) NOT NULL UNIQUE CHECK (btrim(reference) <> ''),
  submission_id uuid NOT NULL,
  mobile varchar(13) NOT NULL CHECK (mobile ~ '^\+91[6-9][0-9]{9}$'),
  login_mobile varchar(13) NOT NULL CHECK (login_mobile ~ '^\+91[6-9][0-9]{9}$'),
  verification_mode varchar(12) NOT NULL CHECK (verification_mode IN ('demo', 'whatsapp')),
  mobile_verified boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'needs_information', 'approved', 'rejected')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  review_notes varchar(2000) NOT NULL DEFAULT '',
  reviewed_by text NOT NULL DEFAULT '',
  reviewed_at timestamptz,
  approval_confirmed boolean NOT NULL DEFAULT false,
  review_history jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(review_history) = 'array'),
  customer_name varchar(150) NOT NULL CHECK (btrim(customer_name) <> ''),
  email varchar(160) NOT NULL DEFAULT '',
  alternate_mobile varchar(25) NOT NULL DEFAULT '',
  product_id varchar(100) REFERENCES products(id) ON DELETE SET NULL,
  product_name varchar(150) NOT NULL CHECK (btrim(product_name) <> ''),
  category_id varchar(100) NOT NULL,
  category_name varchar(100) NOT NULL,
  warranty_years numeric NOT NULL DEFAULT 0 CHECK (warranty_years BETWEEN 0 AND 100),
  warranty_label varchar(100) NOT NULL DEFAULT '',
  purchase_date date NOT NULL,
  quantity numeric NOT NULL CHECK (quantity > 0 AND quantity <= 100000),
  pack_size varchar(100) NOT NULL CHECK (btrim(pack_size) <> ''),
  batch_number varchar(100) NOT NULL DEFAULT '',
  shade varchar(150) NOT NULL DEFAULT '',
  dealer_id varchar(100) REFERENCES dealers(id) ON DELETE SET NULL,
  dealer_name varchar(200) NOT NULL CHECK (btrim(dealer_name) <> ''),
  dealer_phone varchar(25) NOT NULL DEFAULT '',
  dealer_address varchar(500) NOT NULL CHECK (btrim(dealer_address) <> ''),
  dealer_city varchar(150) NOT NULL CHECK (btrim(dealer_city) <> ''),
  invoice_number varchar(100) NOT NULL CHECK (btrim(invoice_number) <> ''),
  site_address varchar(500) NOT NULL CHECK (btrim(site_address) <> ''),
  city varchar(150) NOT NULL CHECK (btrim(city) <> ''),
  state varchar(150) NOT NULL CHECK (btrim(state) <> ''),
  pin_code varchar(6) NOT NULL CHECK (pin_code ~ '^[0-9]{6}$'),
  application_date date CHECK (application_date IS NULL OR application_date >= purchase_date),
  painted_area numeric CHECK (painted_area > 0 AND painted_area <= 100000),
  applicator_name varchar(150) NOT NULL DEFAULT '',
  applicator_phone varchar(25) NOT NULL DEFAULT '',
  notes varchar(2000) NOT NULL DEFAULT '',
  contact_consent boolean NOT NULL CHECK (contact_consent),
  receipt_id uuid NOT NULL UNIQUE,
  receipt_name varchar(150) NOT NULL CHECK (btrim(receipt_name) <> ''),
  receipt_mime varchar(30) NOT NULL CHECK (receipt_mime IN ('application/pdf','image/png','image/jpeg','image/webp')),
  receipt_bytes integer NOT NULL CHECK (receipt_bytes BETWEEN 12 AND 5242880),
  -- Private storage key only, not a public URL. Actual files need private persistent storage.
  receipt_file_key varchar(100) NOT NULL UNIQUE CHECK (receipt_file_key ~ '^[a-f0-9-]{36}\.(pdf|png|jpeg|webp)$'),
  site_photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT warranty_registrations_site_photos_check CHECK (valid_warranty_site_photos(site_photos)),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mobile, submission_id),
  CHECK (verification_mode <> 'demo' OR NOT mobile_verified),
  CONSTRAINT warranty_registrations_review_metadata_check CHECK (
    (reviewed_at IS NULL AND reviewed_by = '') OR
    (reviewed_at IS NOT NULL AND btrim(reviewed_by) <> '')
  ),
  CONSTRAINT warranty_registrations_manual_review_check CHECK (
    NOT approval_confirmed OR (reviewed_at IS NOT NULL AND btrim(reviewed_by) <> '')
  ),
  CONSTRAINT warranty_registrations_approval_check CHECK (
    status <> 'approved' OR
    (mobile_verified AND verification_mode <> 'demo') OR
    (approval_confirmed AND reviewed_at IS NOT NULL AND btrim(reviewed_by) <> '')
  ),
  CONSTRAINT warranty_registrations_contact_phones_check CHECK (
    (alternate_mobile = '' OR (alternate_mobile ~ '^\+?[0-9 ()-]{7,25}$' AND length(regexp_replace(alternate_mobile, '[^0-9]', '', 'g')) BETWEEN 7 AND 15)) AND
    (dealer_phone = '' OR (dealer_phone ~ '^\+?[0-9 ()-]{7,25}$' AND length(regexp_replace(dealer_phone, '[^0-9]', '', 'g')) BETWEEN 7 AND 15)) AND
    (applicator_phone = '' OR (applicator_phone ~ '^\+?[0-9 ()-]{7,25}$' AND length(regexp_replace(applicator_phone, '[^0-9]', '', 'g')) BETWEEN 7 AND 15))
  ),
  CONSTRAINT warranty_registrations_decision_details_check CHECK (
    (status NOT IN ('rejected', 'needs_information') OR
      (review_notes ~ '[^[:space:]]' AND reviewed_at IS NOT NULL AND reviewed_by ~ '[^[:space:]]')) AND
    (status = 'approved' OR NOT approval_confirmed)
  )
);
CREATE INDEX warranty_registrations_created_idx ON warranty_registrations(created_at DESC);
CREATE INDEX warranty_registrations_mobile_idx ON warranty_registrations(mobile);
-- Customer history uses the immutable login-phone snapshot, never an alternate contact.
CREATE INDEX warranty_registrations_login_created_idx ON warranty_registrations(login_mobile, created_at DESC);
CREATE INDEX warranty_registrations_invoice_idx ON warranty_registrations(lower(invoice_number));
CREATE INDEX warranty_registrations_product_idx ON warranty_registrations(category_id, product_id);
CREATE INDEX warranty_registrations_purchase_idx ON warranty_registrations(purchase_date);
CREATE INDEX warranty_registrations_status_created_idx ON warranty_registrations(status, created_at DESC);

/* Aggregate successful customer history lookups without duplicating purchase data.
 * Session hashes are private audit identifiers, never authorization credentials.
 */
CREATE TABLE warranty_history_access (
  registration_id uuid NOT NULL REFERENCES warranty_registrations(id) ON DELETE CASCADE,
  session_hash varchar(64) NOT NULL CHECK (session_hash ~ '^[a-f0-9]{64}$'),
  first_accessed_at timestamptz NOT NULL DEFAULT now(),
  last_accessed_at timestamptz NOT NULL DEFAULT now(),
  lookup_count integer NOT NULL DEFAULT 1 CHECK (lookup_count BETWEEN 1 AND 1000000),
  PRIMARY KEY (registration_id, session_hash),
  CHECK (last_accessed_at >= first_accessed_at)
);
CREATE INDEX warranty_history_access_recent_idx ON warranty_history_access(last_accessed_at DESC);

CREATE FUNCTION prevent_final_warranty_review_changes() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF OLD.status IN ('approved', 'rejected') AND
    ROW(NEW.status, NEW.review_notes, NEW.reviewed_by, NEW.reviewed_at,
        NEW.approval_confirmed, NEW.review_history, NEW.version)
      IS DISTINCT FROM
    ROW(OLD.status, OLD.review_notes, OLD.reviewed_by, OLD.reviewed_at,
        OLD.approval_confirmed, OLD.review_history, OLD.version)
  THEN
    RAISE EXCEPTION 'Final warranty decisions cannot be changed.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER warranty_registrations_final_review
  BEFORE UPDATE OF status, review_notes, reviewed_by, reviewed_at, approval_confirmed, review_history, version
  ON warranty_registrations
  FOR EACH ROW EXECUTE FUNCTION prevent_final_warranty_review_changes();
REVOKE ALL ON FUNCTION prevent_final_warranty_review_changes() FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %I.prevent_final_warranty_review_changes() FROM %I', current_schema(), role_name);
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

-- Private application tables: access is through the authenticated Express backend.
-- No browser policies or broad grants are created. The owner can administer data.
DO $$
DECLARE
  target text;
  role_name text;
  app_schema text := current_schema();
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'categories', 'products', 'product_pack_sizes', 'product_surfaces',
    'dealers', 'dealer_badges', 'landing_images', 'colours', 'colour_pairings',
    'shade_cards', 'gallery_projects', 'gallery_photos', 'gallery_ads', 'gallery_reviews',
    'customer_reviews', 'customer_review_media',
    'certifications', 'certification_attachments', 'certification_products',
    'site_state', 'enquiries', 'users', 'user_login_identifiers', 'activity_events', 'warranty_registrations', 'warranty_history_access'
  ] LOOP
    IF to_regclass(format('%I.%I', app_schema, target)) IS NULL THEN
      RAISE EXCEPTION 'Missing table %.%; apply earlier migrations before hardening.', app_schema, target;
    END IF;
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', app_schema, target);
    EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM PUBLIC', app_schema, target);
    FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') LOOP
      EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM %I', app_schema, target, role_name);
    END LOOP;
  END LOOP;
  EXECUTE format('REVOKE ALL ON FUNCTION %I.sync_user_login_identifiers() FROM PUBLIC', app_schema);
  -- This sequence belongs to Areva; avoid touching unrelated sequences in public.
  EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM PUBLIC', pg_get_serial_sequence(format('%I.activity_events', app_schema), 'event_sequence'));
  FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %I.sync_user_login_identifiers() FROM %I', app_schema, role_name);
    EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM %I', pg_get_serial_sequence(format('%I.activity_events', app_schema), 'event_sequence'), role_name);
    IF app_schema = 'areva' THEN
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA areva REVOKE ALL ON TABLES FROM %I', role_name);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA areva REVOKE ALL ON SEQUENCES FROM %I', role_name);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA areva REVOKE ALL ON FUNCTIONS FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON SCHEMA areva FROM %I', role_name);
    END IF;
  END LOOP;
  IF app_schema = 'areva' THEN REVOKE ALL ON SCHEMA areva FROM PUBLIC; END IF;
END;
$$;

COMMIT;

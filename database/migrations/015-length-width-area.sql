-- Run after 014. All products use length × width. Preserve single-coat floor products.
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
ALTER TABLE products DROP CONSTRAINT products_calculation_basis_check;
ALTER TABLE products ALTER COLUMN calculation_basis SET DEFAULT 'area';
UPDATE products SET calculation_basis = 'area' WHERE calculation_basis = 'wall';
ALTER TABLE products ADD CONSTRAINT products_calculation_basis_check
  CHECK (calculation_basis IN ('area', 'floor'));
COMMIT;

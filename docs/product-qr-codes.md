# Permanent product pages and QR codes

Each saved product has a permanent public address:

    https://your-company-domain.example/product/sheen-pro

The last part is the product's existing stable ID. QR codes contain this URL;
scanning with a phone camera opens that product's current details without sign-in.

## Use the Admin Portal

1. Open **Products** and save any pending catalogue changes.
2. Select **QR code** on the product's row.
3. Check the full destination address and use **Open product page** to verify it.
4. Use **Copy product link**, **Download PNG**, or **Download SVG for print**.
5. Give the SVG to the packaging designer, preserving its white border. Test
   the actual printed sample on Android and iPhone before a print run.

The PNG export is 1,024 × 1,024 pixels; SVG is scalable vector artwork.
Codes use black on white, error-correction level M, and a four-module quiet zone.
Avoid cropping that border, stretching the artwork or placing it over busy
backgrounds. Start with approximately 25–30 mm square for a short URL, then
confirm the size and placement with physical scan tests.

QR generation runs locally on the backend using the qrcode package. It does
not send product data to an external QR service. Downloads are generated on
request and do not consume the public upload quota.

## Select the permanent website address

By default, QR destinations use the origin where the admin service is running.
For a company/custom domain, set this backend environment variable:

    PUBLIC_SITE_URL=https://your-company-domain.example

Use an HTTP(S) origin with no subdirectory, query, fragment or credentials.
A trailing slash is normalized. Invalid values stop startup with a configuration
error. Restart/redeploy after changing the variable.

Before printing, make sure the configured domain:

- Is publicly reachable over HTTPS and remains under your control.
- Serves the application, or forwards the complete product path to it.
- Opens every intended product page correctly.

Localhost, temporary previews and test domains are for testing. A printed code
keeps the URL embedded when it was downloaded; changing an environment variable
cannot change existing printed codes. Preserve the old domain/path or configure
a redirect if the website later moves.

For a separate static frontend, deploy the updated browser build with its normal
SPA rewrite to index.html. Its /product/:id route reads the configured shared
content backend. Keep VITE_CONTENT_ORIGIN and PUBLIC_SITE_ORIGINS correct as
described in the main README. PUBLIC_SITE_URL should name the domain customers
will visit, not an API endpoint.

## Editing products and documents

- Names, descriptions, images and specifications can change without changing the
  destination. Product pages read the latest public CMS snapshot.
- The normal admin editor retains the product ID. Keep that record when editing
  products with printed packaging; deleting/recreating it creates a different ID.
- Product names in both website catalogue layouts also link to the permanent page.
- Direct pages include the image, technical/application details, warranty terms,
  published applicable documents, customer-care and warranty-registration links.
- Draft/unrelated documents and private account/audit data are excluded.
- A removed/unknown product returns a branded HTTP 404 Product unavailable page
  with a link to the current catalogue. It does not show another product.

The Node service renders the public page as HTML, so a direct scan does not
depend on the optional studio, iframe navigation or client JavaScript.

## Routes

| Route                              | Access | Result                                                                     |
| ---------------------------------- | ------ | -------------------------------------------------------------------------- |
| GET /product/:id                   | Public | Latest product HTML; HTTP 404 when unavailable.                            |
| GET /api/admin/products/:id/qr     | Admin  | Product ID, name, permanent URL and whether a public origin is configured. |
| GET /api/admin/products/:id/qr.png | Admin  | PNG image.                                                                 |
| GET /api/admin/products/:id/qr.svg | Admin  | SVG artwork.                                                               |

Adding ?download=1 to an image route sends an attachment disposition.
Unauthenticated/expired admin sessions cannot generate exports. Pending unsaved
products must be published before their QR code can be created.

## Data and SQL

No new SQL table or migration is needed. URLs derive from the existing
products.id field, which is already a primary key in the prepared schema.
The current running store remains private JSON; QR generation adds no fields
to product records and saves no binary QR files.

This is one destination per product type, not a unique per-bucket authentication,
batch tracking or anti-counterfeit system.

## Verification

Run:

    node --import tsx --test tests/product-qr.test.mjs
    npm run lint
    npm test
    npm run build

The QR regression tests independently decode real PNG exports, check multiple
products, edit/reorder saved records, verify the original URL remains stable,
test public/unavailable pages and ensure private exports require authentication.
They also cover configured/default origins, unsafe configuration, escaped text
and filtering of published applicable documents.

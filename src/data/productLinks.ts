/*
 * Build permanent product destinations from stable catalogue IDs.
 * Printed QR codes keep their destination when a product's editable details change.
 */
export function productPath(id: string): string {
  return "/product/" + encodeURIComponent(id);
}

/* Decode only a complete product path; malformed and unknown paths stay unavailable. */
export function productIdFromPath(path: string): string | null {
  const match = /^\/product\/([^/]+)\/?$/.exec(path);
  if (!match) return null;
  try {
    const id = decodeURIComponent(match[1]);
    return id && id.length <= 100 ? id : null;
  } catch {
    return null;
  }
}

/* Require a public HTTP(S) origin, with no credentials, query or subdirectory. */
export function publicSiteOrigin(value?: string): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw Error();
    return url.origin;
  } catch {
    throw Error(
      "PUBLIC_SITE_URL must be an HTTP(S) website origin without credentials, paths, query or fragment.",
    );
  }
}

/* Keep QR generation and public-page canonical links on the same URL contract. */
export function productUrl(id: string, origin: string): string {
  const validated = publicSiteOrigin(origin);
  if (!validated) throw Error("A public website origin is required.");
  return new URL(productPath(id), validated).href;
}

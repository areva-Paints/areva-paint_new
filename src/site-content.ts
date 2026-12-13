/*
 * Resolve the shared content service and its public media URLs.
 * A separately hosted frontend selects its backend at build time; admin cookies remain same-origin.
 */
import type { SiteContent } from "./admin/content-types";
// The existing public Render Static Site and admin Web Service must read one store.
// Other deployments can select their shared backend at build time.
/* Resolve a build-time backend choice or the maintained Render compatibility mapping. */
export function contentOrigin(): string {
  const configured = import.meta.env.VITE_CONTENT_ORIGIN?.trim();
  if (configured) return new URL(configured).origin;
  if (window.location.hostname === "areva-paint-new.onrender.com")
    return "https://areva-paint-new-admin.onrender.com";
  return window.location.origin;
}
/* Keep public API/navigation links attached to that same backend origin. */
export function contentUrl(path: string): string {
  return new URL(path, contentOrigin()).href;
}
/* Resolve backend-relative public media for split hosting without altering the stored CMS snapshot. */
export function resolveContentImages(content: SiteContent): SiteContent {
  const resolve = (path: string) =>
    path.startsWith("/") ? contentUrl(path) : path;
  return {
    ...content,
    certifications: (content.certifications ?? []).map((item) => ({ ...item, attachments: item.attachments.map((file) => ({ ...file, url: resolve(file.url) })) })),
    galleryReviews: [],
    approvedReviews: (content.approvedReviews ?? []).map(review => ({
      name: review.name, message: review.message, rating: review.rating, media: review.media.map(resolve),
    })),
    galleryAds: (content.galleryAds ?? []).map((ad) => ({
      ...ad,
      image: resolve(ad.image),
    })),
    galleryProjects: (content.galleryProjects ?? []).map((project) => ({
      ...project,
      photos: project.photos.map((photo) => ({
        ...photo,
        image: resolve(photo.image),
      })),
    })),
    products: content.products.map((p) => ({
      ...p,
      image: resolve(p.image),
      specSheetUrl: p.specSheetUrl && resolve(p.specSheetUrl),
    })),
    landingImages: content.landingImages.map((p) => ({
      ...p,
      image: resolve(p.image),
    })),
    shadeCards: content.shadeCards.map((p) => ({ ...p, url: resolve(p.url) })),
  };
}

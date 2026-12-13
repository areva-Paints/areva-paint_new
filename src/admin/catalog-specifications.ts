/*
 * Resolve specification PDFs for both catalogues while preserving the photo fallback for
 * products without literature.
 */
import type { Product } from "../types";
import type { CertificationDocument } from "./content-types";

/*
 * Older cards can carry the warranty heading under another document type.
 */
export function isWarrantyCard(card: CertificationDocument): boolean {
  return card.type === "warranty" ||
    /^warranty terms and conditions\b/i.test(card.title.trim());
}

/*
 * Before the Specifications field existed, some product literature was attached to
 * warranty cards. Never substitute general warranty terms.
 */
export function catalogSpecificationUrl(
  product: Product,
  cards: CertificationDocument[],
): string | null {
  if (product.specSheetUrl) return product.specSheetUrl;

  let categoryUrl: string | null = null;
  for (const card of cards) {
    if (!card.published || !isWarrantyCard(card)) continue;
    const direct = card.productIds.includes(product.id);
    if (!direct && !card.categoryIds?.includes(product.categoryId)) continue;

    const file = card.attachments.find(({ label }) =>
      /(?:^|[^a-z0-9])(?:product[\s_-]+literature|specifications?|technical[\s_-]+data[\s_-]+sheet|tds)(?:$|[^a-z0-9])/i.test(label),
    );
    if (!file) continue;
    if (direct) return file.url;
    categoryUrl ??= file.url;
  }
  return categoryUrl;
}

/*
 * Support the permanent product route when the frontend is hosted separately.
 * Loading failures stay distinct from a product that has actually been removed.
 */
import React, { useEffect } from "react";
import { useContentStatus, useSiteContent } from "../admin/ContentContext";
import { contentOrigin } from "../site-content";
import { productIdFromPath } from "../data/productLinks";
import { PublicProductPage } from "./PublicProductPage";
import "../../public/assets/product-details.css";
import "../../public/assets/certifications.css";
import "../../public/assets/product-page.css";

/* Resolve the permanent ID on static hosts and show a retry while content is unavailable. */
export function ProductLandingPage() {
  const content = useSiteContent();
  const { loading, error, reload } = useContentStatus();
  const id = productIdFromPath(window.location.pathname);
  const product = content?.products.find((item) => item.id === id) ?? null;
  useEffect(() => {
    document.title = product
      ? product.name + " | Areva Paints"
      : "Product details | Areva Paints";
  }, [product?.name]);
  if (!content && (loading || error))
    return (
      <main className="pp-page pp-loading" aria-live="polite">
        <h1>
          {error
            ? "Product details could not be loaded"
            : "Loading product details…"}
        </h1>
        {error && (
          <>
            <p>Please check your connection and try again.</p>
            <button type="button" className="pp-button" onClick={reload}>
              Try again
            </button>
          </>
        )}
      </main>
    );
  return (
    <PublicProductPage
      product={product}
      content={content}
      siteOrigin={contentOrigin()}
    />
  );
}

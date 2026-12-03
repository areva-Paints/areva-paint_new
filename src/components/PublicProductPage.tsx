/*
 * Render the same public product details for direct server visits and static frontends.
 * Only published documents and catalogue fields enter this view.
 */
import React from "react";
import type { Product } from "../types";
import type { SiteContent } from "../admin/content-types";
import { BrandLogo } from "./BrandLogo";
import { ProductWarrantyBadge } from "./ProductSummaryHeading";
import { ProductDocumentDownloads } from "./CertificationCards";
import { getProductDisplayDetails } from "../data/productDetails";

/* Keep direct server-rendered visits and the browser fallback on the same public product view. */
export function PublicProductPage({
  product,
  content,
  siteOrigin = "",
}: {
  product: Product | null;
  content: Pick<SiteContent, "products" | "certifications"> | null;
  siteOrigin?: string;
}) {
  const link = (path: string) => siteOrigin + path;
  const home = link("/attached-page");
  return (
    <div className="pp-page">
      <a className="pp-skip" href="#product-main">
        Skip to product details
      </a>
      <div className="pp-topline">Paint your dreams</div>
      <header className="pp-header">
        <a href={home} aria-label="Areva Paints home">
          <BrandLogo />
        </a>
        <nav aria-label="Website navigation">
          <a href={home + "#products/all"}>All products</a>
          <a href={link("/warranty")}>Warranty Registration</a>
        </nav>
      </header>
      <main id="product-main">
        {product ? (
          <>
            <nav className="pp-breadcrumb pp-wrap" aria-label="Breadcrumb">
              <a href={home}>Home</a>
              <span aria-hidden="true">/</span>
              <a
                href={
                  home + "#products/" + encodeURIComponent(product.categoryId)
                }
              >
                {product.categoryName}
              </a>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{product.name}</span>
            </nav>
            <section className="pp-hero pp-wrap" aria-labelledby="pp-title">
              <div className="pp-photo">
                {product.image ? (
                  <img
                    src={product.image}
                    alt={product.name}
                    width={520}
                    height={520}
                    fetchPriority="high"
                  />
                ) : (
                  <span>Areva Paints</span>
                )}
              </div>
              <div className="pp-overview">
                <div className="pp-heading">
                  <div>
                    <p className="pp-kicker">{product.categoryName}</p>
                    <h1 id="pp-title">{product.name}</h1>
                    <p className="pp-finish">{product.sheen}</p>
                  </div>
                  <ProductWarrantyBadge
                    product={product}
                    href={home + "#terms/" + encodeURIComponent(product.id)}
                  />
                </div>
                {product.tagline && (
                  <p className="pp-tagline">{product.tagline}</p>
                )}
                <p className="pp-description">{product.description}</p>
                <dl className="pp-specs">
                  {getProductDisplayDetails(product).map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="pp-actions">
                  <a className="pp-button" href={link("/warranty")}>
                    Register your warranty
                  </a>
                  <a
                    className="pp-button pp-button-light"
                    href={home + "#contact"}
                  >
                    Ask about this product
                  </a>
                </div>
              </div>
            </section>
            <div className="pp-wrap pp-sections">
              <section className="pp-panel" aria-labelledby="pp-application">
                <h2 id="pp-application">Application and care</h2>
                <dl className="pp-care">
                  {[
                    ["Surface preparation", product.specs.surfacePreparation],
                    [
                      "Recommended surfaces",
                      product.specs.recommendedSurfaces.join(", "),
                    ],
                    ["Recoat time", product.specs.recoatTime],
                    ["Thinning / cleaning medium", product.specs.thinnedWith],
                    ["VOC level", product.vocLevel],
                    ["Washability", product.washability],
                  ]
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                </dl>
              </section>
              <div className="pp-panel pp-documents">
                <ProductDocumentDownloads
                  content={content}
                  productId={product.id}
                />
                <a
                  className="pp-terms"
                  href={home + "#terms/" + encodeURIComponent(product.id)}
                >
                  View product terms and conditions →
                </a>
              </div>
            </div>
          </>
        ) : (
          <section
            className="pp-wrap pp-unavailable"
            aria-labelledby="pp-title"
          >
            <p className="pp-kicker">AREVA PAINTS</p>
            <h1 id="pp-title">Product unavailable</h1>
            <p>
              This product link is no longer available. Explore our current
              range or contact us for help.
            </p>
            <a className="pp-button" href={home + "#products/all"}>
              Explore all products
            </a>
          </section>
        )}
      </main>
      <footer className="pp-footer pp-wrap">
        <span>Areva Paints</span>
        <a href={home + "#contact"}>Customer care</a>
      </footer>
    </div>
  );
}

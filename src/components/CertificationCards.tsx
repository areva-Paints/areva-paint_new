/*
 * Render only published CMS document cards and product-linked PDF downloads.
 * File URLs are public catalogue documents, never private warranty receipts.
 */
import React from "react";
import { isWarrantyCard } from "../admin/catalog-specifications";
import { CATEGORIES } from "../data/paintsData";
import { documentAppliesToProduct } from "../data/warrantyTerms";
import {
  DOCUMENT_TYPES,
  type CertificationDocument,
  type SiteContent,
} from "../admin/content-types";

type Content = Pick<SiteContent, "certifications" | "products">;
/* Format a stored date for display while retaining an empty-value fallback. */
const date = (value: string) =>
  new Date(value + "T12:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
/* Render public PDF download links with their curated document labels. */
function Attachments({ item }: { item: CertificationDocument }) {
  return (
    <ul className="cd-downloads">
      {item.attachments.map((file) => (
        <li key={file.id}>
          {item.type === "certification" && (
            <a
              href={file.url + "?view=inline"}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View ${file.label} for ${item.title} in a new tab`}
            >
              View PDF
            </a>
          )}{" "}
          <a
            href={file.url}
            target="_blank"
            rel="noopener noreferrer"
            download={file.label + ".pdf"}
            aria-label={`Download ${file.label} for ${item.title}`}
          >
            <span aria-hidden="true">↓</span> {file.label} <small>PDF</small>
          </a>
        </li>
      ))}
    </ul>
  );
}
/* Select published cards and display them in CMS order. */
export function CertificationsSection({
  content,
}: {
  content: Content | null;
}) {
  const items = (content?.certifications ?? []).filter(
    (item) => item.published && !isWarrantyCard(item),
  ).flatMap((item) =>
    item.type === "certification" && item.attachments.length > 1
      ? item.attachments.map((file) => ({ ...item, attachments: [file] }))
      : [item],
  );
  return (
    <section id="certs" className="cd-section" aria-labelledby="cd-title">
      <div className="cd-wrap">
        <h2 id="cd-title" className="cd-title">
          Certifications and documents
        </h2>
        <p className="cd-intro">
          View published certificates, test reports and technical documents.
        </p>
        {items.length ? (
          <div className="cd-grid">
            {items.map((item) => {
              const products = (content?.products ?? []).filter((product) =>
                item.productIds.includes(product.id),
              );
              const categories = CATEGORIES.filter((category) =>
                item.categoryIds?.includes(category.id),
              );
              return (
                <article key={item.id + ":" + (item.attachments[0]?.id ?? "")} className={item.type === "certification" ? "cd-card cd-certificate" : "cd-card"}>
                  <span className="cd-label">
                    {item.label || DOCUMENT_TYPES[item.type]}
                  </span>
                  <h3>{item.title}</h3>
                  <p className="cd-description">{item.description}</p>
                  {(item.issuer ||
                    item.reference ||
                    item.issuedOn ||
                    item.validUntil) && (
                    <dl className="cd-metadata">
                      {item.issuer && (
                        <div>
                          <dt>Issued by</dt>
                          <dd>{item.issuer}</dd>
                        </div>
                      )}
                      {item.reference && (
                        <div>
                          <dt>Reference</dt>
                          <dd>{item.reference}</dd>
                        </div>
                      )}
                      {item.issuedOn && (
                        <div>
                          <dt>Issued on</dt>
                          <dd>
                            <time dateTime={item.issuedOn}>
                              {date(item.issuedOn)}
                            </time>
                          </dd>
                        </div>
                      )}
                      {item.validUntil && (
                        <div>
                          <dt>Valid until</dt>
                          <dd>
                            <time dateTime={item.validUntil}>
                              {date(item.validUntil)}
                            </time>
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {(products.length > 0 || categories.length > 0) && (
                    <p className="cd-products">
                      <strong>Applies to</strong>{" "}
                      {[
                        ...categories.map((category) => category.name),
                        ...products.map((product) => product.name),
                      ].join(", ")}
                    </p>
                  )}
                  {item.type === "certification" ? (
                    <div className="cd-previews">
                      {item.attachments.map((file) => (
                        <figure key={file.id + file.url} aria-label={file.label}>
                          {React.createElement("areva-certificate", {
                            "data-src": file.url,
                            "aria-label": item.title + " — " + file.label,
                          })}
                        </figure>
                      ))}
                    </div>
                  ) : <Attachments item={item} />}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="cd-empty">
            Documents will appear here when published by Areva Paints.
          </p>
        )}
      </div>
    </section>
  );
}
/* Select published documents linked to the current product. */
export function ProductDocumentDownloads({
  content,
  productId,
  excludeWarranty = false,
}: {
  content: Content | null;
  productId: string;
  excludeWarranty?: boolean;
}) {
  const items = (content?.certifications ?? []).filter(
    (item) =>
      item.published &&
      (!excludeWarranty || !isWarrantyCard(item)) &&
      !!content?.products.some(
        (product) =>
          product.id === productId && documentAppliesToProduct(item, product),
      ),
  );
  if (!items.length) return null;
  return (
    <section className="cd-product-documents" aria-label="Product documents">
      <h3>Certifications and documents</h3>
      {items.map((item) => (
        <div key={item.id}>
          <h4>{item.title}</h4>
          <Attachments item={item} />
        </div>
      ))}
    </section>
  );
}

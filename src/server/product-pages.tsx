/*
 * Serve permanent product pages directly, including useful HTML without JavaScript.
 * Read the latest public snapshot on every visit and return a real 404 for removed IDs.
 */
import React from "react";
import express, { type Request } from "express";
import { renderToStaticMarkup } from "react-dom/server";
import { readPublicContent } from "../admin/content-store";
import { PublicProductPage } from "../components/PublicProductPage";
import { productUrl, publicSiteOrigin } from "../data/productLinks";

/* Use an explicitly configured print domain, falling back to the current service origin. */
export function productRequestOrigin(req: Request): string {
  return (
    publicSiteOrigin(process.env.PUBLIC_SITE_URL) ??
    publicSiteOrigin(req.protocol + "://" + req.get("host"))!
  );
}

/* Escape metadata as text rather than concatenate untrusted names into markup. */
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]!,
  );

export const productPagesRouter = express.Router();
productPagesRouter.get(["/", "/:id", "/*"], (req, res) => {
  const content = readPublicContent();
  const product = req.params.id
    ? (content.products.find((item) => item.id === req.params.id) ?? null)
    : null;
  const title = product
    ? product.name + " | Areva Paints"
    : "Product unavailable | Areva Paints";
  const canonical = product
    ? productUrl(product.id, productRequestOrigin(req))
    : "";
  const view = renderToStaticMarkup(
    <PublicProductPage product={product} content={content} />,
  );
  res.setHeader("Cache-Control", "no-store");
  res
    .status(product ? 200 : 404)
    .type("html")
    .send(
      '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        "<title>" +
        escape(title) +
        "</title>" +
        (product
          ? '<meta name="description" content="' +
            escape(product.description.slice(0, 300)) +
            '">' +
            '<link rel="canonical" href="' +
            escape(canonical) +
            '">'
          : '<meta name="robots" content="noindex">') +
        '<link rel="stylesheet" href="/assets/brand.css">' +
        '<link rel="stylesheet" href="/assets/product-details.css">' +
        '<link rel="stylesheet" href="/assets/certifications.css">' +
        '<link rel="stylesheet" href="/assets/product-page.css"></head><body class="pp-document">' +
        view +
        "</body></html>",
    );
});

import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CertificationsSection, ProductDocumentDownloads } from "../src/components/CertificationCards.tsx";
import {
  catalogSpecificationUrl,
  isWarrantyCard,
} from "../src/admin/catalog-specifications.ts";

const product = { id: "paint", categoryId: "interior" };
const literature = {
  title: "Warranty terms and conditions — Interior Paints",
  type: "warranty",
  published: true,
  productIds: [],
  categoryIds: ["interior"],
  attachments: [
    { id: "terms-file", label: "Warranty terms", url: "/uploads/terms.pdf" },
    { id: "literature-file", label: "Areva_ROF_LEXA_Product_Literature(1)", url: "/uploads/category.pdf" },
  ],
};

test("the catalog hides the terms card and opens its published product literature", () => {
  for (const type of ["warranty", "other"]) {
    const card = { ...literature, type };
    assert.equal(isWarrantyCard(card), true);
    assert.equal(catalogSpecificationUrl(product, [card]), "/uploads/category.pdf");
  }
  assert.equal(isWarrantyCard({ type: "test_report", title: "Test report" }), false);
});

test("a product upload takes priority over product and category literature", () => {
  const cards = [
    literature,
    {
      ...literature,
      productIds: [product.id],
      categoryIds: [],
      attachments: [{ label: "Specifications", url: "/uploads/product.pdf" }],
    },
  ];
  assert.equal(catalogSpecificationUrl(product, cards), "/uploads/product.pdf");
  const upload = { ...product, specSheetUrl: "/uploads/new.pdf" };
  assert.equal(catalogSpecificationUrl(upload, cards), upload.specSheetUrl);
});

test("preserve the photo dialog for general terms, hidden or unrelated files", () => {
  const cards = [
    { ...literature, attachments: literature.attachments.slice(0, 1) },
    { ...literature, published: false },
    { ...literature, categoryIds: ["exterior"] },
    { ...literature, categoryIds: [] },
  ];
  assert.equal(catalogSpecificationUrl(product, cards), null);
});

test("the specifications view hides the warranty heading and link but keeps linked reports", () => {
  const report = {
    ...literature,
    id: "report",
    type: "test_report",
    title: "Washability report",
    attachments: [{ id: "report-pdf", label: "Test report", url: "/uploads/report.pdf" }],
  };
  const content = {
    products: [product],
    certifications: [{ ...literature, id: "terms" }, report],
  };
  const render = (excludeWarranty) => renderToStaticMarkup(
    createElement(ProductDocumentDownloads, { content, productId: product.id, excludeWarranty }),
  );
  const html = render(true);
  assert.doesNotMatch(html, /Warranty terms|Product_Literature|category\.pdf/);
  assert.match(html, /Washability report/);
  assert.match(render(false), /Warranty terms and conditions/);
  content.certifications.pop();
  assert.equal(render(true), "");
});

test("the public certificate section shows every certificate inline and keeps warranty terms separate", () => {
  const certificate = {
    ...literature, type: "certification", id: "cert", title: "Membership",
    attachments: [
      { id: "a", label: "First", url: "/uploads/a.pdf" },
      { id: "b", label: "Second", url: "/uploads/b.pdf" },
    ],
  };
  const content = { products: [], certifications: [
    { ...literature, id: "terms" },
    { ...literature, id: "legacy", type: "other" },
    { ...certificate, id: "draft", published: false, title: "Hidden certificate" },
    certificate,
    { ...certificate, id: "second", title: "Second certificate", attachments: [certificate.attachments[1]] },
  ] };
  const render = () => renderToStaticMarkup(createElement(CertificationsSection, { content }));
  const html = render();
  assert.doesNotMatch(html, /Warranty terms|terms\.pdf|category\.pdf|Hidden certificate|View PDF|download|<a /i);
  assert.equal(html.match(/class="cd-card cd-certificate"/g)?.length, 3);
  assert.match(html, /<h3>Membership<.h3><p class="cd-description">.*?<areva-certificate /s);
  assert.equal(html.match(/<areva-certificate /g)?.length, 3);
  assert.match(html, /data-src="\/uploads\/a.pdf".*data-src="\/uploads\/b.pdf".*Second certificate/);
  content.certifications.push({ ...certificate, id: "report", type: "test_report", title: "Test report" });
  assert.match(render(), /download="First.pdf"/);
  content.certifications = [literature];
  assert.match(render(), /Documents will appear here/);
});

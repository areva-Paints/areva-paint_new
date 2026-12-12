import test from "node:test";
import assert from "node:assert/strict";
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
    { label: "Warranty terms", url: "/uploads/terms.pdf" },
    { label: "Areva_ROF_LEXA_Product_Literature(1)", url: "/uploads/category.pdf" },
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

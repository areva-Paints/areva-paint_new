import test from "node:test";
import assert from "node:assert/strict";
import { testServer } from "./helpers/server.mjs";

test("Special Products is available before assignment and filters saved products", async () => {
  const server = await testServer();
  try {
    await server.start();
    const route = "/api/products?category=special-products";
    const initial = await (await server.request(route)).json();
    const category = initial.categories.find((c) => c.id === "special-products");
    assert.equal(category.name, "Special Products");
    assert.equal(initial.total, 0);
    const html = await (await server.request("/attached-page")).text();
    assert.ok(html.includes('href="#products/special-products"'));
    assert.ok(html.includes('["Special Products",'));
    await server.login();
    const content = await (await server.request("/api/admin/content")).json();
    const product = content.products[0];
    product.categoryId = category.id;
    product.categoryName = category.name;
    const saved = await server.request("/api/admin/content", content, "PUT");
    assert.equal(saved.status, 200);
    const result = await (await server.request(route)).json();
    assert.deepEqual(result.products.map((p) => p.id), [product.id]);
    assert.equal(result.products[0].categoryName, category.name);
  } finally {
    await server.dispose();
  }
});

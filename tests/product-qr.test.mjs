/*
 * Verify that printed QR destinations survive edits and lead to current public product data.
 * Decode real PNG exports independently and keep all writes in disposable local stores.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import crypto from "node:crypto";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  productPath,
  productIdFromPath,
  productUrl,
  publicSiteOrigin,
} from "../src/data/productLinks.ts";
import { PublicProductPage } from "../src/components/PublicProductPage.tsx";
import { PRODUCTS } from "../src/data/paintsData.ts";

test("permanent product links preserve IDs and accept only explicit website origins", () => {
  const id = 'paint / " & # + 日本';
  assert.equal(productIdFromPath(productPath(id)), id);
  assert.equal(productIdFromPath(productPath(id) + "/"), id);
  for (const invalid of [
    "/",
    "/product",
    "/product/",
    "/product/a/b",
    "/product/%E0%A4",
    "/product/" + "a".repeat(101),
  ])
    assert.equal(productIdFromPath(invalid), null);
  assert.equal(publicSiteOrigin(undefined), null);
  assert.equal(publicSiteOrigin("  "), null);
  assert.equal(
    publicSiteOrigin(" https://paints.example.test/ "),
    "https://paints.example.test",
  );
  assert.equal(
    productUrl(id, "https://paints.example.test/"),
    "https://paints.example.test" + productPath(id),
  );
  for (const invalid of [
    "javascript:alert(1)",
    "//example.test",
    "https://user:password@example.test",
    "https://example.test/admin",
    "https://example.test?key=value",
    "https://example.test#home",
  ])
    assert.throws(() => publicSiteOrigin(invalid), /PUBLIC_SITE_URL/);
});

test("product pages escape editable text and show only applicable published downloads", () => {
  const product = { ...PRODUCTS[0], name: '<script>alert("name")</script>' };
  const document = {
    id: "published",
    title: "Product TDS",
    description: "",
    type: "tds",
    published: true,
    productIds: [product.id],
    categoryIds: [],
    attachments: [
      { id: "pdf", label: "Technical data", url: "/uploads/product.pdf" },
    ],
  };
  const content = {
    products: [product],
    certifications: [
      document,
      { ...document, id: "draft", title: "PRIVATE DRAFT", published: false },
      {
        ...document,
        id: "other",
        title: "UNRELATED PRODUCT",
        productIds: ["another-product"],
      },
    ],
  };
  const html = renderToStaticMarkup(
    createElement(PublicProductPage, { product, content }),
  );
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("Product TDS"));
  assert.ok(html.includes("/uploads/product.pdf"));
  assert.ok(!html.includes("PRIVATE DRAFT"));
  assert.ok(!html.includes("UNRELATED PRODUCT"));
  assert.ok(html.includes("/attached-page#terms/" + product.id));
  assert.ok(html.includes('href="/warranty"'));
});

/* Launch the actual production HTTP routes with private fixture credentials and files. */
async function fixture(t, configuredOrigin = "") {
  const dir = await mkdtemp(path.join(os.tmpdir(), "areva-product-qr-"));
  const port = await new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.on("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const selected = listener.address().port;
      listener.close(() => resolve(selected));
    });
  });
  const base = "http://127.0.0.1:" + port;
  const password = crypto.randomBytes(24).toString("hex");
  const processHandle = spawn(
    process.execPath,
    ["--import", "tsx", "server.ts"],
    {
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(port),
        CONTENT_DATA_DIR: dir,
        ADMIN_USERNAME: "admin",
        ADMIN_PASSWORD: password,
        ADMIN_TEST_LOGIN: "false",
        PUBLIC_SITE_URL: configuredOrigin,
        TRUST_PROXY_HOPS: "0",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let logs = "";
  for (const stream of [processHandle.stdout, processHandle.stderr])
    stream.on("data", (chunk) => {
      logs += chunk;
    });
  t.after(async () => {
    if (processHandle.exitCode === null) {
      const ended = new Promise((resolve) =>
        processHandle.once("exit", resolve),
      );
      processHandle.kill();
      await ended;
    }
    await rm(dir, { recursive: true, force: true });
  });
  for (let attempt = 0; attempt < 150; attempt++) {
    if (processHandle.exitCode !== null) throw Error(logs);
    try {
      if ((await fetch(base + "/api/health")).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (attempt === 149)
      throw Error("Product fixture startup timeout: " + logs);
  }
  const login = await fetch(base + "/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const request = (target, init = {}) =>
    fetch(base + target, {
      ...init,
      headers: { Cookie: cookie, ...init.headers },
    });
  return { base, cookie, request };
}

test("real QR exports decode to stable product pages and reflect saved edits without exposing private data", async (t) => {
  const origin = "https://paints.example.test";
  const { base, request } = await fixture(t, origin);
  let content = await (await request("/api/admin/content")).json();
  const original = content.products[0];
  const second = content.products[1];
  const endpoint =
    "/api/admin/products/" + encodeURIComponent(original.id) + "/qr";
  const destination = productUrl(original.id, origin);

  for (const suffix of ["", ".svg", ".png"])
    assert.equal((await fetch(base + endpoint + suffix)).status, 401);
  const metadata = await (
    await request(endpoint, {
      headers: { "X-Forwarded-Host": "untrusted.example.test" },
    })
  ).json();
  assert.equal(metadata.url, destination);
  assert.equal(metadata.productId, original.id);
  assert.equal(metadata.configuredPublicUrl, true);

  /* Independently decode two actual exported PNG files to catch wrong-product/index mapping. */
  for (const product of [original, second]) {
    const response = await request(
      "/api/admin/products/" +
        encodeURIComponent(product.id) +
        "/qr.png?download=1",
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /image\/png/);
    assert.match(
      response.headers.get("content-disposition"),
      /attachment; filename="areva-/,
    );
    const png = PNG.sync.read(Buffer.from(await response.arrayBuffer()));
    assert.equal(png.width, 1024);
    assert.equal(png.height, 1024);
    assert.deepEqual([...png.data.subarray(0, 4)], [255, 255, 255, 255]);
    const decoded = jsQR(
      new Uint8ClampedArray(png.data),
      png.width,
      png.height,
    );
    assert.equal(decoded?.data, productUrl(product.id, origin));
  }
  for (const product of content.products) {
    const response = await request(
      "/api/admin/products/" + encodeURIComponent(product.id) + "/qr.svg",
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /image\/svg\+xml/);
    assert.match(await response.text(), /<svg[^>]+viewBox=/);
    const page = await fetch(base + productPath(product.id));
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes(product.name.replace(/&/g, "&amp;")));
    assert.ok(
      html.includes(
        'rel="canonical" href="' + productUrl(product.id, origin) + '"',
      ),
    );
  }

  const changed = {
    ...original,
    name: "QR update & latest finish",
    description: 'New details <script>alert("unsafe")</script>',
  };
  content = {
    ...content,
    products: [
      ...content.products.filter((item) => item.id !== original.id),
      changed,
    ],
  };
  const save = await request("/api/admin/content", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(content),
  });
  assert.equal(save.status, 200, await save.clone().text());
  content = await save.json();
  const updated = await (await fetch(base + productPath(original.id))).text();
  assert.ok(updated.includes("QR update &amp; latest finish"));
  assert.ok(updated.includes("&lt;script&gt;"));
  assert.ok(!updated.includes("<script>"));
  assert.ok(!updated.includes("passwordHash"));
  assert.ok(!updated.includes("adminHistory"));
  assert.equal((await (await request(endpoint)).json()).url, destination);
  assert.equal(
    (await fetch(base + productPath(original.id) + "/")).status,
    200,
  );

  const removal = await request("/api/admin/content", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...content,
      products: content.products.filter((item) => item.id !== original.id),
    }),
  });
  assert.equal(removal.status, 200, await removal.clone().text());
  for (const missing of [
    productPath(original.id),
    "/product/does-not-exist",
    "/product",
    "/product/invalid/nested",
  ]) {
    const page = await fetch(base + missing);
    assert.equal(page.status, 404);
    assert.ok((await page.text()).includes("Product unavailable"));
  }
  assert.equal((await request(endpoint)).status, 404);
  assert.equal((await request(endpoint + ".png")).status, 404);
});

test("QR destinations default to the serving origin and exports require a live admin session", async (t) => {
  const { base, request } = await fixture(t);
  const endpoint = "/api/admin/products/sheen-pro/qr";
  const details = await (await request(endpoint)).json();
  assert.equal(details.url, base + "/product/sheen-pro");
  assert.equal(details.configuredPublicUrl, false);
  const response = await fetch(details.url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  const logout = await request("/api/admin/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(logout.status, 200);
  assert.equal((await request(endpoint + ".svg")).status, 401);
});

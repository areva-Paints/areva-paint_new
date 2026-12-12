/* Published catalogue records keep their explicit family and identity across
 * the API, preserved page, and React palette. No RGB-based regrouping is allowed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { catalogueFamilies, filterShades } from "../src/data/shadeFamilies.ts";
import { ShadeLibrary } from "../src/components/ShadeLibrary.tsx";
import { testServer } from "./helpers/server.mjs";

const colours = [
  {
    name: "Red saved under Blues & <test>",
    code: "SYNC01",
    hex: "#EF1234",
    family: "Blues",
    tones: ["Warm"],
    goesWellWith: [],
  },
  {
    name: "Same HEX, different record",
    code: "SYNC02",
    hex: "#EF1234",
    family: "Greens",
    tones: [],
    goesWellWith: [],
  },
  {
    name: "Deep Sea",
    code: "SYNC03",
    hex: "#213255",
    family: "Blues",
    tones: ["Cool"],
    goesWellWith: [],
  },
];

test("visualizer families and cards come from saved metadata, with no fabricated fallback colours", () => {
  assert.deepEqual(catalogueFamilies(colours), [
    { name: "Blues", color: "#EF1234" },
    { name: "Greens", color: "#EF1234" },
  ]);
  assert.deepEqual(
    filterShades(colours, "Blues", "All", "").map((s) => s.code),
    ["SYNC01", "SYNC03"],
  );
  assert.deepEqual(
    filterShades(colours, "Greens", "All", "").map((s) => s.code),
    ["SYNC02"],
  );
  const html = renderToStaticMarkup(
    React.createElement(ShadeLibrary, {
      shades: colours,
      visualizer: true,
      selectedCode: "SYNC02",
    }),
  );
  assert.deepEqual(
    [...html.matchAll(/data-shade-family="([^"]+)"/g)].map((m) => m[1]),
    ["All Shades", "Blues", "Greens"],
  );
  assert.equal(
    (html.match(/class="shade-swatch"/g) || []).length,
    colours.length,
  );
  assert.equal(
    (html.match(/aria-pressed="true" aria-label="Apply /g) || []).length,
    1,
    "Same-HEX records are selected by code",
  );
  assert.ok(html.includes("Red saved under Blues &amp; &lt;test&gt;"));
  assert.ok(!html.includes("White base"));
  const empty = renderToStaticMarkup(
    React.createElement(ShadeLibrary, { shades: [], visualizer: true }),
  );
  assert.ok(!empty.includes('class="shade-swatch"'));
  assert.deepEqual(
    [...empty.matchAll(/data-shade-family="([^"]+)"/g)].map((m) => m[1]),
    ["All Shades"],
  );
});

test("a published catalogue replaces the API and page records without default families or duplicate shades", async () => {
  const s = await testServer();
  try {
    await s.start();
    await s.login();
    const current = await (await s.request("/api/admin/content")).json();
    const save = await s.request(
      "/api/admin/content",
      { ...current, shadeCards: [], colours: [...colours,
        { ...colours[0], code: "PRIVATE01", published: false },
      ] },
      "PUT",
    );
    assert.equal(save.status, 200);
    const content = await (await s.request("/api/content")).json();
    assert.deepEqual(content.colours, colours);
    assert.equal((await (await s.request("/api/admin/content")).json()).colours.at(-1).published, false);
    const blue = await (await s.request("/api/shades?family=Blues")).json();
    assert.deepEqual(
      blue.shades.map((shade) => shade.code),
      ["SYNC01", "SYNC03"],
    );
    const html = await (await s.request("/attached-page")).text();
    assert.ok(!html.includes("PRIVATE01"));
    const palette = html.slice(
      html.indexOf('class="colour-shade-panel"'),
      html.indexOf('id="calculator"'),
    );
    assert.ok(palette.includes('data-shade-code="SYNC01"'));
    assert.ok(palette.includes('data-shade-family-name="Blues"'));
    assert.ok(!palette.includes('data-shade-family="Oranges"'));
    assert.ok(html.includes('<dialog class="colour-shade-panel"'));
    assert.ok(html.includes('class="ap-picker-open" aria-haspopup="dialog"'));
    assert.ok(html.includes('aria-label="Close colour picker"'));
    assert.ok(html.includes("/assets/shade-catalogue.js?v=3"));
    assert.ok(
      html.indexOf('class="colour-room-panel"') <
        html.indexOf('id="photoPaintViewport"'),
    );
  } finally {
    await s.dispose();
  }
});

test("AP 2025 cards serve all ten original PDFs with distinct selectable swatches", async () => {
  const s = await testServer();
  try {
    await s.start();
    const { colours, shadeCards } = await (await s.request("/api/content")).json();
    assert.equal(new Set(colours.map((shade) => shade.code)).size, 892);
    assert.deepEqual(shadeCards.map((card) => [
      card.family, colours.filter((shade) => shade.family === card.family).length,
    ]), [
      ["Warm Neutrals", 101], ["Fresh Greens", 99], ["Calm Blues", 93],
      ["Soft Pastels", 140], ["Royal Purples", 90], ["Terracotta", 54],
      ["Earth Tones", 78], ["Modern Greys", 68], ["Sunny Yellows", 87],
      ["Ocean Teals", 82],
    ]);
    assert.deepEqual(
      filterShades(colours, "Modern Greys", "All", "8266").map((c) => [c.name, c.printedCode || c.code]),
      [["Bali Blue", "8266"], ["Charcoal Shadow", "8266"]],
    );
    for (const card of shadeCards) {
      const pdf = await s.request(card.url);
      assert.equal(pdf.status, 200);
      assert.match(pdf.headers.get("content-type"), /application\/pdf/);
      assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
    }
  } finally {
    await s.dispose();
  }
});

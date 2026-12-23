import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { prepareImport } from "../scripts/stage-postgres.mjs";

test("staging preserves JSON, ignores unrelated files and refuses overwrites", async t => {
  const dir = mkdtempSync(join(tmpdir(), "stage-"));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const db = new PGlite();
  t.after(() => db.close());
  const body = { name: "Painter's 🎨", url: "/uploads/test.pdf" };
  writeFileSync(join(dir,"other.json"), "{}");
  assert.throws(() => prepareImport(dir), /No recognized/);
  writeFileSync(join(dir,"content.json"), JSON.stringify(body));
  writeFileSync(join(dir,"warranties.json"), "bad");
  assert.throws(() => prepareImport(dir), /Invalid JSON/);
  writeFileSync(join(dir,"warranties.json"), "[]");
  const {sql} = prepareImport(dir);
  await db.exec(sql);
  await assert.rejects(db.exec(sql), /already exists/);
  await db.exec("ROLLBACK");
  const result = await db.query("SELECT body FROM areva_staging.documents ORDER BY store");
  assert.deepEqual(result.rows, [{body}, {body:[]}]);
});

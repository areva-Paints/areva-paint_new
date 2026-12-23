// Offline import only. Never read arbitrary files from the upload directories.
import { readFileSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const stores = [
  "content", "enquiries", "customer-reviews", "warranties",
  "warranty-uploads", "warranty-site-uploads", "warranty-history-access",
];

export function prepareImport(directory) {
  if (!directory) throw Error("Set CONTENT_DATA_DIR to an offline copy.");
  const statements = [
    "BEGIN;",
    "CREATE SCHEMA areva_staging;",
    "REVOKE ALL ON SCHEMA areva_staging FROM PUBLIC;",
    "CREATE TABLE areva_staging.documents (store text PRIMARY KEY, body jsonb NOT NULL);",
    "REVOKE ALL ON areva_staging.documents FROM PUBLIC;",
  ];
  const included = [];
  for (const store of stores) {
    const file = join(directory, store + ".json");
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat) continue;
    if (!stat.isFile()) throw Error("Expected regular file for " + store);
    const bytes = readFileSync(file);
    let value;
    try {
      value = JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(bytes));
    } catch {
      throw Error("Invalid JSON in " + store);
    }
    if (!value || typeof value !== "object" || (store === "content" && Array.isArray(value)))
      throw Error("Unexpected document in " + store);
    // Hex keeps untrusted content out of SQL and psql command syntax.
    statements.push(`INSERT INTO areva_staging.documents VALUES ('${store}', convert_from(decode('${bytes.toString("hex")}', 'hex'), 'UTF8')::jsonb);`);
    included.push(store);
  }
  if (!included.length) throw Error("No recognized stores found.");
  statements.push("COMMIT;");
  return { included, sql: statements.join("\n") };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { included, sql } = prepareImport(process.env.CONTENT_DATA_DIR);
  console.log("Found", included.join(", "));
  if (process.argv[2] === "--apply") {
    if (!process.env.PGDATABASE || !process.env.PGHOST) throw Error("Specify PGHOST and PGDATABASE.");
    const result = spawnSync("psql", ["-X", "-w", "-q", "-v", "ON_ERROR_STOP=1"], {
      input: sql, stdio: ["pipe", "ignore", "ignore"],
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error("Import failed. Check connection, permissions and existing staging schema.");
    console.log("Committed staging snapshot.");
  } else console.log("Dry run. No database writes.");
}

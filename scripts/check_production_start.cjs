/* Verify the actual pruned deployment shape using a disposable private store.
 * Run after npm run build and npm prune --omit=dev; no hosted service is used.
 */
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

/* Fail early if development tooling accidentally remains in the runtime image. */
for (const name of ["vite", "@vitejs/plugin-react", "@tailwindcss/vite"]) {
  let installed = false;
  try {
    require.resolve(name);
    installed = true;
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
  }
  assert.equal(
    installed,
    false,
    `Prune development dependencies before this check: ${name}`,
  );
}

/* Reserve an available local test port without assuming a developer's port 3000. */
async function availablePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolve);
  });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

/* Exercise real startup, static serving and admin authorization without Vite. */
async function check() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "areva-production-start-"));
  let server;
  let output = "";
  try {
    const port = await availablePort();
    const base = `http://127.0.0.1:${port}`;
    const password = crypto.randomBytes(24).toString("hex");
    server = spawn(process.execPath, ["--import", "tsx", "scripts/start-production.mjs"], {
      cwd: path.resolve(__dirname, ".."),
      env: {
        ...process.env,
        NODE_ENV: "development",
        PORT: String(port),
        CONTENT_DATA_DIR: dir,
        ADMIN_USERNAME: "review-admin",
        ADMIN_PASSWORD: password,
        ADMIN_TEST_LOGIN: "false",
        TRUST_PROXY_HOPS: "0",
        WARRANTY_OTP_MODE: "demo",
        PUBLIC_SITE_ORIGINS: "",
        PUBLIC_SITE_URL: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.on("data", (chunk) => (output += chunk));
    server.stderr.on("data", (chunk) => (output += chunk));
    server.on("error", (error) => (output += error.message));
    let ready = false;
    for (let attempt = 0; attempt < 150; attempt++) {
      if (server.exitCode !== null)
        throw Error(output || "Production process exited.");
      try {
        ready = (await fetch(base + "/api/health")).ok;
      } catch {}
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, "Production startup timed out. " + output);
    const page = await fetch(base + "/");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /id="root"/);
    for (const route of ["/admin", "/warranty", "/attached-page"]) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200, route);
      assert.match(response.headers.get("content-type"), /text\/html/, route);
    }
    assert.equal((await fetch(base + "/api/admin/content")).status, 401);
    const login = await fetch(base + "/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "review-admin", password }),
    });
    assert.equal(login.status, 200);
    assert.match(login.headers.get("set-cookie"), /; Secure(?:;|$)/i);
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const content = await fetch(base + "/api/admin/content", {
      headers: { Cookie: cookie },
    });
    assert.equal(content.status, 200);
    const snapshot = await content.json();
    assert.ok(snapshot.products.length > 0);
    /* Verify the protected downloads include the backend files needed by the review routes. */
    const JSZip = require("jszip");
    for (const route of ["download", "download-code"]) {
      const url = base + "/api/project/" + route;
      assert.equal((await fetch(url)).status, 401);
      const response = await fetch(url, { headers: { Cookie: cookie } });
      assert.equal(response.status, 200, route);
      const archive = await JSZip.loadAsync(await response.arrayBuffer());
      for (const file of [
        "server.ts", "src/server/reviews.ts", "src/server/review-store.ts",
        "src/server/review-media.ts", "src/reviews/types.ts", "ADMIN.md",
      ]) {
        assert.ok(archive.file(file), route + " missing " + file);
      }
      assert.equal(archive.file(".env"), null);
    }
    /* Generate real QR exports with production-only dependencies and open their public target. */
    const id = encodeURIComponent(snapshot.products[0].id);
    const productPage = await fetch(base + "/product/" + id);
    assert.equal(productPage.status, 200);
    assert.match(await productPage.text(), /id="pp-title"/);
    const qrEndpoint = base + "/api/admin/products/" + id + "/qr";
    assert.equal((await fetch(qrEndpoint + ".png")).status, 401);
    const metadata = await fetch(qrEndpoint, { headers: { Cookie: cookie } });
    assert.equal(metadata.status, 200);
    assert.equal((await metadata.json()).url, base + "/product/" + id);
    for (const format of ["svg", "png"]) {
      const file = await fetch(qrEndpoint + "." + format, {
        headers: { Cookie: cookie },
      });
      assert.equal(file.status, 200);
      if (format === "svg") {
        assert.match(file.headers.get("content-type"), /image\/svg\+xml/);
        assert.match(await file.text(), /<svg/);
      } else {
        assert.match(file.headers.get("content-type"), /image\/png/);
        const png = Buffer.from(await file.arrayBuffer());
        assert.deepEqual(
          [...png.subarray(0, 8)],
          [137, 80, 78, 71, 13, 10, 26, 10],
        );
      }
    }
    console.log(
      "Pruned production startup passed: public/admin/warranty/product HTML, protected admin content, both source ZIPs and PNG/SVG QR exports.",
    );
  } finally {
    /* Stop the child before deleting its private store, including failed starts. */
    if (server && server.exitCode === null && server.pid) {
      const stopped = new Promise((resolve) => server.once("exit", resolve));
      server.kill();
      await stopped;
    }
    await rm(dir, { recursive: true, force: true });
  }
}

check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

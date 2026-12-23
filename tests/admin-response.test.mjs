import test from "node:test";
import assert from "node:assert/strict";
import {readAdminResponse} from "../src/admin/admin-response.ts";

for (const [status, hint] of [[200,/backend/],[413,/smaller/],[502,/unavailable/],[403,/permissions/]]) {
  test(`HTML response ${status} gives actionable feedback`, async () => {
    await assert.rejects(readAdminResponse(new Response("<html>private</html>", {status})),
      e => e.message.includes(String(status)) && hint.test(e.message) && !e.message.includes("private"));
  });
}
test("preserves upload URLs and API validation errors", async () => {
  for (const [status, body] of [[201,{url:"/uploads/test.pdf"}],[400,{error:"Invalid PDF"}]]) {
    assert.deepEqual(await readAdminResponse(Response.json(body,{status})),body);
  }
});

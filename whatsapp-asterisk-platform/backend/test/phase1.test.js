// Phase 1 tests: company settings validation and the health check.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCompanies } from "../src/config.js";
import { createServer } from "../src/server.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const schemaPath = path.join(root, "schemas/company.schema.json");

const validYaml = `
company_id: acme
display_name: "Acme"
default_language: en
timezone: Asia/Kathmandu
whatsapp:
  business_phone_number: "+9779800000000"
  phone_number_id_env: ACME_WA_PHONE_ID
  access_token_env: ACME_WA_TOKEN
  verify_token_env: ACME_WA_VERIFY
asterisk:
  ari_url: http://asterisk:8088/ari
  ari_user_env: ACME_ARI_USER
  ari_password_env: ACME_ARI_PASS
business_hours:
  mon: { open: "10:00", close: "17:00" }
holidays:
  - "2026-12-25"
`;

function tempDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "phase1-"));
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

test("a correct company file is accepted", () => {
  const dir = tempDir({ "acme.yaml": validYaml });
  const { companies, errors } = loadCompanies(dir, schemaPath);
  assert.equal(errors.length, 0);
  assert.equal(companies[0].company_id, "acme");
});

test("the example file is ignored by the loader", () => {
  const dir = tempDir({ "example.yaml": validYaml.replace("acme", "example") });
  const { companies, errors } = loadCompanies(dir, schemaPath);
  assert.equal(companies.length, 0);
  assert.equal(errors.length, 0);
});

test("a raw password written in the file is rejected", () => {
  const bad = validYaml.replace("ACME_ARI_PASS", "mySecret123");
  const dir = tempDir({ "acme.yaml": bad });
  const { companies, errors } = loadCompanies(dir, schemaPath);
  assert.equal(companies.length, 0);
  assert.ok(errors.length > 0);
});

test("an unknown field is rejected", () => {
  const bad = validYaml + "\nsecret_note: hello\n";
  const dir = tempDir({ "acme.yaml": bad });
  const { errors } = loadCompanies(dir, schemaPath);
  assert.ok(errors.some((e) => /additional/i.test(e.message)));
});

test("a bad time format is rejected", () => {
  const bad = validYaml.replace('open: "10:00"', 'open: "10am"');
  const dir = tempDir({ "acme.yaml": bad });
  const { errors } = loadCompanies(dir, schemaPath);
  assert.ok(errors.length > 0);
});

test("file name must match company_id", () => {
  const dir = tempDir({ "wrong.yaml": validYaml });
  const { errors } = loadCompanies(dir, schemaPath);
  assert.ok(errors.some((e) => /must be acme\.yaml/.test(e.message)));
});

test("/health returns 200 and lists companies when settings are valid", async () => {
  const dir = tempDir({ "acme.yaml": validYaml });
  const server = createServer({ companiesDir: dir, schemaPath });
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.deepEqual(body.companies, ["acme"]);
  } finally {
    server.close();
  }
});

test("/health returns 503 when settings are broken", async () => {
  const dir = tempDir({ "acme.yaml": "company_id: acme\n" });
  const server = createServer({ companiesDir: dir, schemaPath });
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(res.status, 503);
  } finally {
    server.close();
  }
});

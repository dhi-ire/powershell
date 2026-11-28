// Loads every companies/*.yaml file and checks it against the JSON Schema.
// If any file is wrong, the list of problems is returned, so the platform will not start with bad settings.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const here = path.dirname(new URL(import.meta.url).pathname);

export function loadSchema(schemaPath) {
  return JSON.parse(fs.readFileSync(schemaPath, "utf8"));
}

export function buildValidator(schema) {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  return ajv.compile(schema);
}

// Returns { companies: [...], errors: [...] }. Does not throw, so tests can check the errors.
export function loadCompanies(companiesDir, schemaPath) {
  const validate = buildValidator(loadSchema(schemaPath));
  const companies = [];
  const errors = [];

  const files = fs
    .readdirSync(companiesDir)
    .filter((f) => f.endsWith(".yaml") && f !== "example.yaml");

  for (const file of files) {
    const fullPath = path.join(companiesDir, file);
    let data;
    try {
      data = YAML.parse(fs.readFileSync(fullPath, "utf8"));
    } catch (err) {
      errors.push({ file, message: `Cannot read YAML: ${err.message}` });
      continue;
    }
    if (!validate(data)) {
      for (const e of validate.errors) {
        errors.push({ file, message: `${e.instancePath || "(top level)"} ${e.message}` });
      }
      continue;
    }
    if (file !== `${data.company_id}.yaml`) {
      errors.push({ file, message: `File name must be ${data.company_id}.yaml` });
      continue;
    }
    companies.push(data);
  }

  const ids = companies.map((c) => c.company_id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  for (const d of new Set(dupes)) errors.push({ file: d, message: "Two files use the same company_id" });

  return { companies, errors };
}

export const defaultPaths = {
  companiesDir: process.env.COMPANIES_DIR || path.resolve(here, "../../companies"),
  schemaPath: process.env.COMPANY_SCHEMA || path.resolve(here, "../../schemas/company.schema.json"),
};

// Checks all company files and prints a plain list of problems. Exit code 1 if anything is wrong.
import { loadCompanies, defaultPaths } from "../src/config.js";

const { companies, errors } = loadCompanies(defaultPaths.companiesDir, defaultPaths.schemaPath);
for (const c of companies) console.log(`OK     ${c.company_id}.yaml`);
for (const e of errors) console.log(`ERROR  ${e.file}: ${e.message}`);
if (errors.length === 0) {
  console.log(companies.length === 0 ? "No company files found (only example.yaml)." : "All company files are valid.");
} else {
  process.exitCode = 1;
}

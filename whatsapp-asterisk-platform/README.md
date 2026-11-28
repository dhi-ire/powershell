# WhatsApp + Asterisk Platform

## Phase 1: foundation

What this phase gives you:
- Database (PostgreSQL) and Redis, started with Docker.
- A backend with a health check at `/health`.
- Company settings files in `companies/`, checked against a rule file (`schemas/company.schema.json`).
- Tests for all of the above.

### Steps (plain words)

1. Copy the password file: `cp .env.example .env`
2. Open `.env` and replace `CHANGE_ME_TO_A_LONG_RANDOM_PASSWORD` with your own password.
3. For each company, copy `companies/example.yaml` to `companies/<company_id>.yaml` and fill it in.
4. Check the company files: `cd backend && npm install && npm run validate-companies`
5. Run the tests: `npm test`
6. Start everything: `docker compose up -d`
7. Check it works: open `http://127.0.0.1:3000/health` in a browser. You should see `"status":"ok"`.

### Rules

- Secrets (passwords, WhatsApp tokens) never go in the company files. Only the name of the environment variable goes there.
- The company file name must equal its `company_id`.

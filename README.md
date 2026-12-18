# FinTrack · Personal finance manager

FinTrack helps you answer three questions about your money. Where did it go? What changed since the previous period? How much could you save by changing a few habits?

**Next.js · TypeScript · FastAPI · SQLAlchemy · PostgreSQL / SQLite · scikit-learn**

[Run locally](#run-locally-on-windows) · [Architecture](docs/flows.md) · [Tests](#verification) · [Deployment](#deployment-plan)

![FinTrack dashboard with fictional account data](docs/dashboard.png)

## Try the demo in two minutes

1. Start the app using either setup below and open [FinTrack](http://localhost:3000). Choose **Explore fictional demo**.
2. Open **Transactions**, add a small expense to an existing account and search for its description. Return to **Overview** to see how the expense changes cash flow.
3. In **Reports**, choose **Last month**. Find the largest change in spending and move two sliders. Compare simulated and actual savings, then select **Reset scenario**.

Each demo login creates a separate user with fictional records. [View the mobile layout](docs/mobile.png) or [explore the architecture diagrams](docs/flows.md).

## What changed in my spending?

![Two spending reductions applied to a fictional report](docs/scenario.png)

The report compares the selected dates with the same number of days immediately before them. For example, 1–7 March 2024 is compared with 23–29 February. The bars share one scale. A category appears even if spending drops to zero. A missing statement can look like a drop in spending, so check coverage before interpreting the result.

The sliders simulate spending changes for the selected period. With ₹2,000 in groceries and ₹1,000 in travel, a 10% cut to groceries and a 20% cut to travel adds ₹400 to simulated savings. The simulation holds income fixed and leaves the ledger untouched.

| Design decision | How to verify it |
| --- | --- |
| FastAPI calculates both periods from the same user and account filter. Transfers stay outside expenses. | [Period boundaries and account isolation](backend/tests/test_fintrack.py) |
| Each category reduction rounds to the nearest paise before the amounts are summed. | [Simulator tests](frontend/tests/spending.test.tsx) |
| The scenario lives in React state. Changing dates or accounts resets the adjustments. | [UI implementation](frontend/components/spending-lab.tsx) and [Chrome check](frontend/scenario.mjs) |

## Run locally on Windows

Open the FinTrack folder in VS Code. Use the integrated PowerShell terminal. Start with fictional data.

### Docker Desktop with Linux containers
```powershell
Copy-Item .env.example .env
python -c "import secrets;print(secrets.token_hex(32));print(secrets.token_hex(48))"
code .env
```
Set POSTGRES_PASSWORD and JWT_SECRET to the two separate generated strings. Set DEMO=true for local exploration. Save the file and run
```powershell
docker compose up --build
```
Visit [localhost:3000](http://localhost:3000) using the exact origin in .env. Choose **Explore fictional demo** to create a new isolated demo user with 299 transaction rows covering 13 calendar months. For a reusable test login run `docker compose exec api python -m app.seed` only in development. Never put real secrets in a demo account.

### Native alternative
Install Python 3.14 and Node 24. Install Tesseract on PATH for OCR. Run `powershell -File .\scripts\start.ps1` for SQLite and demo mode. The script installs locked dependencies and starts both servers. Without a JWT_SECRET, restarts invalidate sessions. To run manually, use two terminals from the repository root.

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.lock
Set-Location backend
$env:DEMO='true'
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m uvicorn app.main:app --no-access-log
```

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

For a new account, register with an email and a password of at least ten characters. Add an account before recording transactions. Use signed opening balances for liabilities. Enter current blocked funds separately from cumulative releases and debits. A hold reduces available funds. IPO records, goal entries, purchases and sales do not post to cash automatically. Reconcile cash manually. Avoid entering the same asset as both a holding and a cash account. Never enter bank login details, full card numbers, PINs or security codes.

## Architecture and features

Next.js App Router, TypeScript, Tailwind, Radix and a local shadcn-style Button, Recharts, Lucide, Framer Motion, React Hook Form and Zod provide the web interface. Next proxies /api/v1 to FastAPI. SQLAlchemy uses PostgreSQL via psycopg or SQLite locally. Alembic initializes the schema. Redis shares rate counters with a process-local fallback. [Seven workflow diagrams](docs/flows.md) describe the system.

- Accounts, expenses, income, transfers, categories, budgets, goal history, portfolio lots, historical quotes, sales, IPOs and recurring payments. The scheduler polls every 15 minutes. Due bills require manual confirmation.
- Monthly and annual ranges, account filters, chart selector and printable reports. Select Print / PDF and Save as PDF. CSV and Excel exports cover the selected ledger period and account. Additional search filters affect the screen only.
- Receipt images are stored for review before an expense is posted. Statement preview accepts UTF-8 CSV or XLSX with a header row, or text PDFs containing only Date Description Amount CR/DR lines. Map debit and credit or amount plus kind. Dates are ISO or day first. Review duplicates and categories before confirmation.
- Pandas, NumPy and scikit-learn aggregate completed months, evaluate regression against historical averages and flag unusual expenses. Cached coefficients and outputs are per user. Forecasts are estimates for the next calendar month. Treat missing months and short histories with caution.
- The assistant uses local totals by default. An optional OpenAI-compatible chat completions endpoint receives only a consented question and selected aggregates. Specialized queries stay local. No trade execution, bank login or live market feed.

## API and configuration

See [Swagger UI](http://localhost:8000/docs) and [OpenAPI](http://localhost:8000/openapi.json). Use X-FinTrack set to 1 for mutations, send cookies and use the configured origin. Access tokens last 15 minutes, refresh tokens seven days. Refresh rotates on POST /api/v1/auth/refresh. GET collections accept offset, limit up to 500, sort and desc. PUT replaces a record. Resource IDs are owner scoped.

Compose loads .env. Native processes read environment variables directly. Set DATABASE_URL to a SQLAlchemy postgresql+psycopg URL before migration for PostgreSQL. REDIS_URL is optional. Set ORIGIN to the exact frontend origin, API_URL in the frontend build environment to the backend origin, and SECURE_COOKIE=true behind HTTPS. Supply a long random JWT_SECRET. SMTP_HOST, SMTP_USER and SMTP_PASSWORD enable SSL mail on port 465. GOOGLE_CLIENT_ID enables Google Identity Services for eligible verified accounts. Register the frontend origin. LLM_URL, LLM_MODEL and LLM_KEY enable optional commentary. External services may charge for use.

## Verification
```powershell
Set-Location backend
..\.venv\Scripts\python -m pytest -q
Set-Location ../frontend
npm.cmd run lint
npm.cmd test
npm.cmd run build
```
With Chrome installed and both servers running in demo mode, run these checks from `frontend`. Each creates a fictional account in the configured development database.

| Command | Coverage |
| --- | --- |
| `node browser.mjs` | Create and find a transaction, check mobile navigation and refresh dashboard screenshots |
| `node routes.mjs` | Load 14 authenticated pages, use the calculator and ask the local assistant a question |
| `node scenario.mjs` | Check keyboard controls, mobile layout, reset and absence of API writes. Add `--capture` to refresh the report screenshot |

Pytest uses temporary SQLite files. The [GitHub Actions workflow](.github/workflows/check.yml) also provisions PostgreSQL for migrations, the API smoke test and the browser scenario.

## Share the source

Run `python scripts/package_source.py` from the project root to rebuild `FinTrack-source.zip`. The script checks local README links and archive integrity. Review screenshots and source files before publishing. Only use fictional records for screenshots.

## Deployment plan

For a private staging deployment, provision managed PostgreSQL and require TLS. Use render.yaml with the backend Dockerfile. Set DATABASE_URL with the psycopg dialect, JWT_SECRET, ORIGIN and SECURE_COOKIE. Use one always-on worker for reminders. In Vercel choose frontend as the project root and configure API_URL before building. Disable DEMO. Verify proxy cookies, migration, backups, SMTP, limits, logging and cross-user tests before any production use. No hosted environment is provisioned by these files.

## Roadmap and license

See [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) for scope, outstanding engineering work and verification limits. MIT license.

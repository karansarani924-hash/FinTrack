# FinTrack implementation record

## Milestones
1. Created the standalone Downloads/FinTrack project and installed npm and Python dependencies. No Git executable on this host.
2. SQLAlchemy models, initial Alembic revision, JWT sessions and account management. SQLite tested.
3. Ledger, transfers and database-derived dashboard implemented.
4. Monthly category limits, goal allocations, withdrawals and combined projections implemented.
5. Holdings, dated quotes, sales, IPOs and confirmation-only recurring bills implemented.
6. Local assistant, optional consented API, image OCR, statement preview and statistical forecast implemented.
7. Alerts, preferences, CSV/XLSX exports and browser print reports implemented.
8. Responsive App Router interface with light and dark themes implemented.
9. Local automated checks below.
10. Docker Compose, GitHub Actions, Render and Vercel configuration, README and seven Mermaid diagrams supplied. No deployment.

## Checks on Windows
- SQLite migration passed. FastAPI demo, dashboard, configuration, notifications and forecast smoke requests returned 200.
- Pytest passed four integration groups with a Starlette test-client deprecation warning. Vitest passed three cases. ESLint reported zero errors and four navigation warnings. Next production build passed after fixing TypeScript configuration.
- Browser testing initially caught a reference before initialization in the route effect. Fixed by checking the page prop directly. Chrome then passed the demo login, transaction creation, 390px layout check, mobile navigation and transaction search. Screenshots captured at 1440px and 390px.

- Forecast revised to skip the partial month and target the next calendar month. Date regression assertion added. All four backend groups passed again. After the API restart, frontend/routes.mjs passed 14 authenticated route checks plus a calculator submission and a local assistant question. These are page loading checks, not exhaustive validation of every control.

## Open work before production
- Verify PostgreSQL and Redis under concurrent writers, Docker images, CI, SMTP, OAuth, external LLM, Tesseract and managed hosting. No paid services used.
- Validate authorization, uploads, retention, backups, rate limiting behind proxies, refresh handling across tabs, CSRF and accessibility independently. Use a separate worker and durable queue for multi-replica reminders. Local demo records persist until deleted.
- Expand normalization. Some categories, preferences, tags and conversations share columns with parent records. Initial migration uses live metadata. Freeze it before subsequent schema changes. Files are stored as database blobs and unlinked receipt cleanup is pending.
- Improve cash reconciliation, archived-account handling, partial IPO allocations, backdated opening balances and historical valuations. Prior periods may use current goal states, current reservations and purchase cost. Avoid recording holdings twice. Budget alerts reflect current usage and may skip intermediate crossings.
- Extend OCR to PDF receipts and broaden statement formats. Improve duplicate protection between preview and confirmation. Add richer report-specific file exports, dedicated annual summaries and exports of arbitrary filters. PDF currently uses browser print.
- Add assistant streaming and multi-turn reasoning, more forecast backtesting, monitoring, optional quotes, granular alert preferences and broader UI coverage. The UI uses a local Radix button following shadcn conventions. Most financial forms use native validation and server-side Pydantic.

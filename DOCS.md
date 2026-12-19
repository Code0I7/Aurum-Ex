# Aurum-Ex API Documentation

Aurum-Ex exposes the same REST API its own frontend uses. Every action available in the UI — adding a
transaction with its receipt lines, creating an account, settling a debt with a person, importing a
spreadsheet, tracking an asset's price over years, setting a budget — can be done directly over HTTP.
This makes it possible to script Aurum-Ex, feed it from another program (a bank-sync job, a bot, a
shortcut on your phone), or pull your data into your own tools.

There is no SDK — it's a plain JSON REST API, callable with `curl`, any HTTP client library, or tools
like Postman/Insomnia.

> Interactive, always-up-to-date docs are also built into the backend itself: once your instance is
> running, open `http://<host>:<port>/api/docs` (Swagger UI) or `http://<host>:<port>/api/redoc`
> (ReDoc) for a live, "try it out" version of everything below. That spec is generated from the code,
> so where this file and `/api/docs` ever disagree, `/api/docs` is right.

## Table of Contents

- [Base URL & Authentication](docs/development/api/overview.md#base-url--authentication)
- [Conventions](docs/development/api/overview.md#conventions)
- [Errors](docs/development/api/overview.md#errors)
- [Health Check](docs/development/api/overview.md#health-check)
- [Accounts & Banks](docs/development/api/directories.md#accounts--banks)
- [Credit Terms](docs/development/api/directories.md#credit-terms)
- [Currencies & Exchange Rates](docs/development/api/directories.md#currencies--exchange-rates)
- [Categories](docs/development/api/directories.md#categories)
- [Tags](docs/development/api/directories.md#tags)
- [Participants, Stores, Counterparties, Units](docs/development/api/directories.md#participants-stores-counterparties-units)
- [Products & Receipt Lines](docs/development/api/directories.md#products--receipt-lines)
- [Transactions](docs/development/api/transactions.md#transactions)
- [Settlements with People](docs/development/api/transactions.md#settlements-with-people)
- [Transfer Matching](docs/development/api/transactions.md#transfer-matching)
- [Recurring Transactions](docs/development/api/transactions.md#recurring-transactions)
- [Budgets](docs/development/api/planning.md#budgets)
- [Plans & Work Periods](docs/development/api/planning.md#plans--work-periods)
- [Goals](docs/development/api/planning.md#goals)
- [Assets & Net Worth](docs/development/api/capital.md#assets--net-worth)
- [Investments](docs/development/api/capital.md#investments)
- [Crypto](docs/development/api/capital.md#crypto)
- [Dashboard, Cash Flow & Reports](docs/development/api/reports.md#dashboard-cash-flow--reports)
- [Insights & Advice](docs/development/api/reports.md#insights--advice)
- [Settings](docs/development/api/administration.md#settings)
- [Spreadsheet Import](docs/development/api/administration.md#spreadsheet-import)
- [Backup & Restore](docs/development/api/administration.md#backup--restore)
- [Recipes](docs/development/api/recipes.md#recipes)

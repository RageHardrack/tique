# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- **toolchain**: Bun 1.5.0 in the CI and release workflows and in the Docker builder stage (`oven/bun:1.5-alpine`). Formatting now runs through `bun fmt` over the same `src/` scope, reading the existing `.prettierrc` (import-order plugin included); `prettier` and `@trivago/prettier-plugin-sort-imports` stay installed for the editor extension. New `bun run format:check` script, gated in CI by a "Format check" step.

## [0.15.0] - 2026-12-29

### Added

- **Shared expenses ("Gastos compartidos")**: a new `/compartidos` surface (route `shared-expenses`, sidebar and mobile "Más" entries) with tabs `Resumen`, `Gastos`, `Plantillas` and `Invitaciones`: households with email invitations (identical `Invitación enviada` for any valid address), a household selector when the user belongs to more than one, split templates and bills over `EQUAL`/`PERCENT`/`FIXED`/`SHARES` with a preview `SplitCalculator` pinned by parity fixtures, the split editor, bill status badges (`Abierto`/`Parcial`/`Liquidado`/`Anulado`), confirm-period with the real amount, debtor/creditor settlement actions with an optional `Registrar en mis cuentas` ledger section scoped to the actor's own accounts and category, per-person balances (`SharedBalanceService`, `{Nombre} te debe {monto}`), client-side recurrence projection with `RecurrenceExpander` (`SharedExpenseProjectionService`, `Estimado` vs `Real`) and in-app reminders (`SharedReminderService`: `Tienes invitaciones pendientes`, `Tienes gastos compartidos por pagar`, `Pagos por confirmar`). New pure services `SharedExpenseService`, `SharedExpenseProjectionService`, `SharedBalanceService`, `SharedReminderService` and `SplitCalculator`, new entities in `core/entities/SharedExpense.ts`, and the `shared-expenses` Pinia store. Depends on Guilliman's households endpoints: deploy Tique after Guilliman.

### Changed

- **Reimbursements (never income)**: the new `TransactionType.REIMBURSEMENT` ledger entry nets the creditor's category spending and never counts as income. Tique nets it in `MonthlySpendingService`, `BudgetAlertService`, `AnalyticsService`, `MonthlyPlanService`, 50/30/20 and the transactions store, excludes it from quick-add suggestions and SUNAT income handling, and renders it as `Reembolso` (never `Ingreso`) in transaction rows and CSV/Markdown/PDF exports; the create/edit picker keeps `REIMBURSEMENT` out of user writes. `Transaction` gains nullable `settlementId`.
- **Monthly Plan (D13)**: shared template shares join the per-category commitment as `planned = max(budget, subscriptions, shared share)`, so shared expenses are never double-counted against budgets or subscriptions; a confirmed bill replaces the planned share for the period, category actual is `Σ EXPENSE − Σ REIMBURSEMENT`, and the new `SHARED_SHARES_EXCEED_BUDGET` warning reuses the existing rendering. The Guilliman parity copy returns the same totals for the same fixture.

## [0.14.1] - 2026-12-28

### Fixed

- **dashboard**: the monthly income and expense cards, the category donut and the cash-flow card now count only movements of the current calendar month in the user's time zone (`MonthlySpendingService.filterCurrentMonth`) instead of the whole history; transfers remain excluded, and net worth and recent transactions stay unchanged.

## [0.14.0] - 2026-12-28

### Added

- **Account order**: the Cuentas view gains a "Reordenar" mode, available only in the "Todas" tab; the other tabs hide the button, and switching to another tab while the mode is active discards the unsaved draft. In the mode, cards can be dragged with native HTML5 drag and drop or moved with accessible ↑/↓ buttons (`aria-label` `Subir <cuenta>` / `Bajar <cuenta>`; the first card cannot move up and the last cannot move down), card actions (edit, delete, reconcile) are hidden and "Nueva Cuenta" is disabled, and "Guardar" persists the order while "Cancelar" returns to the previous order without an API call; a failed save restores the previous order and shows the error. The order is stored in Guilliman (`Account.sortOrder`) and applies to every account list, including the "Cuenta" selector of the Registro Rápido, `CreateTransactionModal`, filters, the filtered tabs, the dashboard and the other selectors; no component reorders accounts on its own, and new accounts are appended at the end of the list. The move logic lives in the pure `AccountOrderService` (`src/core/services/AccountOrderService.ts`) with tests, the account store exposes `reorderAccounts(accountIds)` with an optimistic update and rollback on error, and the view only renders and emits events. Depends on Guilliman's `Account.sortOrder`, `GET /accounts` ordering (`sortOrder` asc, then `createdAt` desc) and `PUT /accounts/order`.

## [0.13.1] - 2026-12-24

### Fixed

- **Icon bundling**: every `UIcon` icon was invisible in production because, with no
  `@iconify-json` collection installed, each `i-heroicons-*` icon was fetched at runtime from
  `api.iconify.design`, a request the v0.13.0 CSP (`connect-src 'self'
  https://api.dragon-azul.dev`) now blocks outright. The Heroicons and Lucide collections (the
  latter also covering Nuxt UI's internal default icons, which are silently dropped when the
  collection is missing) are now bundled at build time through the `@nuxt/ui` Vite plugin's
  `icon.clientBundle` scan, which also reads `.ts` files (the default scanner glob skips them),
  and a new regression spec pins that every icon referenced in the shipped source exists in the
  built bundle. Icons now render with no network dependency.

## [0.13.0] - 2026-12-23

### Security

- **HTTP security headers and CSP (AUTH-10)**: `nginx.conf` now adds
  `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (with `frame-ancestors 'none'`) and a
  minimal `Permissions-Policy` on every response using `add_header ... always`, with a comment and
  test enforcing that any location declaring `add_header` repeats the block. The CSP allows only
  same-origin scripts/styles/images/manifest/service worker (no `'unsafe-eval'`, no inline scripts)
  and the Guilliman API origin `https://api.dragon-azul.dev` in `connect-src`; HSTS remains owned
  by nginx-proxy. The new nginx header spec parses the config and covers server and nested-location
  inheritance.
- **Session logout calls Guilliman (T6)**: signing out now calls `POST /api/v1/auth/logout` with the
  current Bearer token through `ApiClient` before clearing local state, and still clears local state
  and returns to login when the call fails (network error or 401). The 401 handler clears the local
  session through `expireSession` without calling the logout endpoint again, preventing a loop, and
  `ApiClient` now accepts `204 No Content` as an empty success response.

### Changed

- **Dependency audit (DEP-2)**: `bun audit` still reports four moderate advisories in `glob` and
  `minimatch` reached only through build and test tooling (`vite-plugin-pwa`/`workbox-build`,
  `@vue/test-utils`/`js-beautify`, `@trivago/prettier-plugin-sort-imports`). `bun audit fix` fixed
  none within ranges because the patched versions are outside the dependents' pinned majors; they
  remain below the CI critical gate with no runtime impact.
- **Dependabot noise**: `.github/dependabot.yml` now runs monthly for both ecosystems (`bun` and
  `github-actions`), ignores `version-update:semver-major` so majors are upgraded deliberately by
  hand, groups the `github-actions` bumps together with the `bun` minor and patch bumps in one PR
  each, and caps `open-pull-requests-limit` at 3. `target-branch: dev` is unchanged.
- **Exchange-rate sync restricted to administrators (AUTH-13)**: Guilliman now requires the ADMIN
  role for `POST /api/v1/exchange-rates/sync`, since the server already syncs the official rates
  daily by cron. The exchange-rates modal shows the "Sincronizar ahora" button only when
  `authStore.isAdmin` is true (the same source the router's `requiresAdmin` guard uses); a USER
  keeps reading the official rates and editing them manually. If a sync still answers 403 (for
  example a stale role in the session), the modal shows the short Spanish message "Solo un
  administrador puede sincronizar las tasas." instead of a generic error, without crashing and
  with no automatic retry.

## [0.12.1] - 2026-12-23

### Security

- **CI/CD supply chain**: every third-party action in `ci.yml`, `release.yml` and
  `release-check.yml` is pinned to a full commit SHA with its release as a trailing comment, and
  every workflow declares `permissions: contents: read` at the top level with the extra scopes
  raised per job. Added a gitleaks secret scan job (pinned CLI release with SHA-256 checksum), a
  `bun audit --audit-level=critical` gate, weekly Dependabot updates targeting `dev` for the `bun`
  lockfile and `github-actions`, `provenance: mode=max` plus `sbom: true` on the image build, and a
  keyless `actions/attest-build-provenance` attestation bound to the pushed image digest.
  `.gitguardian.yaml` and `.github/gitleaks.toml` exclude the test fixtures.
- **container**: Tique is now served by `nginxinc/nginx-unprivileged` (`1.30-alpine`, digest-pinned) running as uid/gid `101:101`, the image's own non-root user, instead of root: it listens on port `8080` (`listen 8080`, `EXPOSE 8080`), sets `server_tokens off` so the response headers no longer reveal the nginx version, and is documented in `docs/container.md` (INFRA-5, S14). `.dockerignore` now excludes `.env`, `.env.*` (keeping `!.env.example`), `*.pem` and `*.key` so no local credential or key enters the build context (INFRA-4, S18). The Lascar Compose must route to the new port with `VIRTUAL_PORT=8080` and `expose: ['8080']` on the `financiapp` service; a mapping or `expose` on port `80` no longer reaches nginx.

## [0.12.0] - 2026-12-22

### Added

- **SUNAT regime on recurring income**: each recurring income now stores its SUNAT regime
  (`Sin régimen`, `4ta categoría`, `5ta categoría`), inherited from the chosen category and
  editable in the form. `Registrar cobro` suggests the 8% withholding (editable, evaluated on the
  PEN-equivalent of the received amount with a strict S/ 1,500 threshold) and an optional RHE
  number for 4th-category income, while 5th-category and `Sin régimen` receipts send neither
  field. Edit mode adds `Aplicar a cobros de este año`, which asks for confirmation with the
  number of current-year linked receipts and updates them through the new apply endpoint.
- **SUNAT payment history in `/impuestos`**: the tax profile links a `Categoría de pagos a SUNAT`
  whose whole subtree feeds the new `Historial SUNAT` monthly table (4th-category income, issued
  RHE, withholdings, obligation status, due date and payments), the `Regularización anual y otros
  pagos` section and `Próximos vencimientos`. The view also renders the `Estimación al cierre del
  año` card when Guilliman's projection includes `yearEndForecast`. Movements in the payment
  category (or its descendants) can be classified with `Concepto de pago SUNAT` and `Período`.

### Changed

- **SUNAT-only gating**: every SUNAT addition of this release (the recurring-income regime and
  `Aplicar a cobros de este año`, the receipt withholding/RHE fields, the movement payment
  concept and period, `Historial SUNAT`, `Próximos vencimientos`, the year-end forecast, the
  payment category picker and the 8% PEN-equivalent withholding suggestion) applies only when
  the signed-in user has `taxProfileEnabled === true` and `taxCountry === 'PE'`. Any other user
  keeps the previous modals and request payloads, and no `/tax/history` request is made.
- **SUNAT withholding suggestion**: the 8% suggestion for non-PEN accounts now converts the
  receipt amount to its PEN-equivalent before applying the S/ 1,500 threshold, instead of
  comparing the raw account-currency amount. PEN behavior is unchanged.

### Fixed

- **navigation**: fix the missing Integraciones navigation icon (replaced the non-existent `i-heroicons-plug` with `i-heroicons-puzzle-piece` on desktop and mobile navigation).

## [0.11.0] - 2026-12-21

### Added

- **PWA install**: Tique is now installable as a standalone app from the browser and opens in its
  own window without browser UI. The manifest declares `display: standalone` with portrait
  orientation; Android gets maskable icons (192/512) whose content sits inside the circular-crop
  safe zone; iOS gets an opaque 180x180 `apple-touch-icon` and the home-screen title "Tique"; and
  the service worker now serves `index.html` as the navigation fallback so the SPA route works
  offline after the first load. Installation requires the HTTPS production deployment (the prompt
  does not appear on plain-HTTP local dev).

### Changed

- **dependencies**: bumped pinia to v4, @vueuse/core to v15, and the dev toolchain to their latest
  majors (vitest 5, @trivago/prettier-plugin-sort-imports 7, portless 0.19, @types/node 26,
  vite-plugin-pwa 2) plus in-range dependency updates, and aligned sources and test fixtures with
  the stricter vue-tsc type checks those bumps enable.

## [0.10.1] - 2026-12-16

### Fixed

- **monthly plan rates**: the `Plan` tab, the category spending behind `Límites por Categoría` and
  the `Regla 50/30/20` tab now convert actual movements with the live exchange-rate table from
  the `exchange-rates` store (fed by Guilliman `GET /api/v1/exchange-rates`) instead of the
  hardcoded `3.75` PEN and `39.5` VES defaults, so a stored-rate row and a rate-less row in the
  same month convert with the same table the rest of the app uses.
- **budget alerts**: the overspending warning shown while creating or editing a movement now
  converts the month's stored-rate rows with the live exchange-rate table from the
  `exchange-rates` store instead of the hardcoded `3.75` PEN and `39.5` VES defaults, so the
  alert threshold matches the rest of the app.

## [0.10.0] - 2026-12-15

### Added

- **monthly plan**: new first tab `Plan` in `/presupuestos` (next to `Límites por Categoría` and
  `Regla 50/30/20`, and the default view) that compares a month's expected income, fixed expenses
  and budgets, loan installments and planned savings against what actually happened. The month
  selector opens on the current month and only moves forward (`Mes anterior` is disabled there,
  with a `Mes actual` shortcut), every figure is expressed in your base currency, a category's
  planned amount is the larger of its budget and the subscriptions due that month (with a warning
  when the subscriptions exceed the budget), planned savings shows `Real: —` until a goal has a
  dated actual, and `Pagos de tarjetas` is an informational reminder labelled `Ya contado en tus
  categorías`: card purchases count once in their category and the card bill is never subtracted
  from `Libre para imprevistos` — the free amount for the unforeseen, shown as `Déficit del mes`
  when negative. The view also lists the next receipts of your recurring incomes and links each
  one to the income transactions it created.
- **recurring income**: new `/ingresos-recurrentes` view (desktop sidebar and mobile "Más"
  sheet, next to Suscripciones) that lists, creates, edits and deletes recurring incomes from the
  new Guilliman `/recurring-incomes` endpoints. Each row carries its account, an optional
  category limited to `Category.type = 'INCOME'` categories, a fixed or estimated amount
  (`Fijo` / `Estimado`), a currency, a recurrence and its next receipt date. "Registrar cobro"
  confirms the receipt, creates the linked INCOME transaction through
  `POST /recurring-incomes/:id/receive` with the amount and date you confirm, advances the next
  date and refreshes accounts and transactions. This depends on the coordinated Guilliman release
  that ships the `recurring_incomes` endpoints.
- **credit card due day**: `CreateAccountModal` and the accounts store now send and read
  `paymentDueDay` (1–31 or `null`), so the stored day survives a reload and Guilliman persists
  it; a card with no due day shows "Día de pago no configurado" instead of a guessed day 5.

### Changed

- **50/30/20 rule**: the `Regla 50/30/20` tab now converts budgets and movements to your base
  currency before computing the targets, percentages and statuses, and shows the basis it used
  (`Base: ingreso real` when the month has actual income, `Base: ingreso esperado` for future
  months or a month without income yet, using the plan's expected income). **This changes the
  50/30/20 numbers for multicurrency users on purpose:** before, budgets and transactions were
  summed in their raw currencies. Single-currency users see the same figures as before.

### Fixed

- **recurring-income receipts across currencies**: "Registrar cobro" now labels the received
  amount in the receiving account's currency, prefills it with the income amount converted through
  the exchange-rate store (rounded to 2 decimals and editable) and always sends `receivedAmount`,
  which Guilliman now requires whenever the income's currency differs from the account's
  (otherwise `400` `receivedAmount is required when the account currency differs from the income
  currency`). An empty or non-positive amount is blocked with "Ingresa el monto recibido en
  <moneda de la cuenta>", a rejected receipt keeps the modal open showing the API's message, and a
  same-currency receipt behaves as before. This ends the old rule where a USD income received into
  a PEN account was stored with a rate Tique mis-read as VES-per-USD.

## [0.9.0] - 2026-12-05

### Added

- **profile**: new `/perfil` view, reachable from the desktop sidebar and the mobile "Más" sheet,
  that shows your name and email read-only and lets you pick your IANA time zone from the full
  `Intl` list (search box included, the current value preselected) with a "usar la zona de este
  dispositivo" shortcut. Saving goes through `PATCH /users/me` and shows the API's Spanish message
  when a zone is refused. The screen also states that the zone decides in which day and month each
  movement counts in reports, while taxes always use Lima's calendar.
- **timezone**: on login and on session restore, Tique now reads the browser's IANA zone and stores
  it once through `PATCH /users/me` when the account still has none. A zone the user already chose
  is never overwritten, a failed save never blocks the session (it is reported on the Perfil screen
  and retried on the next login), and an account without a zone keeps today's UTC behavior. This
  depends on the coordinated Guilliman release that returns `timezone` in `GET /auth/me` and
  accepts `PATCH /users/me`.

### Changed

- **session user**: `User` now carries `timezone` (`string | null`), as Guilliman returns it in
  `GET /auth/me` and in the login response.
- **month and day boundaries**: every day and month decision in the app now uses the session user's
  IANA zone with the exact rule Guilliman applies (`user.timezone ?? 'UTC'`), so the app and the MCP
  never see a movement in different months: the current month and its rollover (now at the user's
  local midnight instead of UTC midnight), the monthly budget spending, the 50/30/20 report, the
  real-time budget alert, the report ranges, their day filter and their monthly trend, the
  movement list date filters (`Este mes`, `Mes pasado`, last 30 days and the custom range), and
  subscription reminders ("Vence hoy" and days remaining). An account without a stored zone keeps
  the previous UTC behavior, a movement stored at `12:00Z` keeps its calendar day from UTC-11 to
  UTC+11, and a payment reminder keeps its stored day. Movements the loan and statement paths store
  at `00:00Z` now read as the previous day for users west of UTC, the same known edge Guilliman
  reports; no stored data is changed, only how it is grouped.
- **financial calendar and fiscal year**: the calendar's "today" highlight, its pending/overdue
  statuses and the month it opens on follow the user's zone too, and the tax screens start on the
  current Lima fiscal year instead of the browser's year (SUNAT deadlines are Peruvian dates).

## [0.8.1] - 2026-12-04

### Added

- **e2e**: new Playwright spec for `/integraciones` (token list without secrets, creation with
  the Hermes `config.yaml` and `.env` blocks, panel closing removes the plaintext from the DOM and
  it never reaches `localStorage`/`sessionStorage`, a failed revoke keeps the list unchanged, and
  non-ADMIN users are redirected and see no entry). It stubs the Guilliman API through route
  interception, so it runs without a backend.

### Fixed

- **navigation**: the mobile "Más" sheet now lists "Usuarios & Accesos" and "Integraciones" only
  for ADMIN users, with the same labels and icons as the desktop sidebar. Before, admin sections
  were unreachable from phones.
- **currency**: a USD income no longer renders in VES at a quarter of its value. Guilliman 0.8.0
  stores SUNAT's buy rate (PEN per USD, e.g. `3.398`) in `Transaction.exchangeRate` for USD income,
  and the converter read every stored rate as VES per USD, so USD 600 displayed as 2,038.80 VES
  instead of 23,700. Only a USD `INCOME` now falls back to the static rate table; transfers,
  expenses and VES rows keep their stored rate exactly as before, and the row type is matched
  case-insensitively.

## [0.8.0] - 2026-11-20

### Added

- **integrations**: new `/integraciones` view, visible only to ADMIN, to manage the MCP access
  tokens that let external agents (like Hermes) read your own finances through Guilliman. You
  create a token by name, its value is shown once with a copy button and the ready-to-paste Hermes
  blocks (the `mcp_servers.guilliman` entry of `config.yaml` and the `GUILLIMAN_MCP_TOKEN` line for
  `~/.hermes/.env`), and the value disappears from the app when you close that panel. The list
  shows name, creation date, last use (`Nunca` when it has never been used) and status, and
  revoking asks for confirmation first. Route, sidebar entry and API layer follow the same ADMIN
  protection as `/admin/users`.

## [0.7.2] - 2026-11-20

### Fixed

- **reports**: the monthly trend no longer mislabels or repeats months (for example Aug, Oct, Nov, Nov instead of Aug, Sep, Oct, Nov), and movements dated on the 1st of a month now count in that month instead of the previous one.
- **reports**: date ranges compare movements by calendar day, so a movement dated on the 1st or the last day of a month no longer slips out of, or into, the wrong range.

## [0.7.1] - 2026-11-06

### Changed

- **docs**: README and CHANGELOG are now in English, and the CHANGELOG history matches the published releases.
- **ci**: releases are published from the CHANGELOG when a release PR from `dev` merges into `main`; CI runs on `dev` and on pull requests.

## [0.7.0] - 2026-11-06

### Changed

- **api**: every request now carries the session token, so the backend reads the user from the token instead of from the URL or the body.
- **auth**: an expired session signs you out and returns you to the login screen; a rejected password without a token still shows a normal error.

## [0.6.0] - 2026-11-06

### Added

- **templates**: new movement templates view (`/plantillas`) where you save your recurring expenses, income or transfers between your own accounts, with account, category and optional amount.
- **quick-add**: record transfers between your own accounts, with the destination amount editable when the currencies differ.
- **quick-add**: your templates are listed by recent use and one tap prefills type, accounts, category, note and amount, always editable; a template is only marked as used once the movement exists.

## [0.5.2] - 2026-10-26

### Fixed

- **transactions**: the VES exchange rate is prefilled with the official daily (BCV) rate again when you open a movement, and it keeps following the official value until you type a rate of your own.
- **rates**: official rates are fetched at most once a day and refreshed when a transaction form opens, so a late response no longer leaves the field stuck on a stale value.

## [0.5.1] - 2026-10-09

### Fixed

- **pwa**: the service worker updates itself instead of staying pinned to the previous precached bundle when you dismiss the update prompt.

## [0.5.0] - 2026-10-08

### Changed

- **budgets**: the current month follows the calendar rollover automatically, without needing to reload the app.

### Fixed

- **budgets**: per-category spending and overspend alerts are limited to the month of the movement instead of summing the whole history.

## [0.4.0] - 2026-09-26

### Added

- **reports**: export an AI-ready Markdown context, formatted with prompts and instructions, to analyze your finances in a chat (Gemini, Claude, ChatGPT).

## [0.3.2] - 2026-09-24

### Fixed

- **layout**: the sidebar stays sticky while scrolling again, after replacing `overflow-x-hidden` with `overflow-x-clip`.

## [0.3.1] - 2026-09-17

### Fixed

- **calendar**: multi-currency amounts are converted in the calendar totals, and subscription estimates are shown converted into the base currency.

## [0.3.0] - 2026-09-17

### Added

- **subscriptions**: a smart pay modal to charge a subscription in another currency or debited from a different account.

## [0.2.0] - 2026-09-17

### Added

- **goals**: savings capacity calculator and purchase timeline simulator.

## [0.1.1] - 2026-09-17

### Fixed

- **subscriptions**: due dates share the reminder calculation, so they no longer shift by a day across time zones.

## [0.1.0] - 2026-09-17

### Added

- **app**: first release of Tique as an installable PWA (Vue 3, Vite, Nuxt UI, Tailwind CSS) covering accounts, movements, budgets, savings goals, subscriptions, loans, categories, reports, admin user management and the SUNAT tax module.
- **accounts**: multi-currency bank accounts, wallets and cash with live conversion to the base currency (USD, PEN, VES) and reconciliation against the real balance.
- **transactions**: transaction-level exchange rates with a live USD preview for VES movements, multi-currency transfers between your own accounts, and search and filters for general or uncategorized movements.
- **finance**: installment plans, credit cards with limit and utilization tracking, and the unified financial calendar.
- **budgets**: monthly 50/30/20 budget planning with progress bars and overspend alerts.
- **goals**: priority classification, badges and sorting for savings goals.
- **analytics**: constrained category distribution layout with a responsive Top 5 + Others breakdown sheet.
- **dates**: dayjs-based date engine that preserves the selected calendar day (`YYYY-MM-DD`) across time zones.
- **navigation**: mobile-first navigation shell, optimized top header and 7-day responsive calendar.
- **preferences**: the base currency you choose is persisted and restored across sessions.
- **reports**: periodic reports with PDF and CSV export.
- **categories**: custom searchable select that no longer traps focus inside modals, plus predictive category suggestions.
- **ui**: centralized confirmation dialogs instead of native browser alerts.

### Fixed

- **build**: the production `VITE_API_BASE_URL` is injected into the Docker image build.
- **reports**: analytics, reports and exports use the exchange rate recorded on each transaction.
- **transactions**: a cleared category is sent as `null` instead of being left undefined, and tax metadata is synced and reset when the category changes.
- **transactions**: deleting a movement from the list works again.
- **api**: delete requests no longer send a `Content-Type` header the server rejected.
- **budgets**: multi-currency transactions are normalized and alert wording is cleaned up.
- **tax**: the SUNAT module is only visible to active users with a Peru tax profile.

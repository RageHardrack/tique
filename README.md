# Tique — Personal Finance & Wealth Management App

<a href="https://github.com/Gentleman-Programming/gentle-ai">
  <img width="220" src="https://raw.githubusercontent.com/Gentleman-Programming/gentle-ai/main/docs/assets/brand/built-with-gentle-ai.png" alt="Built with Gentle-AI" />
</a>

**Tique** (named after the Greek deity of fortune, prosperity and destiny) is the SPA/PWA for
wealth management, multi-currency accounts and financial tracking inside the **Lascar** ecosystem.
It talks to the **Guilliman** backend through a centralized HTTP client (`ApiClient`) and is styled
with **Nuxt UI v4** using the Lascar Blog palette (Deep Navy `#0B0F19`, Steel Blue `#4D7EA8`, Soft
Gold `#E0DDCF`, Antique Ivory `#FAF7F2`), with full light and dark mode support.

> **The product interface stays in Spanish.** This documentation is in English, but every screen
> the user sees —and every route, like `/movimientos`, `/presupuestos` or `/plantillas`— keeps its
> Spanish naming. English is for docs, PRs and this changelog.

`ApiClient` attaches the session token to every call, because Guilliman reads the user from the
token rather than from the URL or the body. If the API answers 401 to a call that carried a token
(the session expired; the JWT lasts 7 days and is not refreshed), Tique closes the local session and
sends you back to login without calling the logout endpoint again. An explicit sign-out calls
`POST /auth/logout` with the current Bearer token through `ApiClient` so Guilliman can revoke the
session, and then clears local state; a network error or 401 on that call still clears local state
and returns to login.

---

## Quick path

```bash
cd tique
bun install
cp .env.example .env   # set VITE_API_BASE_URL
bun run dev            # http://tique.localhost:1355
```

| Variable            | Description                        | Recommended local value                  |
| :------------------ | :--------------------------------- | :--------------------------------------- |
| `VITE_API_BASE_URL` | Base endpoint of the Guilliman API | `http://guilliman.localhost:1355/api/v1` |

The app needs a running Guilliman backend. From the workspace, the `lascar-local-dev` skill shortcut
`init-tique` starts both.

## Commands

```bash
bun run dev        # Dev server behind Portless (HTTP, port 1355)
bun run build      # vue-tsc typecheck + production build
bun run test       # Vitest unit suites
bun run test:e2e   # Playwright (needs a running backend and a seeded user)
bun run test:e2e:ui
bun run format       # bun fmt over src/ (reads .prettierrc)
bun run format:check # bun fmt --check over src/, the CI gate
```

`bun fmt` is the source of truth for formatting; the editor's Prettier extension may print four Vue
files slightly differently, and the unplugin-generated `*.d.ts` files are never formatted.

---

## Modules and capabilities

- **Multi-currency accounts**: bank accounts, digital wallets and cash, with real-time conversion
  into the base currency (USD, PEN, VES) and configurable rates.
- **Daily exchange rate per transaction (VES / USD)**: captures the rate of the moment on
  bolivar operations, with a live USD preview, manual override, and deterministic protection of the
  historical purchasing power inside monthly budgets against inflation. The field is prefilled with
  the official daily (BCV) rate when you open the movement and keeps following it when the daily
  sync answers later, unless you type a rate of your own.
- **Reconciliation & real balance adjustment**: direct comparison between the book balance and the
  real bank or wallet balance, with atomic adjustment movements and discrepancy calculation.
- **Visual analytics**: interactive SVG donut chart for expense distribution by category, and a Net
  Cash Flow card with the automatic monthly savings rate.
- **Daily quick add (mobile quick-add & FAB)**: ergonomic one-hand floating button, bottom sheet
  with a large numeric touch input, automatic detection of frequent expenses, and PWA Web App
  Shortcuts (`Nuevo Gasto`, `Nuevo Ingreso`). It also records transfers between your own accounts,
  with an editable destination amount when the currencies differ, and lists your templates for a
  one-tap prefill.
- **Monthly budgets**: goals and spending limits per category with dynamic progress bars
  (Green `< 75%`, Yellow `75% - 99%`, Red `>= 100%`) and remaining budget.
- **50/30/20 rule (`/presupuestos` → `Regla 50/30/20`)**: targets, percentages and statuses run
  on base-currency amounts — budgets converted with the exchange rates and movements through the
  row-aware converter — and the panel states its income base (`Base: ingreso real` when the month
  has actual income, `Base: ingreso esperado` for future months or a month without income yet,
  read from the monthly plan). For multicurrency users this intentionally changes the numbers
  compared with the previous raw-currency sums.
- **Monthly plan (`/presupuestos` → `Plan`)**: the default first tab compares a month's expected
  income (from your recurring incomes, linking each `Registrar cobro` receipt to its row), fixed
  expenses and budgets, loan installments and planned savings against the real movements, all in
  your base currency. A category's planned amount is the larger of its budget and the
  subscriptions due that month (warned when the subscriptions exceed it), uncategorized
  subscriptions keep their own line, and the free amount for the unforeseen (`Libre para
imprevistos`, or `Déficit del mes` when negative) equals expected income minus fixed and
  budgeted expenses, loan installments and planned savings. The month selector opens on the
  current month and only moves forward. `Pagos de tarjetas` is an informational reminder labelled
  `Ya contado en tus categorías`: card purchases count once in their category and the estimated
  bill is never subtracted, while planned savings stays `Real: —` until goals have dated actuals.
  The month and the current-month rollover follow the session user's time zone.
- **Savings goals (sinking funds)**: special funds and medium/long-term targets with visual
  progress, remaining amount, deadlines, and deposits/withdrawals straight against bank accounts.
- **Subscriptions & fixed payments**: recurring payments with urgency badges (`Vence hoy`,
  `Vence en X días`), alerts, and atomic charge execution with automatic due-date advance.
  Charges can be paid in another currency or debited from a different account.
- **Recurring income (`/ingresos-recurrentes`)**: the income side of the monthly plan. Each
  row declares an account, an optional category (only `Category.type = 'INCOME'` categories are
  offered), a fixed or estimated amount, a currency, a recurrence, the next receipt date and —
  only for users whose SUNAT profile is active in Peru (`taxProfileEnabled === true` and
  `taxCountry === 'PE'`) — a SUNAT regime (`Sin régimen` / `4ta categoría` / `5ta categoría`,
  prefilled from the category and editable), and is reachable from the desktop sidebar and the
  mobile "Más" sheet next to Suscripciones. "Registrar cobro" creates the linked INCOME
  transaction through `POST /recurring-incomes/:id/receive`, advances the due date and refreshes
  accounts and transactions; for 4th-category income of an active SUNAT profile it suggests the
  editable 8% withholding on the PEN-equivalent amount (strict S/ 1,500 threshold) plus an
  optional RHE number. Editing an income offers `Aplicar a cobros de este año` to update this
  year's linked receipts after confirmation. Users without an active SUNAT profile in Peru see
  none of these fields or actions and their payloads omit the SUNAT fields. The view is also the
  first client of Guilliman's `recurring_incomes` table.
- **Movement templates (`/plantillas`)**: each user saves their repeated movements —expense,
  income or a transfer between two of their own accounts— with account, category and optional
  amount. Quick add lists them by recent use; tapping one prefills type, accounts, category, note
  and amount, always editable, and the template is only marked as used once the movement is
  created. **They are not schedulable**: no frequency and no due dates, that stays with
  Subscriptions.
- **Installment debts & Cashea scheme (14 days)**: biweekly financing engine
  (`BIWEEKLY_14_DAYS`), weekly and monthly schemes, with 0% or agreed-rate amortization, a
  chronological breakdown of installments, and automatic payment deadlines.
- **Credit card intelligence**: credit limits, dynamic utilization percentage, available line,
  closing days, payment deadlines, and an estimated monthly minimum payment.
- **Real net worth dashboard & assets/liabilities breakdown**: executive view of total net worth
  after subtracting debts and consumed credit lines, with visibility into available operating
  liquidity.
- **Unified financial calendar**: interactive monthly and weekly views of payment commitments,
  grouping subscriptions, loan/Cashea installments, and card closing and payment dates with
  projected totals.
- **Predictive category suggestions & budget alerts**: smart category autocomplete while you type
  a note, based on history and semantic rules, plus proactive alerts when a category crosses 80%
  (Warning) or 100% (Exceeded) of its budget.
- **Loans & debts engine**: money you lent (_Me Deben / Asset_) and debts you owe (_Debo /
  Liability_), with partial and total amortizations atomically reconciled with the bank, progress
  bars, and outstanding balance calculations.
- **SUNAT tax module (Peru — 4th and 5th category)**: live projection engine for employment income
  (independent workers issuing receipts and employees on payroll). Automatic 20% deduction in 4th
  category, the legal 7 UIT deduction, tracking of deductible expenses up to 3 UIT (restaurants,
  hotels, rent, professional services), progressive brackets from 8% to 30%, and the 8% withholdings
  applied against the balance due or in your favor. For a profile active in Peru
  (`taxProfileEnabled === true` and `taxCountry === 'PE'`) the profile links a
  `Categoría de pagos a SUNAT` whose subtree feeds `Historial SUNAT` (monthly 4th-category income, issued RHE,
  withholdings, obligation status, due date and payments), `Regularización anual y otros pagos`,
  `Próximos vencimientos` and the `Estimación al cierre del año` forecast card; movements in that
  subtree can carry a SUNAT payment concept and period. Any other user keeps the previous tax
  module untouched and Tique neither renders these additions nor requests `/tax/history`. See
  [docs/SUNAT_TAX_ARCHITECTURE_GUIDE.md](docs/SUNAT_TAX_ARCHITECTURE_GUIDE.md).
- **Integrations & MCP tokens (`/integraciones`, ADMIN only)**: an administrator creates, lists and
  revokes the long-lived MCP access tokens that let external agents read their own finances through
  Guilliman. The token value is shown exactly once, together with the Hermes blocks ready to paste
  (the `mcp_servers.guilliman` entry of `config.yaml`, with the MCP URL derived from
  `VITE_API_BASE_URL`, and the `GUILLIMAN_MCP_TOKEN` line for `~/.hermes/.env`); closing that panel
  drops the value from the app for good. Revoking asks for confirmation and refreshes the list, and
  a failed call never leaves the list in a false state. The route and the sidebar entry use the same
  ADMIN protection as `/admin/users`.
- **Native UI confirmation dialogs**: centralized modal confirmation (`useConfirm`) with no native
  browser alerts or blocks, with contextual variants (`danger`, `warning`, `info`).
- **Perfil & personal time zone (`/perfil`)**: a new Perfil screen, reachable from the desktop
  sidebar and the mobile "Más" sheet, lists every IANA zone `Intl` knows with a search box, keeps
  the current value preselected and offers "usar la zona de este dispositivo". On login and on
  session restore Tique stores the browser's zone through `PATCH /users/me` when the account still
  has none, never overwriting a chosen zone, and a failed save never blocks the session (it is
  reported on Perfil and retried on the next login). The zone is the one rule behind every day and
  month decision of the app —the current month and its rollover, monthly spending, the 50/30/20
  report, budget alerts, report ranges and monthly trends, the movement list date filters
  (`Este mes`, `Mes pasado`, last 30 days) and subscription reminders— and it is the same rule
  Guilliman applies, so the app and the MCP never disagree about which month a movement belongs to.
  An account without a stored zone keeps the UTC behavior, while taxes always use Lima's calendar.
- **Precise dates and time zones**: the `DateFormatter` engine strictly preserves the selected
  calendar day (`YYYY-MM-DD`), immune to UTC offsets.
- **Proactive payment reminders**: prominent dashboard banner for subscriptions and services about
  to expire or already overdue, with a direct record-payment action and web notification support.
- **Mass bank statement import (CSV / Excel)**: guided step-by-step importer with automatic
  delimiter and column detection, interactive header mapping, smart duplicate detection, and
  preview with multi-select.
- **Periodic financial reports & AI export**: multi-window analysis with presets (monthly,
  bi-monthly, quarterly, semi-annual, full year, and a custom manual range), Income vs Expenses
  trend chart, official PDF export, CSV export, and a structured Markdown (.md) context download
  formatted with prompts and instructions for AI chats (Gemini, Claude, ChatGPT).
- **Search, filters and CSV export**: real-time text search, combined filters by type, account,
  category and dates, and history export in CSV (RFC 4180).

---

## Tech stack

| Layer           | Technology                                                                                                                        |
| :-------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | [Vue 3](https://vuejs.org/) (Composition API, `<script setup>`, strict TypeScript)                                                |
| UI components   | [Nuxt UI (`@nuxt/ui`)](https://ui.nuxt.com/) v4, as a Vite plugin                                                                 |
| Styles          | [Tailwind CSS v4](https://tailwindcss.com/) + `@tailwindcss/vite`                                                                 |
| Global state    | [Pinia](https://pinia.vuejs.org/) (setup stores)                                                                                  |
| Routing         | [Vue Router](https://router.vuejs.org/) (`createWebHistory`)                                                                      |
| Offline/PWA     | [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) (`autoUpdate`)                                                               |
| Build           | [Vite](https://vitejs.dev/) + `vue-tsc`                                                                                           |
| Package manager | [Bun](https://bun.sh/)                                                                                                            |
| Local ports     | [Portless](https://portless.org/) (`PORTLESS_PORT=1355 PORTLESS_HTTPS=0 portless run ...`)                                        |
| Unit tests      | [Vitest](https://vitest.dev/) + jsdom + Vue Test Utils — 65 spec files                                                            |
| E2E tests       | [Playwright](https://playwright.dev/) — 17 specs with an authentication fixture, run on Desktop Chrome and Pixel 7; not run in CI |
| Formatting      | `bun fmt` (Bun 1.5) with the workspace import order, configured in `.prettierrc` (no ESLint) |

Architecture, in short: the financial logic lives in pure TypeScript classes under `core/services`,
never inside components. Views and components render and dispatch; Pinia stores connect the UI to
`ApiClient` and the services. `ApiClient` does not import Pinia or the router — the session is
injected at bootstrap through `registerApiAuth`.

---

## Branching and releases

Tique follows GitFlow with two long-lived branches:

| Branch | Role                                                                 |
| :----- | :------------------------------------------------------------------- |
| `dev`  | Integration branch. Ordinary work lands here directly; no PR needed. |
| `main` | Production. It only moves forward through a merged release PR.       |

- `feat/*` and `fix/*` branches start from `dev`. `hotfix/*` starts from `main`, is PR'd back into
  `main`, and then merged into `dev`.
- Changes reach `main` only through a release PR from `dev`. Never push to `main` directly — not
  even on request; the rule says to remind you.
- The version and the release notes come from the `[Unreleased]` section of `CHANGELOG.md`: the
  release PR moves those entries under a new version heading (`## [X.Y.Z] - YYYY-MM-DD`) and tags
  `vX.Y.Z`.
- Merging the release PR into `main` is what publishes the image and creates the GitHub Release.
- Documentation, PRs and changelogs are written in English; the product UI stays in Spanish, and
  the Discord changelog is neutral Spanish.

---

## Deployment

The image is published to GHCR (`ghcr.io/ragehardrack/tique`) by the deploy workflow on every push
to `main`; local builds are never deployed, the VPS pulls the pre-built image.

- **Dockerfile**: build with `oven/bun:1.5-alpine` (the `VITE_API_BASE_URL` build ARG) and served by
  `nginxinc/nginx-unprivileged` (`1.30-alpine`, digest-pinned) running as uid/gid `101:101` on port
  `8080`, with the SPA fallback and security headers in `nginx.conf` (see `docs/container.md`).
- **Compose**: the service is still named `financiapp` (the container is `lascar-financiapp`), the
  historical name of this product. Run it from the workspace root:

```bash
docker compose up -d financiapp
```

It is reached through nginx-proxy via `VIRTUAL_HOST=${FINANCIAPP_DOMINIO}` and restarted by
Watchtower when a new image lands. See `docs/projects/infra.md` in the workspace for the full
topology.

- **CI** (`.github/workflows/ci.yml`): on push and PR to `main` or `dev`, installs with Bun 1.5 and
  runs the format check, the dependency audit gate, the unit suite and the build; a second job scans
  the repository history for secrets. See [CI/CD and supply chain](#cicd-and-supply-chain).

### Security headers and CSP

`nginx.conf` adds every header with nginx's `always` flag so they cover error responses too:
`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy:
strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (paired with `frame-ancestors 'none'`) and a
minimal `Permissions-Policy`. HSTS is intentionally not set here: nginx-proxy terminates TLS and
owns `Strict-Transport-Security`.

The CSP reflects what the built app actually loads:

- `default-src 'self'`, `script-src 'self'`, `manifest-src 'self'`, `worker-src 'self'`: the built
  `index.html` only loads external module scripts and styles from the same origin, and the PWA
  service worker plus manifest are same-origin. Vite and `vite-plugin-pwa` inject no inline scripts,
  so `'unsafe-inline'` is not allowed for scripts and `'unsafe-eval'` is never allowed.
- `style-src 'self' 'unsafe-inline'`: Tailwind and Nuxt UI ship external stylesheets, but Vue and
  Reka UI apply dynamic `:style` bindings and transitions that need inline style support.
- `img-src 'self' data:`, `font-src 'self'`: icons and PWA images are same-origin files; there are no
  external fonts or image hosts.
- `connect-src 'self' https://api.dragon-azul.dev`: the Guilliman API comes from
  `VITE_API_BASE_URL` at build time. `'self'` covers same-origin service-worker and manifest fetches.
- `base-uri 'self'`, `object-src 'none'`, `frame-src 'none'`, `frame-ancestors 'none'`,
  `form-action 'self'`, `upgrade-insecure-requests`.

How to extend it safely:

1. If the API origin changes, update `connect-src` in `nginx.conf` (and the `VITE_API_BASE_URL` build
   arg) in the same change.
2. If a new external origin is introduced (fonts, images, analytics), add only that origin to the
   matching directive — never `*`, never `'unsafe-eval'`.
3. If an inline script ever becomes unavoidable (for example a third-party snippet), prefer moving it
   into a bundled module; if it cannot be moved, use a SHA-256 hash in `script-src` and document it,
   rather than widening to `'unsafe-inline'`.
4. nginx does not inherit server-level `add_header` directives into a location that declares its own
   `add_header`. If a nested location adds any header (for example `Cache-Control`), repeat the whole
   security header block there.
5. `src/infrastructure/config/nginx-security-headers.spec.ts` parses `nginx.conf` and fails the unit
   suite when a required header is missing, lacks `always`, or a location declares `add_header`
   without repeating the set.

### Session logout

Signing out calls `POST /api/v1/auth/logout` with the current Bearer token through `ApiClient`,
then clears the Pinia session and `localStorage`. If the request fails (network error or 401), the
local state is still cleared and the app returns to login. A 401 from another request only clears the
local session (`expireSession`), never calling the logout endpoint again, so an invalid session cannot
loop. `ApiClient` treats `204 No Content` as an empty successful response for this endpoint.

---

## CI/CD and supply chain

| Workflow            | Trigger                              | What it does                                                                                            |
| :------------------ | :----------------------------------- | :------------------------------------------------------------------------------------------------------ |
| `ci.yml`            | push to `dev`, PR to `main` / `dev`  | `bun run format:check`, `bun audit --audit-level=critical`, `bun run test`, `bun run build`, and a gitleaks secret scan |
| `release-check.yml` | PR to `main`                         | release gate: source branch `dev`/`hotfix/*`, new CHANGELOG version, non-empty `## Resumen (ES)`        |
| `release.yml`       | push to `main`                       | tests, image push to GHCR, provenance/SBOM, build provenance attestation, GitHub Release               |

### Pinned actions and least privilege

Every workflow declares `permissions: contents: read` at the top level, and only the jobs that need
more escalate at job level: the `release` job adds `contents: write`, `packages: write`,
`pull-requests: read`, `id-token: write` and `attestations: write`, and `release-check` adds
`pull-requests: read`.

Every third-party action is pinned to a full 40-hex commit SHA with the release as a trailing
comment, for example `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7`, so a moved
or hijacked tag never changes what the pipeline runs. `.github/dependabot.yml` opens monthly PRs
against `dev` for two ecosystems, with at most three open pull requests at a time:

- `bun` (Dependabot reads the text-based `bun.lock`), minor and patch bumps grouped in one PR.
- `github-actions`, which rewrites the pinned SHAs together with their version comments, grouped
  in one PR.

Dependabot never proposes major bumps (`version-update:semver-major` is ignored for both
ecosystems): majors are upgraded deliberately by hand, so an unexpected batch of breaking-change
PRs and their mail never lands on their own.

### Secret scan (gitleaks)

The `secrets` job installs the gitleaks CLI from a pinned release (`8.30.1`), verifies its SHA-256
checksum, and runs `gitleaks git . --config .github/gitleaks.toml --redact --exit-code 1` over the
full history. `.github/gitleaks.toml` extends the built-in rules and allowlists the test fixtures
(`*.spec.ts` and `e2e/`), whose stubbed tokens and passwords are not credentials;
`.gitguardian.yaml` mirrors that scope for the GitGuardian app.

### Dependency audit gate

`bun audit --audit-level=critical` fails the build on any critical advisory. The four known
moderate advisories (DEP-2: `glob` and `minimatch`, reached only through build and test tooling)
sit below the threshold: the command prints them as "below --audit-level=critical" and exits `0`.
`bun audit fix` was run and fixed none of them within the declared ranges because the dependents
(`workbox-build`, `js-beautify`, `editorconfig`, `@trivago/prettier-plugin-sort-imports`) pin majors
that exclude the patched releases; resolving them would require a major upgrade, so they remain
accepted as dev-tooling-only residual.

### Provenance, SBOM and signature

The release job builds with `provenance: mode=max` and `sbom: true`, so max-mode SLSA provenance and
an SBOM attestation travel with the image manifest, and then runs `actions/attest-build-provenance`
(pinned by SHA) against the pushed image digest. The attestation is keyless — Sigstore OIDC through
`id-token: write`, no signing secret stored — and is kept in GitHub's attestation store bound to
this repository and to `release.yml`.

`actions/attest-build-provenance` was chosen over a cosign installer: it is one GitHub-owned action
(no cosign binary to install on the runner), needs no extra key management, and verifies with the
`gh` CLI that is already on the runner and on the operator machine. The SBOM stays attached to the
image manifest, so it is inspected with the same digest.

### Verifying a published release

```bash
# Inspect the immutable digest plus the provenance and SBOM attestations
# attached to the release tag
DIGEST=$(docker buildx imagetools inspect ghcr.io/ragehardrack/tique:vX.Y.Z \
  --format '{{json .Manifest}}' | jq -r .digest)
docker buildx imagetools inspect "ghcr.io/ragehardrack/tique@${DIGEST}"

# Verify the keyless build provenance attestation for that digest
# (gh needs registry credentials to resolve oci:// references)
gh auth token | docker login ghcr.io -u "$GITHUB_USER" --password-stdin
gh attestation verify "oci://ghcr.io/ragehardrack/tique@${DIGEST}" \
  --repo RageHardrack/tique \
  --signer-workflow RageHardrack/tique/.github/workflows/release.yml
```

`gh attestation verify` exits `0` only when the attestation is signed by this repository's
`release.yml` workflow and its subject digest matches the image being checked.

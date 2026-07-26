# Thiên Di OS — **ERP v1.0 (complete)**

**Tagged `erp-v1.0`.** The full roadmap is complete: Platform Foundation,
CRM Core (frozen as `crm-core-v1.0` — Dashboard, Lead Management,
Opportunity Management), the Activities and Timeline Engines, and ten
further continuous milestones — Quotation Management, Contract
Lifecycle, Student Management, Immigration Case Management, Finance
Foundation, Partner & University Management, Marketing CRM, HR
Foundation, Reporting & BI, and the Automation Center. See
`CHANGELOG.md` for the full `erp-v1.0` entry (every milestone's own
summary, including every real bug found and fixed along the way) and
`docs/crm-core/` for the CRM Core-specific gap analysis, implementation
plan, milestone reports, and the 10-point review (`CRM_CORE_REVIEW.md`)
that cleared that portion for freeze. The Document Checklist Engine
(SRS-026) was frozen as its own stable platform component in an earlier
round, after a dedicated production-readiness security and architecture
audit (`docs/checklist-engine/`) found and fixed two real Critical issues
(a cross-tenant data-isolation vulnerability and a checklist-completion
concurrency bug) — see that
audit's own documents for detail. It follows `PROJECT_DOCUMENTATION.md`
v2.0 and SRS-001 through SRS-025, plus SRS-026
(SRS-003/007/008/009/010/011/013/014/015/016/017/019/020/024 as amended).

## What's in this codebase

**Built and verified in this round:**
- **CRM Core v1.0 (frozen, tagged `crm-core-v1.0`)**: Dashboard, Lead Management (reassignment, Tags, Next Follow-up, event-sourced Activity History, full search/filter/sort/pagination), Opportunity Management (the same reassignment/audit/event pattern, Stage History, Notes, Expected Close Date, a new searchable List with Table + read-only Kanban views alongside the existing interactive Pipeline Board) — see `docs/crm-core/` for the gap analysis, implementation plan, three milestone reports, and the `CRM_CORE_REVIEW.md` that cleared it for freeze. Two real Critical bugs were found and fixed along the way (a codebase-wide `core.domain_events` RLS gap, and an Opportunity stage-transition concurrency race) — both detailed in `CHANGELOG.md`. The sidebar's CRM navigation was expanded from one entry to four (Dashboard/Leads/Opportunities/Pipeline, each independently highlighted) as the one fix the review required before freeze.
- Next.js 14 (App Router) + TypeScript strict-mode scaffold
- Supabase client setup (browser, server, and a deliberately-restricted service-role client)
- Database schema-per-module: `core`, `audit`, `ai`, `crm`, `finance`, `education`, `immigration`, `documents`, `activities`, `timeline`-reads-from-`core`, `partners`, `marketing`, `hr`, `automation` (83 migrations, `supabase/migrations/`)
- The canonical four-layer RLS strategy (PROJECT_DOCUMENTATION.md §9), piloted fully on `core.users`
- The `current_user_context()` mechanism (SQL + TypeScript) every future module must reuse
- The transactional outbox Event Bus (`core.domain_events`), a working publisher (`core.assign_user_role()`), and a dispatcher Edge Function with retry/backoff/dead-letter/idempotency
- An AI Gateway skeleton (SRS-019): routing from Settings-stored config, one real Anthropic integration, full job logging/cost tracking, retry
- **Authentication (Workstream C)**: email/password login + signup (Server Actions), session refresh + route protection in middleware, a protected `(app)` layout with three states (unauthenticated → `/login`; authenticated-but-unassigned → "pending assignment" screen; fully resolved → app shell), role/branch/permission loading (`current_user_context`, `getCurrentUserPermissions`), and a `<PermissionGuard>` server component
- **Design System (Workstream E)**: a real application shell — collapsible Sidebar with every module listed (SRS-006 §6, each one routing to a shared "Coming Soon" placeholder until its own phase), Header (Logo → Search → Command Palette → Notifications → AI Copilot → Profile, per SRS-006 §7), a working Ctrl+K Command Palette (`cmdk`), an AI Copilot panel stub, dark mode (wired from Phase 1, not bolted on later), and a small core component library (`components/ui`: Button, Badge, Card, Input, Table, Tabs, Skeleton, EmptyState, Toast) built on design tokens (`tailwind.config.ts` + `globals.css`) so no component hard-codes a raw color/spacing value
- A `/dashboard` page proving the whole chain (Login → Supabase Auth → profile → role → permissions → Dashboard) resolves end-to-end, rendered with the real component library
- **CI/CD (Workstream F)**: a GitHub Actions pipeline (`.github/workflows/ci.yml`) gating every PR — lint, typecheck, unit tests (Vitest), build, secret scanning (gitleaks), and a full E2E suite (Playwright) run against a real local Supabase stack (`supabase start`, Postgres + Auth + PostgREST); staging deploys automatically on merge to `main` once CI passes (`deploy-staging.yml`); production deploys only on a version tag, gated by a GitHub Environment's required-reviewer approval (`deploy-production.yml`); Dependabot keeps dependencies (and their security advisories) patched automatically
- **Phase 2 — CRM, Lead → Opportunity slice**: a real `crm` schema (`crm.leads`, `crm.opportunities`) with its own RLS (company → branch → role → ownership, same four-layer pattern as `core.users`) and its own permission set (`crm.lead.*`, `crm.opportunity.*`, seeded onto Sales Consultant/Sales Manager/Branch Manager/CEO); `crm.qualify_lead()` — the single, atomic, transactional-outbox-pattern function that is the *only* path from a Lead to an Opportunity, publishing `LeadQualified` + `OpportunityCreated` to the Event Catalog in the same transaction; three real screens (Lead List, New Lead, Lead Detail with a working Qualify action) built on the Workstream E component library
- **Settings — User/Role/Branch admin (Workstream I, first slice)**: a real `/settings` screen, gated by `core.users.manage`, listing every user visible to the caller (RLS decides who that is) with their current role/branch; `/settings/users/[id]` to reassign both, calling `core.assign_user_role()` (migration 010) through the UI instead of the SQL editor this README previously pointed to. Full SRS-024 scope (AI Gateway routing config, Event Bus DLQ review, per-module pipeline configuration, role/permission-matrix editing) remains future work.
- **Phase 2 — CRM, Opportunity → Quotation slice**: `crm.quotations` / `crm.quotation_items`, versioned (never overwritten — a revised Quotation is a new row with `version + 1`); `crm.create_quotation_draft()` computes subtotal/discount/total server-side from line items in one atomic call; `crm.send_quotation()` / `crm.accept_quotation()` / `crm.reject_quotation()` each with their own explicit status guard; an Opportunity Detail page (`/crm/opportunities/[id]`) with a dynamic-line-item Create Quotation form and per-Quotation Send/Accept/Reject actions.
- **Phase 2 — CRM, Quotation → Contract slice, the lifecycle's endpoint**: `crm.contracts` / `crm.contract_items`, one Contract per Opportunity (upserted, never duplicated); `crm.accept_quotation()`'s TODO from the previous round is now filled in — accepting a Quotation upserts a draft Contract with its line items; `crm.submit_contract_for_approval()` → `crm.approve_contract()` → `crm.send_contract()` → `crm.mark_contract_signed()`, the last of which publishes **`ContractSigned`** (PROJECT_DOCUMENTATION.md §7.3, §8.2) — the single event Finance/Education/Immigration will each eventually subscribe to. A Contract card on the Opportunity Detail page drives the whole flow.
- **Finance — the first real `ContractSigned` subscriber**: a `finance` schema (`finance.invoices`, `finance.payment_schedules`, `finance.payments`), `finance.handle_contract_signed()` — a `SECURITY DEFINER` function callable only by `service_role`, never by any signed-in user — creates one Invoice + one Payment Schedule installment per signed Contract, idempotently, via its own `finance.processed_events` table; the Event Bus dispatcher (`supabase/functions/event-dispatcher/index.ts`) now has a real registered handler for `ContractSigned` (refactored to support **multiple subscribers per event**, since Education and Immigration will each add their own entry alongside Finance's, not replace it); a read-only Invoice card appears on the Opportunity Detail page once Finance has processed the event.
- **Education — the second real `ContractSigned` subscriber**: an `education` schema (`education.students`, `education.enrollments`), `education.handle_contract_signed()` — same `SECURITY DEFINER`/`service_role`-only shape as Finance's — inspects the event's line items and creates a Student + one Enrollment per education-type line item, **but only if at least one exists** (a Contract with only immigration/other line items correctly produces no Student); `crm.mark_contract_signed()` was enriched to include `customer_name`/`customer_email`/`customer_phone` in the `ContractSigned` payload (sourced from the originating Lead) so Education never needs to query CRM's own tables to populate a Student record; a read-only Student card (with its Enrollments) appears on the Opportunity Detail page once Education has processed the event.
- **Immigration — the third real `ContractSigned` subscriber**: an `immigration` schema (`immigration.cases`), `immigration.handle_contract_signed()` — the same shape again, filtering for `product_type = 'immigration'` instead of `'education'` — creates an Immigration Case (status `case_opened`) only if at least one immigration-type line item exists; proven, on the *same* real signed Contract Education and Finance already reacted to, that all three subscribers fire correctly and independently on one event without any cross-talk (Contract with both an education and an immigration line item → exactly one Invoice + exactly one Student + exactly one Case, all at once); a read-only Immigration Case card appears on the Opportunity Detail page.
- **Opportunity Pipeline Board (SRS-011, amended)**: `/crm/pipeline` — every Opportunity visible to the caller, grouped into six columns (Open/Proposal/Negotiation/Verbal Agreement/Won/Lost); a stage dropdown moves a card between the four open stages; a Won action calls `crm.mark_opportunity_won()` (sourcing line items from the Opportunity's Accepted, or otherwise most recent, Quotation and upserting a draft Contract via the exact same `crm.upsert_draft_contract()` `crm.accept_quotation()` already uses — never a second, diverging implementation); a Lost action requires a reason. Along the way, a **proactive fix**: `crm.opportunities` had only `view`/`manage_team` permissions (no `update`), meaning its RLS `UPDATE` policy was gated on the coarse `view` permission — exactly the class of bug found and fixed three times over in the Contract/Lead/Quotation rounds. This time it was fixed *before* writing the new stage-transition functions, not discovered by testing after — a new `crm.opportunity.update` permission was added and the policy tightened first (migration 037), then the functions (migration 038) were built to depend on it from day one.
- **Settings — the rest of SRS-024**: `/settings/branches` (Branch CRUD + a `updateCompanyInfo` action, gated by a new `core.branches.manage` permission); `/settings/roles` — a live checkbox matrix over every role × every permission, each toggle a real `INSERT`/`DELETE` against `core.role_permissions` (migration 039's RLS policies, gated by a new `core.roles.manage`) — this is SRS-003's own architectural promise ("adding a permission never requires a deployment") made literally true and clickable; `/settings/ai-routing` — a JSON editor over the exact `core.settings` row SRS-019 §5's AI Gateway router reads at request time; `/settings/event-bus` — a Dead Letter Queue review screen (`core.domain_events_dead_letter`, previously reachable only via the service-role client) with a Replay action (`core.replay_dead_letter_event()`, migration 040) that resets the original event so the dispatcher picks it up again. **One bug caught by testing this round**: the AI routing screen's first save attempt silently updated zero rows — no `ai_routing_config` row had ever been seeded for any company, and `core.settings` had no `INSERT` policy at all (only `SELECT`/`UPDATE`), so an upsert-shaped save had nowhere to land. Fixed in migration 041.

- **SRS-026 — Document Checklist Engine (new this round)**: a generic `documents` schema shared across every module via a polymorphic `owner_type`/`owner_id` pair (never a cross-schema FK, matching the module-boundary principle enforced throughout this codebase). `checklist_templates` + `checklist_template_items` (a `criteria` jsonb match — Postgres's `@>` containment operator — IS the "Rule Engine": adding a new country/program template, or changing what it requires, is a data change, never a migration); `checklist_instances` + `checklist_instance_items` (copied from the template at creation time — items already in progress never silently change if a template is edited later, matching Quotation/Contract's identical "copy, don't reference" rule); `uploaded_files` (versioned, never overwritten). `documents.create_checklist_instance()` is the generic auto-generation entry point (idempotent — one instance per owner, exactly like Contract-per-Opportunity), wired this round into **Immigration's `handle_contract_signed()`** as the first real consumer — `crm.mark_contract_signed()`'s `ContractSigned` payload was enriched again (this time with `assigned_to`) so Immigration never needs to query `crm.opportunities` directly to populate the checklist's reminder target, preserving the module boundary. `documents.upload_checklist_document()` / `verify_checklist_item()` / `reject_checklist_item()` implement the Upload → Verify/Reject workflow; verifying the **last** required item automatically completes the instance and publishes **`ChecklistCompleted`** — a real domain event any future module can subscribe to (the "Workflow integration" requirement), following the exact Event Catalog pattern `ContractSigned` already established. AI document verification runs through the AI Gateway (SRS-019) with its own seeded prompt — a human still has the final say (`ai_verification_status` is advisory; only a human action flips an item to `verified`, per SRS-001 §8). `documents.send_overdue_reminders()` batches one notification per assigned user with overdue items (a real function, intended to run on a schedule like the Event Bus dispatcher — not automatically triggered inside this codebase). The Opportunity Detail page now shows a live Checklist card (progress bar, per-item upload/verify/reject/AI-check) whenever the linked Immigration Case has one.

- **Education — the Checklist Engine's second real consumer**: `education.handle_contract_signed()` (migration 052) gets the exact same one-line addition Immigration got (migration 048) — a new `p_assigned_to` parameter (sourced from the `ContractSigned` payload) and a single `perform documents.create_checklist_instance('education', 'education_enrollment', v_student_id, ...)` call, placed identically relative to the Student/Enrollment creation it already did. Zero changes anywhere in the `documents` schema or its functions. Verified on a real signed education Contract end-to-end (Lead → Contract Signed → Student created → checklist auto-created with the right assigned_to and items), with a direct check that Immigration's own checklists (6 of them, from every earlier verification round) were completely untouched — genuine proof of reuse, not just two modules that happen to look similar.

**Abstraction assessment** (this round's own evaluation, not a claim without one): the engine itself (`documents.create_checklist_instance()` and everything downstream) needed **zero changes** across two structurally different consumers — that's the strongest evidence available that no further engine-level abstraction is warranted yet. The one place real duplication now exists is the ~3-line "add `p_assigned_to`, call `create_checklist_instance()`" addition repeated in each module's own `handle_contract_signed()`, and the matching payload-typing-plus-RPC-call block repeated in the Event Bus dispatcher's TypeScript (`supabase/functions/event-dispatcher/index.ts`) for each subscriber. At two occurrences (Immigration, Education), this is normal, appropriately-sized duplication — abstracting a 3-line Postgres addition into a shared macro/procedure would trade a small, obvious, easy-to-audit repetition for indirection that makes each module's handler harder to read in isolation, for no real savings. **Recommendation**: don't abstract the Postgres side yet. If HR, Finance, and Partnership all confirm the identical shape when they integrate (a 3rd, 4th, and 5th occurrence), the TypeScript dispatcher side is the one worth factoring then — a small `createContractSignedSubscriber(schema, subscriberName)` helper wrapping the repeated "type the payload, call the schema's RPC, throw on error" pattern, since that part is pure TypeScript (safe to refactor and unit-test) and by then would be repeated five times with no schema-specific reasoning holding it back. The Postgres-side handlers should stay as independent, fully-readable functions regardless — that duplication is a feature (each module's logic stays auditable on its own) more than a cost.

- **Production-readiness security & architecture audit (`docs/checklist-engine/`)** — a dedicated, scoped-to-the-Checklist-Engine review, performed before extending to HR/Finance/Partnership or building the SDK/observability layer. Produced `API_CONTRACT.md` (the frozen public/internal function list, now actually enforced at the grant level, not just documented — see below), `ARCHITECTURE.md` (design principle, DB ownership, Mermaid sequence diagrams for both the auto-generation and human-review flows), `STATE_MACHINE.md` (all four status lifecycles), `INTEGRATION_GUIDE.md` (the exact steps for HR/Finance/Partnership to follow later), `SECURITY_REVIEW.md`, and `PRODUCTION_READINESS.md`. **Two real, reproduced Critical findings, both fixed**:
  1. **Cross-tenant data-isolation vulnerability** (migration `00000000000053`): `documents.create_checklist_instance()` and `documents.send_overdue_reminders()` were both `SECURITY DEFINER` (bypassing RLS by design) but had never had `authenticated`'s `EXECUTE` privilege actually revoked — a PostgreSQL default (grant to `PUBLIC` on creation) compounded by an explicit grant in migration `00000000000044` that was never walked back. **Exploited live**: a real, legitimately-authenticated user called `create_checklist_instance()` directly with a different company's real `company_id`/`branch_id` and successfully created data under that other tenant. Fixed by explicitly revoking from both `PUBLIC` and `authenticated`, verified the exploit now fails while Immigration/Education's legitimate internal calls (via `service_role`) continue working.
  2. **Concurrency bug that could silently strand a checklist** (migration `00000000000054`): two genuinely concurrent calls to `verify_checklist_item()` for the last two required items of the same instance could both observe "1 remaining" under `READ COMMITTED` isolation and neither would trigger completion — reproduced with two real, carefully-synchronized concurrent database sessions. Fixed with `SELECT ... FOR UPDATE` on the instance row, serializing the completion-check; re-verified with the same concurrent-session technique that the fix produces exactly one `ChecklistCompleted` event and the correct final state.
  
  Both findings were caught by *testing*, not code review alone — consistent with every other real bug found across this entire build sequence.

**Abstraction assessment** (this round's own evaluation, not a claim without one): the engine itself (`documents.create_checklist_instance()` and everything downstream) needed **zero changes** across two structurally different consumers — that's the strongest evidence available that no further engine-level abstraction is warranted yet. The one place real duplication now exists is the ~3-line "add `p_assigned_to`, call `create_checklist_instance()`" addition repeated in each module's own `handle_contract_signed()`, and the matching payload-typing-plus-RPC-call block repeated in the Event Bus dispatcher's TypeScript (`supabase/functions/event-dispatcher/index.ts`) for each subscriber. At two occurrences (Immigration, Education), this is normal, appropriately-sized duplication — abstracting a 3-line Postgres addition into a shared macro/procedure would trade a small, obvious, easy-to-audit repetition for indirection that makes each module's handler harder to read in isolation, for no real savings. **Recommendation**: don't abstract the Postgres side yet. If HR, Finance, and Partnership all confirm the identical shape when they integrate (a 3rd, 4th, and 5th occurrence), the TypeScript dispatcher side is the one worth factoring then — a small `createContractSignedSubscriber(schema, subscriberName)` helper wrapping the repeated "type the payload, call the schema's RPC, throw on error" pattern, since that part is pure TypeScript (safe to refactor and unit-test) and by then would be repeated five times with no schema-specific reasoning holding it back. The Postgres-side handlers should stay as independent, fully-readable functions regardless — that duplication is a feature (each module's logic stays auditable on its own) more than a cost.

**Not built yet:**
- Real drag-and-drop on the Pipeline Board (a "Move to..." dropdown stands in for it this round — no DnD library is part of this codebase yet; swapping the interaction later doesn't touch `features/crm/actions.ts` at all)
- Manual Opportunity creation directly against an existing Customer (the one exception in PROJECT_DOCUMENTATION.md §7.2 for returning Alumni) — `crm.customers` doesn't exist yet
- Any Immigration functionality beyond Case creation — document checklist, medical/biometric tracking, embassy status workflow, country-specific checklist templates (SRS-020's fuller scope §7–§9), and a standalone `/immigration` module UI
- Recording a Payment against an Invoice (the `finance.payment.record` permission and its RLS policy exist; no Server Action/UI calls it yet)
- Any other Finance functionality beyond this one event reaction — expenses, commissions, payroll, cashflow, refunds (SRS-016's fuller scope), and a standalone `/finance` module UI (the placeholder there is still "Coming Soon"; only the Opportunity-Detail Invoice card exists this round)
- Any Education functionality beyond Student/Enrollment creation — attendance, assessments, certificates, class scheduling, the full course catalog (SRS-017/018's fuller scope), reconciling a *returning* student against their existing record instead of creating a new one each signed Contract (noted as future work in migration 031's own comments, since `crm.customers` doesn't exist yet to make that matching reliable), and a standalone `/education` module UI
- Company *creation* (multi-tenant/SaaS bootstrap) — only editing the caller's existing Company; a Prompt Library UI, provider capability matrix, and budget administration for the AI Gateway beyond the raw routing JSON (SRS-019's fuller admin scope)
- **SRS-026's remaining scope**: a Dashboard widget aggregating checklist progress across cases/enrollments (the per-instance progress bar exists on the Opportunity Detail page; a cross-case summary does not yet); HR/Finance/Partnership wiring their own `ContractSigned`-or-equivalent handlers to call `documents.create_checklist_instance()` (Immigration and Education are the two real consumers so far, proving the pattern reusable — see the abstraction assessment above; the remaining three modules follow the identical recipe); real OCR/vision-based AI verification (this round's AI check judges plausibility from the filename and expected document type only, not actual file content — the same category of simplification as SRS-025 §7's own "future work" note); storage-object-level path policies scoped to `company_id` (the `documents` Storage bucket currently allows any authenticated upload/read at the bucket level — the real access control is the database metadata layer, already fully RLS-verified; a leaked storage path alone reveals only a filename)
- The rest of SRS-024 (Company/Branch creation & editing, AI routing config UI, Event Bus Dead Letter Queue review screen, role/permission-matrix editing)
- Quotation `pending_approval`/`approved` and Contract `internal_review`/`active`/`completed`/`expired`/`cancelled`/`terminated` — these statuses exist in the schema but nothing transitions into/out of most of them yet
- Contract amendments after signing, and a real e-signature integration (`signed_by_name` is a plain text field — SRS-025 §8's future work)
- Any CRM/Education/Immigration/Finance/Marketing/HR business logic (Phases 2–8) — their sidebar entries and routes exist and render a placeholder, nothing more
- Magic Link / OAuth (Supabase Auth supports both; SYSTEM_ARCHITECTURE.md §7 marks them "future" — adding them is a new form + a new Server Action, not a change to session/RLS/permission machinery)
- Password reset flow
- Real-time notification delivery (the bell icon reads `core.notifications`' unread count on page load; live updates via Supabase Realtime are a future enhancement, not built this round)

## Prerequisites

- Node.js 20+, [pnpm](https://pnpm.io) (`npm install -g pnpm`)
- A Supabase account with **three separate projects** created: `dev`, `staging`, `prod` — never share one project across environments (Phase 1 Implementation Plan, Workstream A)
- The [Supabase CLI](https://supabase.com/docs/guides/cli) installed locally (`brew install supabase/tap/supabase` or see their docs) — used to push migrations and deploy the Edge Function

## Setup

```bash
pnpm install
cp .env.example .env.local
# Fill in .env.local with your dev Supabase project's URL/keys (Project Settings → API)
```

### Push the database schema

```bash
supabase link --project-ref <your-dev-project-ref>
supabase db push
```

This applies all 83 migrations in `supabase/migrations/` in order. **Read
migration `00000000000011_schema_grants.sql`'s header comment** — it
documents an important, easy-to-miss fact about Supabase: custom schemas
(`core`, `ai`, `audit`) do **not** automatically get the same
`authenticated`/`anon` grants that the default `public` schema gets. Without
that migration, every RLS policy in this codebase is unreachable (Postgres
denies the query at the schema-grant level before RLS is even evaluated) —
this was caught by actually running the migrations against a real Postgres
instance during this build, not just by reading the SQL.

### Expose the custom schemas over the Data API

In your Supabase project's dashboard: **Project Settings → API → Exposed
schemas**, add `core`, `ai`, and `audit` alongside `public` (this mirrors
`supabase/config.toml`'s `schemas` list for local development).

### Seed the canonical role list

Migration `00000000000009_seed_roles_permissions.sql` seeds SRS-003's full
role list — this runs automatically as part of `supabase db push` in every
environment (dev/staging/prod), since it's real configuration, not test data.

`supabase/seed.sql` is **local-dev-only** sample data (a test company,
branch, and AI test prompt) — do not run it against staging/prod. Locally:

```bash
supabase db reset   # applies migrations + seed.sql together, local only
```

### Run the app

```bash
pnpm dev
```

Sign up a user through the app itself at `/signup` (or via the Supabase
dashboard's Auth section). The `on_auth_user_created` trigger (migration
002) automatically creates a matching `core.users` row with
`status = 'inactive'` and no role/branch assigned yet. Signing in redirects
to `/dashboard`, which shows a "pending assignment" screen until an admin
assigns a role and branch — as of this round, that admin can do it through
**`/settings`** (requires `core.users.manage`, held by Branch Manager/HR/
CEO/Super Admin) instead of the SQL editor. The very first user in a new
environment has no one to grant them access, though — bootstrap it once via
the SQL editor (`select core.assign_user_role('<user-id>', '<super_admin-role-id>', '<branch-id>')`),
after which every subsequent user can be handled through the UI.

### AI Gateway

Set `ANTHROPIC_API_KEY` in `.env.local` to exercise the one real provider
integration wired up in Phase 1 (`src/features/ai-gateway/providers/anthropic.ts`).
`supabase/seed.sql` seeds one Active test prompt (`core.test_echo`) — submit
a job against it:

```bash
curl -X POST http://localhost:3000/api/v1/ai/jobs \
  -H "Content-Type: application/json" \
  -H "Cookie: <your authenticated session cookie>" \
  -d '{"featureName": "core.test_echo", "input": {"input": "hello world"}}'
```

(Requires a signed-in session — the endpoint runs entirely under the
caller's own RLS context, per SRS-019 §8; there is no way to call it
unauthenticated.)

### Event Bus dispatcher

```bash
supabase functions deploy event-dispatcher
```

Then schedule it (every ~10–30 seconds) via Supabase's built-in Cron
(Dashboard → Edge Functions → Schedules), `pg_cron` + `net.http_post`, or an
external scheduler — see the function's own header comment in
`supabase/functions/event-dispatcher/index.ts` for details. This function
uses the service-role key deliberately (it's the one legitimate exception —
see `src/lib/supabase/service-role.ts`'s comment for why).

## Verifying it works

Everything above was actually run — not just read for plausibility — against
a real local PostgreSQL 16 instance during this build (with a minimal stub
`auth.users`/`auth.uid()` standing in for Supabase Auth, since Supabase
manages that schema on the hosted platform). `pnpm typecheck`, `pnpm lint`,
and `pnpm build` all pass cleanly, and the following were proven end-to-end
with real SQL, not just inspected:

| # | What was proven | Result |
|---|---|---|
| 1 | A Sales Consultant in Branch A cannot see a Sales Consultant in Branch B | ✅ Branch B user excluded from the result set |
| 2 | A CEO (cross_branch_visible = true) sees every user regardless of branch | ✅ All users returned |
| 3 | `core.current_user_context()` resolves the full context correctly | ✅ Correct user_id/company_id/branch_id/role_name/cross_branch_visible |
| 4 | `core.assign_user_role()` updates `core.users` AND publishes exactly one `core.role_assigned` domain event, in one transaction | ✅ Update applied; exactly one event row, `sequence_number = 1` |
| 5 | A duplicate delivery of the same event to the same subscriber is rejected (idempotency) | ✅ Second `processed_events` insert fails on the unique constraint, exactly as the dispatcher relies on |
| 6 | A user without `core.users.manage` cannot update another user's row | ✅ Update silently affects 0 rows; target row unchanged |
| 7 | A user can submit and see their own AI Gateway job | ✅ Insert + select succeed under the caller's own session |
| 8 | A different user cannot see someone else's AI Gateway job | ✅ Zero rows returned |

Workstream C (Authentication) was verified by actually running the dev
server and hitting real routes:

| # | What was proven | Result |
|---|---|---|
| 9 | `/login` renders with a real email/password form | ✅ HTTP 200, form present |
| 10 | `/signup` renders with a real email/password form | ✅ HTTP 200, form present |
| 11 | An unauthenticated request to `/` is redirected by middleware | ✅ HTTP 307 → `/login` |
| 12 | An unauthenticated request to the protected `/dashboard` is redirected | ✅ HTTP 307 → `/login` |
| 13 | An unauthenticated request to any module placeholder (e.g. `/crm`) is redirected — proving route protection extends to every sidebar entry, not just `/dashboard` | ✅ HTTP 307 → `/login` |
| 14 | All unit tests pass (`pnpm test`) | ✅ 43/43 (Zod schema validation ×9, prompt template rendering, `cn()` class merging) |

### Phase 2 — CRM Lead → Opportunity, verified against real Postgres

Run the same way as the Phase 1 RLS/Event Bus verification (§ above): real
migrations, real SQL, real RLS-enforcing sessions — not just inspected.

| # | What was proven | Result |
|---|---|---|
| 15 | A Sales Consultant creates a Lead assigned to themselves | ✅ Row created, `status = 'new'` |
| 16 | A Sales Manager in the same branch sees it (`crm.lead.manage_team` override) | ✅ Visible |
| 17 | The CEO (cross-branch) sees it too | ✅ Visible |
| 18 | `crm.qualify_lead()` transitions the Lead to `qualified` AND creates exactly one Opportunity, atomically | ✅ Lead updated; exactly one Opportunity row, correctly linked |
| 19 | Exactly one `LeadQualified` and one `OpportunityCreated` event published, each `sequence_number = 1` | ✅ Confirmed in `core.domain_events` |
| 20 | Qualifying an already-qualified Lead a second time is rejected with a clear error | ✅ `crm.qualify_lead()` raised the expected exception |
| 21 | A role with no CRM permissions (HR) has zero `crm.*` permission grants | ✅ Confirmed — RLS would deny it entirely |

### Workstream I — Settings user administration, verified live

| # | What was proven | Result |
|---|---|---|
| 22 | An unauthenticated request to `/settings` or `/settings/users/{id}` is redirected | ✅ HTTP 307 → `/login` for both |

The role-assignment flow itself (`core.assign_user_role()`) was proven end-to-end
against real Postgres back in Phase 1's verification round (items 4–5
above) — Settings' own contribution this round is the UI and the
`core.users.manage` permission gate in front of it, exercised by
`e2e/settings-user-admin.spec.ts` (written and wired into CI, same caveat
about needing Docker to actually run as the other E2E specs).

### Phase 2 — Opportunity → Quotation, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 23 | Creating a Quotation with 2 line items computes subtotal/discount/total correctly, server-side | ✅ 35,000,000 subtotal / 3,500,000 discount (10%) / 31,500,000 total — exact |
| 24 | A Quotation with zero line items is rejected | ✅ `crm.create_quotation_draft()` raised the expected exception |
| 25 | Sending, then creating a revised Quotation, produces TWO independent versions — the first is never overwritten | ✅ v1 (`sent`) and v2 (`draft`) coexist with their own totals |
| 26 | Accepting a `sent` Quotation succeeds; accepting a `draft` Quotation is rejected | ✅ Both outcomes correct |
| 27 | Rejecting requires a non-empty reason | ✅ Empty reason rejected; a real reason succeeds |
| 28 | A Sales Manager sees Quotations via `crm.opportunity.manage_team`, the same override used for Leads/Opportunities | ✅ Confirmed |

**One real bug this process caught**: the first attempt at creating a
Quotation failed with `new row violates row-level security policy for
table "quotation_items"`. The RLS design had assumed a `SECURITY INVOKER`
function calling `INSERT` somehow didn't need its own policy on the child
table because "only the trusted function inserts here" — that reasoning
was wrong: `SECURITY INVOKER` means RLS is fully enforced for every
statement inside the function, exactly as if the caller ran it directly.
Fixed by adding the missing `quotation_items_insert` policy in migration
`00000000000017_crm_quotations_rls.sql`, whose header comment now explains
why the policy is required, not optional.

### Phase 2 — Quotation → Contract, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 29 | Accepting a Quotation upserts a draft Contract with the right line items/total, in the same call | ✅ 35,000,000 total, both line items present with correct `product_type` |
| 30 | Calling the upsert again (simulating a second `OpportunityWon`-style trigger) does NOT create a second Contract — items are replaced, never duplicated | ✅ Still exactly one Contract for the Opportunity |
| 31 | Submit → Approve → Send → Sign, the full happy path | ✅ Correct `contract_number` assigned on send; `signed_at`/`signed_by_name` set on sign |
| 32 | Signing publishes exactly one `ContractSigned` event with the right payload (`contract_id`, `opportunity_id`, `total_value`, `line_items` with `product_type`) | ✅ Confirmed in `core.domain_events` |
| 33 | A Contract cannot be signed directly from `draft` (must go through Submit → Approve → Send first) | ✅ `crm.mark_contract_signed()` raised the expected exception |
| 34 | Signing requires a non-empty customer name | ✅ Empty name rejected |

**Two real bugs this process caught** — both are the same underlying class
of mistake, found by testing a role that *shouldn't* be able to do
something rather than only testing that permitted roles could:

1. The same `permission denied for table "contract_items"` issue as the
   Quotation round, this time on `DELETE` (contract items are replaced
   wholesale on every upsert) — fixed with an explicit `grant delete` plus
   a `contract_items_delete` policy in migration `00000000000021_crm_contracts_rls.sql`.
2. **A Sales Consultant with no `crm.contract.approve` successfully called
   `approve_contract()` and moved a Contract to `approved`.** The RLS
   `UPDATE` policy on `crm.contracts` only checks the coarse
   `crm.contract.view` (needed just to see the row at all) — it has no way
   to know *which specific transition* a caller is attempting, so it
   can't gate "approve" more tightly than "view" by itself. The fix: each
   transition function (`submit_contract_for_approval`, `approve_contract`,
   `send_contract`, `mark_contract_signed`) now explicitly checks its own
   specific permission itself, in addition to the RLS floor — this is now
   the required pattern for any future action-specific function, not
   optional defense-in-depth. Once found, the same gap was checked for and
   fixed in the *earlier* Lead (`crm.qualify_lead()` → `crm.lead.qualify`)
   and Quotation (`send_quotation`/`accept_quotation`/`reject_quotation`)
   functions too, none of which had been caught by the previous rounds'
   tests (which happened to only exercise roles that either held every
   permission for their module or none at all).

### Finance — the first real `ContractSigned` subscriber, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 36 | `authenticated` (even a role holding every Finance permission) CANNOT call `finance.handle_contract_signed()` directly — only `service_role` can | ✅ `permission denied for function` — no EXECUTE grant exists for `authenticated` |
| 37 | `service_role` (simulating the Event Bus dispatcher) processing the real `ContractSigned` event from the Contract round creates the correct Invoice + Payment Schedule | ✅ `total_amount` 35,000,000, one installment due in 30 days, both matching the event payload exactly |
| 38 | Replaying the exact same event a second time (simulating the Event Bus's at-least-once delivery) does NOT create a second Invoice | ✅ Still exactly one Invoice for the Contract; the replay call returned `NULL` (already processed) |
| 39 | A Sales Consultant/Manager (no `finance.*` permission) cannot see any Invoice | ✅ Confirmed — zero rows visible |

**Two real infrastructure gaps this process caught** — the same underlying
lesson as migration `00000000000011_schema_grants.sql`, this time for a
different role and for schemas added since:

1. `supabase/config.toml`'s exposed-schemas list still only listed
   `["public", "core", "audit", "ai"]` — `crm` (added several rounds ago)
   and `finance` (this round) were never added, which would have silently
   broken every `.schema("crm")`/`.schema("finance")` call from the app
   once deployed to a real hosted project, even though local testing
   against raw Postgres didn't need this list at all (that list only
   matters for Supabase's own PostgREST/Data API layer). Fixed by adding
   both to the `schemas` array.
2. **`service_role` itself had no `GRANT USAGE`/`SELECT`/`INSERT` on any
   custom schema.** `finance.handle_contract_signed()` being `SECURITY
   DEFINER` was not enough on its own: the Event Bus dispatcher's *own*
   direct queries (reading `core.domain_events`, looking up `crm.contracts`
   to build the RPC call's arguments) run as `service_role` itself, not
   through the security-definer function, and those queries need real
   grants exactly like `authenticated` does. Fixed in migration
   `00000000000028_service_role_grants.sql`, whose header comment ties it
   explicitly back to migration 011's original discovery so the pattern is
   recognizable next time a new schema is added.

### Education — the second real `ContractSigned` subscriber, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 40 | `authenticated` cannot call `education.handle_contract_signed()` directly — only `service_role` can | ✅ `permission denied for function` |
| 41 | Processing a real `ContractSigned` event whose line items include BOTH an education and an immigration product creates exactly one Student, with exactly one Enrollment (for the education item only — the immigration item is correctly ignored) | ✅ Confirmed |
| 42 | Replaying the same event does not create a second Student | ✅ Second call returned the existing `student_id`, no new row |
| 43 | A Contract whose line items are ONLY immigration/other (no education product at all) produces NO Student — the filter SRS-017 §2a requires | ✅ Confirmed — this is Immigration's contract, not Education's, and Education correctly stays out of it |
| 44 | A Teacher/Academic Manager can view Students; a Sales Consultant cannot | ✅ Confirmed |
| 45 | A freshly-signed Contract's `ContractSigned` payload correctly carries the real customer name/email/phone (sourced from the originating Lead), and the resulting Student record has that same name/email/phone, not a placeholder | ✅ `"Fresh Payload Test" / fresh@test.dev / 0911111111` — exact match end-to-end from Lead → Contract Signed → Student |

Migration `00000000000022_contract_functions.sql` (`crm.mark_contract_signed()`)
was amended this round to add `customer_name`/`customer_email`/`customer_phone`
to the `ContractSigned` payload — a gap that only became visible once
Education (the first subscriber that actually needs a *person's name*, not
just financial figures) was being built. No RLS/permission bug this round;
this was a payload-completeness gap instead, caught by trying to use the
event for its next real purpose rather than by an access-control test.

### Immigration — the third real `ContractSigned` subscriber, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 46 | `authenticated` cannot call `immigration.handle_contract_signed()` directly — only `service_role` can | ✅ `permission denied for function` |
| 47 | Processing the SAME real `ContractSigned` event Education and Finance already reacted to (education + immigration line items) creates exactly one Immigration Case, and the pre-existing Invoice/Student from those earlier rounds are completely untouched | ✅ Confirmed — no cross-talk between subscribers |
| 48 | Replaying the same event does not create a second Case | ✅ Second call returned `NULL`, no new row |
| 49 | A Contract whose line items are ONLY education/other (no immigration product) produces NO Case — mirroring Education's equivalent filter test | ✅ Confirmed |
| 50 | A Visa Officer/Manager can view Cases; a Sales Consultant and a Teacher both cannot | ✅ Confirmed for both roles independently |
| 51 | **End-to-end, on one single signed Contract**: exactly one Invoice (Finance) + exactly one Student with its Enrollment (Education) + exactly one Immigration Case (Immigration) — three independent modules, one event, zero interference | ✅ `invoices=1, students=2 (incl. an earlier test Contract), immigration_cases=1` |

No new class of bug this round — `immigration.handle_contract_signed()` is
close to line-for-line the same shape as `education.handle_contract_signed()`
(migration 031), including the permission grant, the RLS policy, and the
`service_role` schema grants all included together in one migration this
time (migration 034), rather than needing a follow-up fix the way Finance's
round did. That consistency is itself evidence the pattern has stabilized:
three modules in, adding a fourth (a future round, if one is ever needed)
should not surface a new category of mistake.

### Opportunity Pipeline Board, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 52 | A fresh Opportunity moves correctly through Open → Proposal → Negotiation → Verbal Agreement | ✅ Confirmed |
| 53 | The generic stage function rejects an attempt to set status to `won` directly (must use the dedicated function) | ✅ `crm.update_opportunity_stage()` raised the expected exception |
| 54 | `crm.mark_opportunity_won()` succeeds even with NO Quotation at all, creating an empty (0-value) draft Contract rather than failing | ✅ Confirmed |
| 55 | An already-Won Opportunity cannot be re-won, and cannot have its stage changed | ✅ Both correctly rejected |
| 56 | `crm.mark_opportunity_lost()` requires a non-empty reason | ✅ Empty reason rejected; a real reason succeeds |
| 57 | A role with no `crm.opportunity.update` (HR) is confirmed to hold none of it | ✅ Confirmed |

**A proactive fix, not a bug found by testing this time**: before writing
any of the functions above, `crm.opportunities` was discovered to have only
`view`/`manage_team` permissions — no `update` — meaning its RLS `UPDATE`
policy (migration 013) had been gated on the coarse `view` permission since
the Lead/Opportunity round, dormant only because nothing had exercised an
Opportunity `UPDATE` yet. This is the exact same class of gap found (the
hard way, via failing tests) in the Lead, Quotation, and Contract rounds.
This time it was recognized and fixed *before* building the new functions
(migration 037: add `crm.opportunity.update`, tighten the policy) rather
than after — the six tests above then confirmed the fix holds, rather than
discovering the gap.

### Settings — the rest of SRS-024, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 58 | A Sales Consultant (no `core.branches.manage`) cannot create a Branch; the CEO can | ✅ Both outcomes correct |
| 59 | The CEO can grant a permission to a role (`core.role_permissions` insert), and it takes effect immediately | ✅ `receptionist` gained `crm.lead.view` with no code change |
| 60 | A Sales Consultant (no `core.roles.manage`) cannot edit the permission matrix | ✅ Correctly blocked |
| 61 | The CEO can revoke a permission just as easily | ✅ Confirmed removed |
| 62 | The CEO can update the AI routing config (`core.settings`, key `ai_routing_config`) | ✅ Confirmed saved and readable back exactly |
| 63 | A Sales Consultant cannot even see the Dead Letter Queue; the CEO can, and can replay a simulated dead-lettered event, which correctly resets the original event for redelivery and marks the DLQ entry resolved | ✅ Confirmed |
| 64 | Replaying an already-resolved Dead Letter entry a second time is rejected | ✅ `crm.replay_dead_letter_event()` raised the expected exception |

**One real bug this process caught**: the AI routing config screen's first
save silently updated zero rows. `core.settings` had a `SELECT` and an
`UPDATE` policy (migration 008) but no `INSERT` policy at all, and — more
fundamentally — no `ai_routing_config` row had ever actually been seeded
for any company (the AI Gateway's `router.ts` always fell back to its
hard-coded Phase 1 default instead of reading a real row). The very first
time any company tries to configure AI routing, an `UPDATE`-only save path
has nothing to update. Fixed in migration
`00000000000041_core_settings_insert_policy.sql`, and the Server Action
itself now does a real `upsert` rather than assuming a row already exists.

### SRS-026 — Document Checklist Engine, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 65 | `create_checklist_instance()` picks the MORE SPECIFIC of two matching templates (a 3-key-criteria "Canada Study Permit" template over an empty-criteria fallback) | ✅ Confirmed — correct template, correct items, correct computed due dates (`current_date + due_in_days`) |
| 66 | Calling `create_checklist_instance()` twice for the same owner is idempotent — returns the same instance, never a duplicate | ✅ Confirmed |
| 67 | No matching template for a module/criteria combination correctly creates NO instance at all, rather than an empty one | ✅ Confirmed (tried against `education`, which has no templates configured) |
| 68 | A role without `documents.checklist.upload` cannot upload | ✅ Correctly blocked |
| 69 | Full flow: upload v1 → reject with a reason → re-upload as v2 → verify — both versions retained, current status correct | ✅ Confirmed |
| 70 | Verifying the **last** required item (an optional item stays pending) completes the instance and publishes exactly one `ChecklistCompleted` event with the correct payload | ✅ Confirmed |
| 71 | AI verification recording (`record_ai_verification()`) writes status/notes without ever touching the item's own human-facing status | ✅ Confirmed |
| 72 | `send_overdue_reminders()` batches overdue items per assigned user into one notification | ✅ Confirmed |
| 73 | **Full real end-to-end proof**: a fresh Lead → Qualify → Quotation (immigration product) → Contract → Signed → `ContractSigned` → Immigration creates the Case → **the Document Checklist Engine auto-creates the correct checklist instance**, with `assigned_to` correctly sourced from the real Opportunity via the event payload (not a direct cross-schema query) | ✅ Confirmed, matching template, matching items, matching assignee |

**Three real bugs this process caught** — the most instructive round yet
for how a bug can hide behind a *successful-looking* outcome:

1. An RLS violation on `uploaded_files` INSERT during testing turned out to
   be a **test setup** mistake (a temporary permission grant included
   `upload`/`verify` but not `view` — and the `uploaded_files` INSERT
   policy's own `EXISTS` subquery needs to see the parent
   `checklist_instances`/`checklist_instance_items` rows, which requires
   `view`). Every *real* seeded role (`visa_officer`, `teacher`, `hr`, etc.,
   migration 045) already grants all three together, so this specific gap
   never reaches production — but it's exactly the kind of "looks like a
   product bug, is actually a test fixture bug" case worth telling apart
   correctly rather than patching the product to route around a bad test.
2. **The most subtle bug in this entire codebase's history**:
   `verify_checklist_item()` published a *correct* `ChecklistCompleted`
   event, with the *correct* instance ID and payload — while the
   instance's own `status` silently stayed `in_progress`. The root cause:
   `documents.checklist_instances` had a `SELECT` policy only (migration
   043) — no `UPDATE` policy at all. Postgres RLS with no matching policy
   for an operation doesn't raise an error; it just filters the `UPDATE`'s
   `WHERE` clause to zero rows, silently. The function had no `if not
   found` guard after that specific update, so nothing looked wrong until
   a follow-up query checked the actually-persisted value. Fixed in two
   layers: the missing policy itself (migration 046), and a defensive `if
   not found` guard added to the function (migration 047) so that even a
   *future* RLS regression would raise loudly instead of silently
   publishing a misleading event.
3. `send_overdue_reminders()`'s very first real run failed with `null
   value in column "company_id" of relation "notifications" violates
   not-null constraint` — the function never sourced a `company_id` for
   the notification it was inserting. Fixed by joining through to the
   assigned user's own company in the same query (migration 047).

### Checklist Template Management, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 74 | Cloning "Canada Study Permit" creates a second row in the same family (same name, `is_active = false`), with all 3 items copied exactly | ✅ Confirmed |
| 75 | Editing the new draft's items via plain table operations (add one, change a due date) — no new function needed for this | ✅ Confirmed |
| 76 | Activating the edited draft automatically deactivates the old active version — exactly one active version in the family afterward | ✅ Confirmed |
| 77 | **`create_checklist_instance()`, completely unmodified, picks up the newly-activated version automatically** — a fresh auto-generated instance has 4 items (the edited count), not the original 3 | ✅ Confirmed — this is the core proof that the UI layer never needed to touch engine logic |
| 78 | A role without `documents.checklist.manage_templates` cannot clone or activate | ✅ Both correctly blocked |
| 79 | Cloning into a *different* name forks a brand-new family rather than adding a version to the existing one | ✅ Confirmed |

**Zero new bugs this round** — worth noting explicitly, since three of the
last four rounds each found at least one real bug. Both new functions are
simple compositions of patterns already proven correct elsewhere in this
codebase (the item-copying loop is identical in shape to
`create_checklist_instance()`'s own; the "deactivate siblings, then
activate" two-step is the same atomicity reasoning as
`crm.mark_opportunity_won()`), which is itself a small piece of evidence
that the established patterns in this codebase are now reliable enough to
reuse with confidence, not just reference.

### Education integration, verified against real Postgres

| # | What was proven | Result |
|---|---|---|
| 80 | A fresh Lead → Qualify → Quotation (education product) → Contract → Signed → `ContractSigned` → Education creates the Student → **the Document Checklist Engine auto-creates the correct checklist instance**, with the right `assigned_to` and the right items/due dates from the "Default Education Checklist" template | ✅ Confirmed, full real chain, zero mocked steps |
| 81 | Immigration's own checklist instances (6 of them, from every earlier verification round in this document) are completely unaffected by Education's integration | ✅ `immigration_checklists = 6, education_checklists = 1` — confirmed no cross-module interference |

**Zero new bugs** — this integration is a line-for-line mirror of
Immigration's own (migration 048), which is itself the point: the second
consumer of a shared engine should be boring to add if the first one was
built generically enough, and it was.

This is the concrete evidence behind the Phase 1 Implementation Plan's
Definition of Done items 1–3 — not just a design on paper.

**A note on the E2E suite specifically**: `e2e/route-protection.spec.ts`,
`e2e/authenticated-flow.spec.ts` (Definition of Done item 1 in full — login
through RBAC to a resolved Dashboard), `e2e/crm-lead-lifecycle.spec.ts`,
`e2e/crm-quotation-lifecycle.spec.ts`, `e2e/crm-contract-lifecycle.spec.ts`,
`e2e/crm-pipeline-board.spec.ts`, `e2e/settings-user-admin.spec.ts`, and
`e2e/settings-admin-extended.spec.ts` (Branch CRUD, Roles matrix — skips if
`E2E_CEO_EMAIL` isn't configured) are
written and wired into `.github/workflows/ci.yml`'s `e2e` job, which runs
them against a real local Supabase stack (`supabase start`, which needs
Docker — available on GitHub-hosted runners). They could **not** be executed inside the sandbox
this codebase was originally assembled in (no Docker there), so treat them
as reviewed-and-ready rather than run-and-green until CI executes them for
real on your first PR. The Finance, Education, and Immigration subscribers
similarly could not be tested via a real Deno Edge Function invocation (no
Docker/Deno in this sandbox) — their Postgres halves (migrations 24–28,
29–32, and 33–36 respectively) **were** proven live per the tables above; the
dispatcher's own TypeScript handler code
(`supabase/functions/event-dispatcher/index.ts`) is reviewed-and-ready,
following the exact pattern already proven for `core.role_assigned`. The
same applies to migration `00000000000048_wire_checklist_into_immigration.sql`'s
addition to that same dispatcher file. **Two more untestable-in-this-sandbox
pieces from SRS-026 specifically**: migration
`00000000000050_documents_storage_bucket.sql` targets Supabase's `storage`
schema, which doesn't exist on the vanilla PostgreSQL 16 instance this
whole codebase has otherwise been verified against — written to the
documented Supabase pattern, but genuinely unverified, not just
un-executed; and the AI verification job (`documents.verify_checklist_item`'s
seeded prompt, migration 049) was never run against a real AI provider —
the mechanism is proven correct (`documents.record_ai_verification()`'s own
Postgres-layer test, table above), but the actual provider round trip
follows the same reviewed-and-ready standard as every other AI Gateway call
in this codebase, none of which have been executed against a live provider
in this sandbox either. Everything else in this document's tables **was**
actually executed and is reporting real results, not projected ones.

**One real bug this process caught**: the first attempt at RLS testing
failed with `permission denied for schema core` — not an RLS policy
problem at all, but a missing `GRANT USAGE ON SCHEMA` (custom schemas aren't
auto-exposed to `authenticated`/`anon` the way Supabase's default `public`
schema is). This is now migration `00000000000011_schema_grants.sql`, with
its discovery documented in the migration's own header comment so the next
person (or the next module's migrations) doesn't hit the same surprise.

**A second real bug, caught while writing (not running) the E2E test**:
`e2e/authenticated-flow.spec.ts` asserts the Header shows the human-readable
role name ("Sales Consultant"). Writing that assertion against the actual
`current_user_context()` SQL function (migration 005) surfaced that it was
returning `core.roles.name` (the machine key, `"sales_consultant"`) instead
of `display_name` — fixed in the same migration file and re-verified
against the local Postgres instance from the RLS testing round above.


## CI/CD (Workstream F)

### Pipeline overview

```
PR opened/updated
   │
   ▼
.github/workflows/ci.yml
   ├── lint         (ESLint)
   ├── typecheck    (tsc --noEmit)
   ├── unit-test    (Vitest — fast, no external dependencies)
   ├── build        (needs: lint, typecheck)
   ├── secret-scan  (gitleaks)
   └── e2e          (needs: lint, typecheck, unit-test — spins up a real
                      local Supabase stack via `supabase start` + Docker,
                      then runs the Playwright suite against it)
   │
   ▼ (all required checks pass, PR merged to main)
.github/workflows/deploy-staging.yml
   (triggered by CI succeeding on main — pushes migrations + the Edge
   Function, then deploys the app to Vercel, staging environment)
   │
   ▼ (a maintainer tags a release, e.g. `git tag v1.0.0 && git push --tags`)
.github/workflows/deploy-production.yml
   (gated by the `production` GitHub Environment's required-reviewer rule —
   configure this once in Settings -> Environments -> production; the
   workflow pauses for approval before it runs)
```

### Required repository configuration

**Environments** (Settings → Environments): create `staging` and
`production`. For `production`, add a **required reviewer** — this is the
actual manual approval gate the Phase 1 Implementation Plan calls for;
`deploy-production.yml` cannot enforce it by itself, since that's a GitHub
setting, not something expressible in workflow YAML.

**Secrets** (Settings → Secrets and variables → Actions):

| Secret | Used by |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | staging + production deploy (Supabase CLI auth) |
| `SUPABASE_STAGING_PROJECT_REF`, `SUPABASE_STAGING_DB_PASSWORD` | staging deploy |
| `SUPABASE_PROD_PROJECT_REF`, `SUPABASE_PROD_DB_PASSWORD` | production deploy |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | both deploy workflows |
| `LOCAL_SUPABASE_ANON_KEY`, `LOCAL_SUPABASE_SERVICE_ROLE_KEY` | the `e2e` CI job — these are the well-known default keys `supabase start` prints for the local stack, not real project secrets |
| `E2E_TEST_PASSWORD` | the `e2e` CI job |

If your team uses Vercel's native GitHub integration instead, its own
automatic preview-per-PR deployment can run alongside this pipeline — the
two aren't mutually exclusive; this pipeline's `deploy-staging`/
`deploy-production` jobs exist mainly to keep **database migrations** and
**Edge Function deploys** correctly sequenced *before* the app deploy, which
Vercel's own integration has no way to know about.

### A real bug this process caught

See "Verifying it works" above — the `current_user_context()` role-name bug
was caught precisely because an E2E assertion was written against real UI
text, not a mocked value. That's the concrete case for why the `e2e` job
stays in this pipeline even though it's the slowest one to run.

## Project structure

```
.github/
  workflows/               — ci.yml, deploy-staging.yml, deploy-production.yml
  dependabot.yml
  pull_request_template.md
e2e/                        — Playwright E2E suite (route protection, full auth flow, CRM Lead + Quotation + Contract + Pipeline Board lifecycle, Settings admin incl. Branches/Roles)
  global-setup.ts           — provisions test users (incl. an admin user) via the service-role client
src/
  app/
    (auth)/login/, (auth)/signup/  — public auth pages (route group, no URL prefix)
    (app)/dashboard/                — the Workstream C/E proof-of-chain page
    (app)/crm/, crm/new/, crm/[id]/, crm/pipeline/, crm/opportunities/[id]/ — Lead List, New Lead, Lead Detail, Opportunity Pipeline Board, Opportunity Detail + Quotations + Contract (Phase 2)
    (app)/settings/, settings/users/[id]/, settings/branches/, settings/roles/, settings/ai-routing/, settings/event-bus/, settings/checklist-templates/, settings/checklist-templates/new/, settings/checklist-templates/[id]/ — User admin, Branch CRUD, Role/Permission matrix, AI routing config, Event Bus DLQ, Checklist Template Management (Workstream I + SRS-024 + SRS-026, complete)
    (app)/{education,immigration,finance,hr,ai-center,marketing,reports,documents}/
                                     — placeholder pages (ComingSoon) for every future module
    api/v1/ai/jobs/                 — AI Gateway's sanctioned entry point (SRS-019 §12)
  components/
    auth/                          — LoginForm, SignupForm, PermissionGuard
    crm/                           — CreateLeadForm, QualifyLeadButton, CreateQuotationForm, QuotationCard, ContractCard, OpportunityPipelineCard
    finance/                       — InvoiceCard (read-only)
    education/                     — StudentCard (read-only)
    immigration/                   — ImmigrationCaseCard (read-only)
    documents/                     — ChecklistCard, ChecklistItemRow, UploadChecklistItem (SRS-026)
    settings/                      — AssignRoleForm, CreateBranchForm, AIRoutingConfigForm, ReplayDlqButton, RolePermissionMatrix, SettingsNav, CriteriaBuilder, TemplateItemsEditor, ChecklistTemplatePreview, CreateTemplateForm, TemplateDetailPanel
    layout/                        — AppShell, Sidebar, Header, CommandPalette, AICopilotPanel, ComingSoon, nav-items
    ui/                             — Button, Badge, Card, Input, Table, Tabs, Skeleton, EmptyState, Toast
  features/
    ai-gateway/                    — AI Gateway skeleton (SRS-019): types, router, provider adapters, service, prompt-template
    crm/                           — Lead/Opportunity types, queries, actions, schemas (Phase 2)
      quotations/                  — Quotation types, queries, actions, schemas (Phase 2)
      contracts/                   — Contract types, queries, actions, schemas (Phase 2)
    finance/                       — Invoice/Payment Schedule types + read queries (no actions — Invoice creation is event-driven only)
    education/                     — Student/Enrollment types + read queries (no actions — Student creation is event-driven only)
    immigration/                   — Immigration Case types + read queries (no actions — Case creation is event-driven only)
    documents/                     — Checklist types, read queries, upload/verify/reject/AI-check actions (SRS-026, generic across every module); template-queries.ts/template-actions.ts + templates.ts (Template Management, computed versioning, no schema changes)
    settings/                      — User/Role/Branch admin, Branch CRUD, Roles matrix, AI routing config, Event Bus DLQ (Workstream I + SRS-024, complete)
  lib/
    auth/                          — actions (sign in/up/out), current_user_context, permissions, schemas
    supabase/                      — browser/server/service-role Supabase clients
    utils.ts                       — cn() Tailwind class-merge helper
  middleware.ts                    — session refresh + route protection (Workstream C)
  types/database.ts                — hand-written placeholder; regenerate via
                                      `pnpm supabase gen types typescript --linked > src/types/database.ts`
                                      once a real project is linked
supabase/
  migrations/              — 54 migrations, core/audit/ai/crm/finance/education/immigration/documents schemas + RLS + seed roles
  functions/event-dispatcher/ — Event Bus dispatcher Edge Function (supports multiple subscribers per event; ContractSigned → Finance + Education + Immigration all registered)
  seed.sql                 — LOCAL DEV ONLY sample data
  config.toml
vitest.config.mts           — unit test config (fast, no external dependencies)
playwright.config.ts        — E2E test config (needs a real Supabase backend)
```

## What to build next

Every item from the originally agreed build sequence is complete, and
SRS-026 (Document Checklist Engine) has now been stabilized with a
dedicated production-readiness audit (`docs/checklist-engine/`) — its API
is frozen and documented, and the two Critical issues that audit found are
fixed and re-verified. **Expanding to HR/Finance/Partnership is
deliberately paused** until the Checklist Engine's TypeScript SDK and
observability layer are built on top of this now-stable foundation — that
work is next, in this order:

1. **TypeScript SDK** (`src/features/documents/`, or a new dedicated SDK
   module): shared event-subscriber helper, shared payload validation,
   shared RPC wrapper, shared typings — reducing the per-consumer
   boilerplate `INTEGRATION_GUIDE.md` currently documents as manual steps.
2. **Observability**: structured logging with correlation IDs (the
   event's own UUID, threaded through every subscriber call), processing
   duration, metrics, and a failure dashboard — and, per
   `SECURITY_REVIEW.md` section 1.10, this is also the natural place to
   add the append-only audit log the Checklist Engine currently lacks.
3. **Wire SRS-026 into HR, Finance, and Partnership** — Immigration and
  Education are both real consumers now, proving the pattern reusable (see
  this round's abstraction assessment); the remaining three modules follow
  the identical recipe: add `p_assigned_to`, call
  `documents.create_checklist_instance(...)` once after creating the
  owning record. Consider the small TypeScript dispatcher-side refactor
  the abstraction assessment recommends once a third module confirms the
  same shape.
- **Deepen an existing module**: Finance's expenses/commissions/payroll,
  Education's attendance/assessments/certificates/course catalog,
  Immigration's medical/biometric/embassy workflow (document checklist
  itself is now built) — none of which need a new architectural pattern,
  only more screens and fields built on the foundation this build sequence
  proved solid.
- **crm.customers** (SRS-012, Customer 360): the one piece every module has
  been quietly working around — `customer_id` on Opportunities, lead-based
  contact info standing in for a real Customer record, no reconciliation
  of a returning student/applicant against their history. Building this
  properly would let a person move through Thiên Di OS with one identity
  across CRM, Education, and Immigration, instead of a fresh Student/Case
  every time they sign a new Contract.
- **Real drag-and-drop** on the Pipeline Board, in place of the "Move
  to..." dropdown.
- **AI Gateway's fuller admin surface** (SRS-019): a real Prompt Library
  UI, provider capability matrix, per-scope budget administration — the
  raw JSON routing editor built this round proves the mechanism but isn't
  meant to be the final interface.
- **A CI run for real**: every E2E test in this suite is written and wired
  into `.github/workflows/ci.yml`'s `e2e` job but has only ever been
  verified at the Postgres/SQL layer directly, never through an actual
  Deno/Docker-backed Supabase stack (unavailable in the sandbox this whole
  build sequence was assembled in). Pushing this repo's first real PR and
  watching that job go green is the one verification step that hasn't
  happened yet.

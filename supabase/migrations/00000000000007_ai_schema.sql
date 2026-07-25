-- ============================================================================
-- Migration 007: ai schema — AI Gateway skeleton tables
-- Refs: SRS-019 (AI Center & AI Gateway), Phase 1 Implementation Plan
-- Workstream G. Owned EXCLUSIVELY by the AI Gateway (SYSTEM_ARCHITECTURE.md
-- §6.1) — no other module/schema is granted write access to these tables.
-- ============================================================================

create schema if not exists ai;

-- ----------------------------------------------------------------------------
-- ai.ai_agents — named personas per SRS-003 "AI Users" (AI Sales, AI Visa, ...)
-- ----------------------------------------------------------------------------
create table ai.ai_agents (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,   -- e.g. 'ai_sales', 'ai_visa' — matches SRS-003 exactly
  display_name      text not null,
  allowed_actions   jsonb not null default '[]'::jsonb,  -- SRS-019 §8 permission allow-list
  default_provider  text not null default 'anthropic',

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- ai.ai_prompts — versioned prompt library, SRS-019 §9
-- ----------------------------------------------------------------------------
create table ai.ai_prompts (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  version      int not null,
  status       text not null default 'draft' check (status in ('draft', 'active', 'deprecated')),
  content      text not null,

  created_at   timestamptz not null default now(),
  created_by   uuid references core.users(id),

  unique (name, version)
);

-- Only one Active version per prompt name — enforced with a partial unique index.
create unique index idx_ai_prompts_one_active
  on ai.ai_prompts (name)
  where status = 'active';

-- ----------------------------------------------------------------------------
-- ai.ai_jobs — one row per discrete unit of AI work, SRS-019 §4, §12
-- ----------------------------------------------------------------------------
create table ai.ai_jobs (
  id               uuid primary key default gen_random_uuid(),
  feature_name     text not null,               -- e.g. 'core.test_echo' (Phase 1), 'crm.lead_scoring' (Phase 2)
  agent_id         uuid references ai.ai_agents(id),
  requested_by     uuid references core.users(id),
  company_id       uuid references core.companies(id),

  status           text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  input            jsonb not null,
  output           jsonb,
  error_message    text,

  provider         text,     -- actually-used provider, resolved by routing (SRS-019 §5)
  model            text,
  prompt_name      text,
  prompt_version   int,

  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  completed_at     timestamptz
);

create index idx_ai_jobs_status on ai.ai_jobs (status);
create index idx_ai_jobs_requested_by on ai.ai_jobs (requested_by);
create index idx_ai_jobs_company on ai.ai_jobs (company_id);

-- ----------------------------------------------------------------------------
-- ai.ai_logs — full attribution per job, SRS-019 §11
-- ----------------------------------------------------------------------------
create table ai.ai_logs (
  id             uuid primary key default gen_random_uuid(),
  job_id         uuid not null references ai.ai_jobs(id),
  input_tokens   int,
  output_tokens  int,
  cost_usd       numeric(10, 4),
  latency_ms     int,
  success        boolean not null,
  error_message  text,

  created_at     timestamptz not null default now()
);

create index idx_ai_logs_job_id on ai.ai_logs (job_id);

-- ----------------------------------------------------------------------------
-- ai.ai_memory — scoped, never cross-tenant, SRS-019 §10
-- ----------------------------------------------------------------------------
create table ai.ai_memory (
  id           uuid primary key default gen_random_uuid(),
  scope_type   text not null check (scope_type in ('user_session', 'business_record', 'agent_record')),
  scope_id     uuid not null,
  agent_id     uuid references ai.ai_agents(id),
  company_id   uuid not null references core.companies(id),  -- Layer 1 isolation applies to memory too
  content      jsonb not null,
  expires_at   timestamptz,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index idx_ai_memory_scope on ai.ai_memory (scope_type, scope_id);
create index idx_ai_memory_company on ai.ai_memory (company_id);

-- ----------------------------------------------------------------------------
-- ai.ai_usage — cost/budget attribution, SRS-019 §7
-- ----------------------------------------------------------------------------
create table ai.ai_usage (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references ai.ai_jobs(id),
  company_id   uuid references core.companies(id),
  branch_id    uuid references core.branches(id),
  module       text not null,   -- e.g. 'core' (Phase 1), 'crm' (Phase 2)
  user_id      uuid references core.users(id),
  cost_usd     numeric(10, 4) not null default 0,
  tokens_used  int not null default 0,

  created_at   timestamptz not null default now()
);

create index idx_ai_usage_company on ai.ai_usage (company_id, created_at);
create index idx_ai_usage_module on ai.ai_usage (module, created_at);

comment on schema ai is
  'Owned exclusively by the AI Gateway (SRS-019). No feature module writes '
  'to these tables directly — they submit a job via the Gateway''s own API '
  '(POST /api/v1/ai/jobs) and the Gateway writes its own bookkeeping here.';

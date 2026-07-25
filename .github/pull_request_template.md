## What does this PR do?



## Which SRS / Roadmap phase does this belong to?



## Checklist (CODING_STANDARDS.md §10)

- [ ] Follows RBAC (SRS-003) and the canonical RLS strategy (PROJECT_DOCUMENTATION.md §9)
- [ ] No module writes to another module's owned tables — cross-module effects go through the Event Bus (PROJECT_DOCUMENTATION.md §6, §8) only
- [ ] Any new domain event is added to the Event Catalog (PROJECT_DOCUMENTATION.md §8.2) before being used
- [ ] New/changed logic has unit tests (`pnpm test`) and, if it touches an authenticated flow, E2E coverage (`pnpm test:e2e`)
- [ ] `pnpm lint`, `pnpm typecheck`, and `pnpm build` all pass locally
- [ ] No secrets committed (checked by CI's `secret-scan` job, but check locally too)
- [ ] Docs updated if this changes an SRS-documented behavior (or a note added to `SRS_AMENDMENTS_LOG.md`)

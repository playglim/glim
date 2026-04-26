# Glim OSS Scaffolding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Add the open-source paperwork that makes Glim publishable: LICENSE (MIT), CHANGELOG, CODE_OF_CONDUCT, README, CONTRIBUTING, GitHub issue/PR templates, a CI workflow that runs lint+typecheck+tests against a real Postgres+MinIO, and three short technical docs (architecture, data model, AI providers) under `docs/`.

**Architecture:** Pure documentation + CI YAML. No code changes to packages. Per project preference, all docs are deliberately lean — no manifestos, no preemptive rule lists, no public roadmap.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (section "Open source scaffolding").

---

## Pre-flight notes

- The user works directly on `main`. No worktree.
- No emoji anywhere (per project memory). No public ROADMAP.md (per spec).
- The README's screenshot/GIF is a placeholder reference for now — actual asset capture happens manually before public announcement.

---

## Task 1: Root-level OSS files (LICENSE, README, CONTRIBUTING, CODE_OF_CONDUCT, CHANGELOG)

**Files:**
- Create: `LICENSE`
- Create: `README.md`
- Create: `CONTRIBUTING.md`
- Create: `CODE_OF_CONDUCT.md`
- Create: `CHANGELOG.md`

- [ ] **Step 1: Pre-flight**

```bash
git status --short
git log -1 --oneline
```

Expected: clean tree.

- [ ] **Step 2: LICENSE (MIT)**

Standard MIT text. Year 2026, copyright holder line uses "the Glim contributors" so individual contributor lines don't need to be added/removed over time.

- [ ] **Step 3: README.md**

Structure (kept short — no manifesto):
1. Project name + 1-line tagline
2. Placeholder for screenshot/GIF (markdown image link to `docs/screenshot.png` which doesn't exist yet)
3. "What is Glim?" — one short paragraph
4. "Quickstart" — clone + docker-compose
5. "What makes Glim different?" — 4 bullets
6. Tech stack table
7. "Project status" — early development, see issues
8. License line

- [ ] **Step 4: CONTRIBUTING.md**

Five short sections per the spec: bug, feature, code, where to start, communication. No code-style mandates, no PR sign-off requirements.

- [ ] **Step 5: CODE_OF_CONDUCT.md**

Standard Contributor Covenant 2.1, single-file. Adoption line points contact at GitHub Issues (no email until the project formally has a contact address).

- [ ] **Step 6: CHANGELOG.md**

Empty Keep-a-Changelog skeleton with one entry: "0.0.1 (unreleased) — initial open-source structure".

- [ ] **Step 7: Commit all five together**

```bash
git add LICENSE README.md CONTRIBUTING.md CODE_OF_CONDUCT.md CHANGELOG.md
git commit -m "docs: add OSS root files (LICENSE, README, CONTRIBUTING, CoC, CHANGELOG)"
```

ONE commit only.

---

## Task 2: GitHub templates + CI workflow

**Files:**
- Create: `.github/ISSUE_TEMPLATE/bug_report.yml`
- Create: `.github/ISSUE_TEMPLATE/feature_request.yml`
- Create: `.github/PULL_REQUEST_TEMPLATE.md`
- Create: `.github/workflows/ci.yml`
- Create: `.github/FUNDING.yml`

- [ ] **Step 1: Issue templates (YAML form-style)**

Bug report: title, environment, steps to reproduce, expected vs actual.
Feature request: title, problem, proposed solution, alternatives considered.

Both kept short. No "have you searched for duplicates" check (annoying boilerplate per the spec's anti-rule preference).

- [ ] **Step 2: PR template**

Short. What changed, why, how tested, screenshots if UI.

- [ ] **Step 3: CI workflow**

Triggers: push to main, pull_request. One job: ubuntu-latest, sets up pnpm + node, brings up postgres + minio as services, runs prisma migrate deploy, then `pnpm build` + `pnpm test`.

- [ ] **Step 4: FUNDING.yml**

Empty (no sponsorship configured yet). Placeholder file with all platforms commented out.

- [ ] **Step 5: Commit**

```bash
git add .github
git commit -m "ci: add GitHub issue/PR templates, CI workflow, FUNDING placeholder"
```

---

## Task 3: docs/ technical references

**Files:**
- Create: `docs/architecture.md`
- Create: `docs/data-model.md`
- Create: `docs/ai-providers.md`

Three short markdown files (each <100 lines) that act as entry points for new contributors. Existing detailed specs stay under `docs/superpowers/specs/`; these high-level docs link to them.

- [ ] **Step 1: docs/architecture.md**

Overview: monorepo packages + their responsibilities + dependency graph. Link to the design spec for deep context.

- [ ] **Step 2: docs/data-model.md**

Prisma schema overview + .glim bundle format. Link to the bundle spec.

- [ ] **Step 3: docs/ai-providers.md**

BYOK setup, supported providers, where credentials are stored (encrypted in DB, master key in `.env`).

- [ ] **Step 4: Commit**

```bash
git add docs/architecture.md docs/data-model.md docs/ai-providers.md
git commit -m "docs: add architecture, data-model, ai-providers reference docs"
```

---

## Task 4: Final verification

- [ ] **Step 1: Build + test still pass**

```bash
pnpm build
pnpm test
```

Expected: 6 packages build, 71 tests pass. (No code changed; this is a sanity check.)

- [ ] **Step 2: Verify all expected files exist**

```bash
ls LICENSE README.md CONTRIBUTING.md CODE_OF_CONDUCT.md CHANGELOG.md
ls .github/ISSUE_TEMPLATE/bug_report.yml .github/ISSUE_TEMPLATE/feature_request.yml \
   .github/PULL_REQUEST_TEMPLATE.md .github/workflows/ci.yml .github/FUNDING.yml
ls docs/architecture.md docs/data-model.md docs/ai-providers.md
```

Expected: every path exists.

- [ ] **Step 3: Lint the CI workflow YAML**

```bash
docker run --rm -v "$PWD/.github:/work" cytopia/yamllint /work/workflows/ci.yml || true
```

(Optional — yamllint failures are not blocking for MVP; just inspect the output.)

---

## Done criteria

1. LICENSE (MIT, 2026, "Glim contributors").
2. README, CONTRIBUTING, CODE_OF_CONDUCT, CHANGELOG present at repo root, all lean.
3. `.github/` has bug + feature issue templates, PR template, CI workflow, FUNDING placeholder.
4. `docs/architecture.md`, `docs/data-model.md`, `docs/ai-providers.md` present.
5. Build + tests still green.
6. All commits on `main`.
7. No emoji anywhere in the new content.
8. No public ROADMAP.md.

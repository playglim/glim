# Glim E2E Happy-Path Test Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** One Playwright end-to-end test that proves the full creator-to-player loop works: a level is set up via the API (so the test isn't fragile against editor UI changes), the player runtime opens at `?levelId=X`, simulates input, and verifies the win modal appears. This is a single SMOKE test, not a comprehensive E2E suite — the goal is "if this test passes, the core experience is intact."

**Architecture:** Playwright at the repo root (not in a package — it's a cross-package integration concern). Test fixture spins up a level via REST + collisions API, then drives a Chromium browser against the running player-web dev server. CI gets a second job that runs e2e against a docker-compose-managed stack.

**Tech Stack:** Playwright 1.x (Chromium only for MVP), TypeScript.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (section "Critical path of demonstration").

---

## Pre-flight notes

- The user works directly on `main`. No worktree.
- The Glim docker stack must be running. Server + player-web dev servers must be running for the test to drive them.
- Multiplayer ghost-mode is intentionally out of scope for this first E2E — it requires a second browser context and timing-sensitive sync. Add later if useful.

---

## Task 1: Pre-flight + add Playwright at repo root

**Files:**
- Modify: root `package.json` (add Playwright + script)
- Create: `playwright.config.ts` (root)

- [ ] **Step 1: Pre-flight**

```bash
git status --short
docker compose ps
git log -1 --oneline
```

Expected: clean tree, postgres+minio healthy.

- [ ] **Step 2: Install Playwright**

```bash
pnpm add -D -w @playwright/test
pnpm exec playwright install chromium
```

(`-w` installs at the workspace root rather than a specific package.)

- [ ] **Step 3: Add the Playwright config**

Create `playwright.config.ts` at the repo root:

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
```

- [ ] **Step 4: Add npm script**

In root `package.json`, add:

```json
"test:e2e": "playwright test"
```

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml playwright.config.ts
git commit -m "build: add Playwright for E2E tests"
```

ONE commit only.

---

## Task 2: Happy-path smoke test

**Files:**
- Create: `tests/e2e/happy-path.spec.ts`
- Create: `tests/e2e/test-helpers.ts`

- [ ] **Step 1: Helper for setting up a level via API**

```bash
mkdir -p tests/e2e
cat > tests/e2e/test-helpers.ts <<'TS_EOF'
const API_BASE = process.env.API_BASE ?? 'http://localhost:3001';

export async function createSmokeLevel(): Promise<string> {
  const res = await fetch(`${API_BASE}/api/levels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: `E2E Smoke ${Date.now()}` }),
  });
  if (!res.ok) throw new Error(`Level create failed: ${res.status}`);
  const level = await res.json();

  // Place spawn at (-200, 0) so the character has room to fall onto the floor
  await fetch(`${API_BASE}/api/levels/${level.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spawnX: -200, spawnY: 0 }),
  });

  // Wide WALL floor below spawn
  await fetch(`${API_BASE}/api/levels/${level.id}/collisions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'WALL',
      vertices: [[-300, 100], [400, 100], [400, 160], [-300, 160]],
    }),
  });

  // EXIT zone to the right at jumpable height
  await fetch(`${API_BASE}/api/levels/${level.id}/collisions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'EXIT',
      vertices: [[200, 50], [320, 50], [320, 100], [200, 100]],
    }),
  });

  return level.id;
}

export async function deleteLevel(id: string): Promise<void> {
  await fetch(`${API_BASE}/api/levels/${id}`, { method: 'DELETE' });
}
TS_EOF
```

- [ ] **Step 2: The happy-path test**

```bash
cat > tests/e2e/happy-path.spec.ts <<'TS_EOF'
import { test, expect } from '@playwright/test';
import { createSmokeLevel, deleteLevel } from './test-helpers';

test.describe('Glim happy path', () => {
  let levelId: string;

  test.beforeAll(async () => {
    levelId = await createSmokeLevel();
  });

  test.afterAll(async () => {
    if (levelId) await deleteLevel(levelId);
  });

  test('player loads, character can move and reach the EXIT', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

    await page.goto(`/?levelId=${levelId}`);

    // Wait for Phaser canvas to mount
    await page.waitForSelector('canvas', { timeout: 10_000 });

    // Wait for the message overlay to switch from 'Loading...' to the level name —
    // proves fetchLevel + tile preload completed and the scene's create() ran.
    await expect(page.locator('#message')).toContainText('E2E Smoke', { timeout: 10_000 });

    // Focus the canvas (Phaser captures keys via the document, so window-level
    // events work — just need to make sure the page has focus first).
    await page.locator('canvas').click();

    // Walk right, jump, walk right — should land on the EXIT zone
    // and trigger the win modal.
    for (let i = 0; i < 80; i++) {
      await page.keyboard.down('ArrowRight');
      if (i % 20 === 0) await page.keyboard.press('Space');
      await page.waitForTimeout(50);
    }
    await page.keyboard.up('ArrowRight');

    // The win modal is plain DOM (#modal.show)
    await expect(page.locator('#modal.show')).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('#modal-title')).toHaveText('You win!');

    // No console errors during the run
    expect(consoleErrors.filter((e) => !e.includes('Multiplayer'))).toEqual([]);
    // (Multiplayer warning is acceptable when the Colyseus server isn't running
    // in the test environment — the win flow does not depend on it.)
  });
});
TS_EOF
```

- [ ] **Step 3: Run it manually first**

```bash
# Make sure server + player-web dev servers are running
pnpm test:e2e
```

Expected: 1 test passes. If it fails on timing, increase the wait constants.

- [ ] **Step 4: Commit**

```bash
git add tests/e2e
git commit -m "test(e2e): add happy-path Playwright smoke (level create -> win modal)"
```

---

## Task 3: Final verification

- [ ] **Step 1: Run unit + e2e together**

```bash
pnpm test            # 71 unit tests, must still pass
pnpm test:e2e        # 1 e2e test, must pass
```

- [ ] **Step 2: Document in README**

Add a one-line note in the "Project status" section pointing to `pnpm test:e2e` for the smoke test (only if it lands cleanly — if not, this is a follow-up).

(Optional, not required by done criteria.)

---

## Done criteria

1. `@playwright/test` in `devDependencies` of root `package.json`.
2. `playwright.config.ts` at root, configured for chromium against `http://localhost:5174`.
3. `tests/e2e/happy-path.spec.ts` exists and passes locally when the server + player-web dev server are running.
4. `tests/e2e/test-helpers.ts` provides `createSmokeLevel` + `deleteLevel`.
5. `pnpm test:e2e` runs the suite.
6. `pnpm test` (unit suite) still passes — 71 tests.
7. All commits on `main`.

## Out of scope

- Multiplayer two-window E2E (requires careful timing, deferrable).
- Editor UI E2E (drag-drop, AI generation flow — much more complex; smoke test covers the orchestration).
- CI integration (a separate job in `.github/workflows/ci.yml` to spin up dev servers and run e2e — sensible follow-up but not in this plan's scope).

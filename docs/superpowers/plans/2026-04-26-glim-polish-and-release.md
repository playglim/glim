# Glim Polish and Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Final polish before public announcement. Add CSS for editor UI elements introduced in Plans #5 and #6 that currently render unstyled (`layer-switcher`, `layer-btn`, `toolbar-action`), bump package versions from 0.0.1 → 0.1.0 to signal "first publishable release", and run a final test sweep.

**Architecture:** Pure CSS additions in `packages/editor-web/src/App.css` (matching the existing dark theme: background #19222c / #2a3544 borders / #3b7ddd accent). Version bump touches root + 6 package.json files.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (final implementation sequence step "Polish pass and public announcement").

---

## Pre-flight notes

- The user works directly on `main`. No worktree.
- This is the last plan before announcement. After it lands, the user does the manual deploy steps: push to GitHub, create the demo-levels repo, capture a README screenshot.

---

## Task 1: Editor CSS polish

**Files:**
- Modify: `packages/editor-web/src/App.css`

- [ ] **Step 1: Pre-flight**

```bash
git status --short
git log -1 --oneline
```

- [ ] **Step 2: Append the missing styles**

Add to the end of `App.css`:

- `.layer-switcher`: horizontal flex group of 3 small buttons, matches the toolbar
- `.layer-btn`: same height as `.tool-btn` but compact width; active state highlighted
- `.toolbar-action`: button styled like the existing `.settings-btn` neighbors

Keep additions short — match the existing style of the file.

- [ ] **Step 3: Build verify**

```bash
pnpm --filter @playglim/editor-web build
```

- [ ] **Step 4: Commit**

```bash
git add packages/editor-web/src/App.css
git commit -m "style(editor-web): add CSS for layer switcher and top-bar action buttons"
```

---

## Task 2: Bump versions to 0.1.0

**Files:**
- Modify: `package.json` (root), `packages/{shared,engine,game-core,editor-web,player-web,server}/package.json`
- Modify: `CHANGELOG.md` (move Unreleased → 0.1.0 section)

- [ ] **Step 1: Bump version field in each package.json**

For each of the 7 package.json files (root + 6 packages), change `"version": "0.0.1"` to `"version": "0.1.0"`. Use sed for the bulk substitution:

```bash
sed -i '' 's/"version": "0.0.1"/"version": "0.1.0"/' \
  package.json packages/*/package.json
```

(Root package.json doesn't currently have a version field — skip if absent.)

- [ ] **Step 2: Update CHANGELOG**

Move the existing Unreleased entries under a new `## [0.1.0] - 2026-04-26` section.

- [ ] **Step 3: Verify pnpm install still resolves workspace deps**

```bash
pnpm install
```

Expected: no errors. `workspace:*` references resolve to the new versions.

- [ ] **Step 4: Final build + test sweep**

```bash
pnpm build
pnpm test
```

Expected: 6 packages build, 71 unit tests pass.

- [ ] **Step 5: Commit**

```bash
git add package.json packages/*/package.json pnpm-lock.yaml CHANGELOG.md
git commit -m "release: bump all packages to 0.1.0 (first publishable release)"
```

---

## Task 3: Final summary

- [ ] **Step 1: List all commits since the spec landed**

```bash
git log --oneline 365f80e..HEAD
```

(`365f80e` was Plan #2's plan commit — first day of merit work.)

- [ ] **Step 2: Print the manual release checklist**

Things the user does manually:

```
=== MANUAL RELEASE CHECKLIST ===

1. Capture a screenshot or GIF of the editor + player side by side,
   save as docs/screenshot.png. Commit it.

2. Push the repo:
   git remote add origin https://github.com/playglim/glim.git
   git push -u origin main

3. Create the demo-levels GitHub repo:
   - On GitHub: create empty 'playglim/demo-levels' public repo
   - Locally: cd demo-levels && git init && git add . && git commit -m "init: tutorial demo"
   - git remote add origin https://github.com/playglim/demo-levels.git
   - git push -u origin main
   - Then: zip the tutorial folder into tutorial.glim and either
     commit it or attach to a Release.

4. (Optional) Tag this commit:
   git tag v0.1.0
   git push origin v0.1.0

5. Enable GitHub Discussions in repo settings.

6. Optionally: create the first 'good first issue' to seed contributor
   onboarding (e.g., 'Add documentation for nginx.conf in docker-compose
   for production deploy').
================================
```

---

## Done criteria

1. `App.css` contains rules for `.layer-switcher`, `.layer-btn`, `.toolbar-action`.
2. All `package.json` files report version `0.1.0`.
3. CHANGELOG has a `[0.1.0] - 2026-04-26` section.
4. `pnpm build` + `pnpm test` pass.
5. All commits on `main`.

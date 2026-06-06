# Settings Modal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat Settings modal in editor-web with a two-pane layout: left sidebar navigation (AI providers / Generation), a provider list with connection status, and a per-provider detail view with connect/disconnect and a back arrow.

**Architecture:** Navigation state (`section`, `providerDetailId`) lives locally in `SettingsModal` and resets on close. Two new pane components read from the existing zustand settings store directly; `ProviderCredentialField` is absorbed into the provider detail view and deleted. No backend, API, or store changes.

**Tech Stack:** React 19, zustand 5, plain CSS in `App.css` (design tokens, no Tailwind). No test framework exists in `packages/editor-web` (no vitest/jest, no test files) — per the approved spec, verification is a TypeScript build per task plus a final manual Playwright pass.

**Spec:** `docs/superpowers/specs/2026-06-06-settings-modal-redesign-design.md`

**Build command (used as the per-task check):**
```bash
pnpm --filter @playglim/editor-web build
```
Expected: `tsc -b` and `vite build` complete with exit code 0.

---

### Task 1: Add chevron and back-arrow icons

**Files:**
- Modify: `packages/editor-web/src/components/icons.tsx` (append at end of file)

The file already defines a shared `Svg` wrapper (16x16 viewBox, currentColor, stroke 1.5) and an `IconProps` interface — reuse them.

- [ ] **Step 1: Append two icons at the end of `icons.tsx`**

```tsx
export function ChevronRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 3.5L10.5 8L6 12.5" />
    </Svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13 8H3M3 8l4-4M3 8l4 4" />
    </Svg>
  );
}
```

- [ ] **Step 2: Verify the build passes**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exit code 0.

- [ ] **Step 3: Commit**

```bash
git add packages/editor-web/src/components/icons.tsx
git commit -m "feat(editor-web): add chevron and back-arrow icons"
```

---

### Task 2: Create GenerationPane

**Files:**
- Create: `packages/editor-web/src/components/GenerationPane.tsx`

Moves the "Active Providers" content (text + image `ProviderActiveSelect` blocks) out of `SettingsModal` unchanged. Reads from the store directly instead of taking props.

- [ ] **Step 1: Create `GenerationPane.tsx` with this exact content**

```tsx
import { useSettingsStore } from '../stores/settings.store.js';
import { ProviderActiveSelect } from './ProviderActiveSelect.js';

export function GenerationPane() {
  const { providers, credentials, active, setActive } = useSettingsStore();

  return (
    <>
      <h3>Generation</h3>
      <div className="active-slot">
        <h4>Text (prompt processing)</h4>
        <ProviderActiveSelect
          kind="text"
          providers={providers}
          credentials={credentials}
          value={active.text}
          onChange={(providerId, model) => setActive('text', providerId, model)}
        />
      </div>
      <div className="active-slot">
        <h4>Image generation</h4>
        <ProviderActiveSelect
          kind="image"
          providers={providers}
          credentials={credentials}
          value={active.image}
          onChange={(providerId, model) => setActive('image', providerId, model)}
        />
      </div>
    </>
  );
}
```

- [ ] **Step 2: Verify the build passes**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exit code 0.

- [ ] **Step 3: Commit**

```bash
git add packages/editor-web/src/components/GenerationPane.tsx
git commit -m "feat(editor-web): extract generation pane from settings modal"
```

---

### Task 3: Create ProvidersPane (list + detail)

**Files:**
- Create: `packages/editor-web/src/components/ProvidersPane.tsx`

List view: one row per provider with label, Connected/Not connected status, and a chevron; clicking opens the detail view. Detail view: back arrow + provider name, status, and connect (save key) / replace key / disconnect (remove key) controls. The detail component absorbs the busy/editing logic from `ProviderCredentialField` (which Task 4 deletes). `key={detail.id}` forces a remount so `editing`/`value` state never leaks between providers.

- [ ] **Step 1: Create `ProvidersPane.tsx` with this exact content**

```tsx
import { useState } from 'react';
import { useSettingsStore, type ProviderMetadata } from '../stores/settings.store.js';
import { ArrowLeftIcon, ChevronRightIcon } from './icons.js';

interface Props {
  detailProviderId: string | null;
  onOpenProvider: (providerId: string) => void;
  onBack: () => void;
}

export function ProvidersPane({ detailProviderId, onOpenProvider, onBack }: Props) {
  const { providers, credentials } = useSettingsStore();
  const detail = providers.find((p) => p.id === detailProviderId);

  if (detail) {
    return (
      <ProviderDetail
        key={detail.id}
        provider={detail}
        connected={credentials[detail.id] ?? false}
        onBack={onBack}
      />
    );
  }

  return (
    <>
      <h3>AI providers</h3>
      <ul className="provider-list">
        {providers.map((p) => {
          const connected = credentials[p.id] ?? false;
          return (
            <li key={p.id}>
              <button className="provider-row" onClick={() => onOpenProvider(p.id)}>
                <span className="provider-name">{p.label}</span>
                <span className={connected ? 'provider-status provider-status--connected' : 'provider-status'}>
                  {connected ? 'Connected' : 'Not connected'}
                </span>
                <ChevronRightIcon />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

interface DetailProps {
  provider: ProviderMetadata;
  connected: boolean;
  onBack: () => void;
}

function ProviderDetail({ provider, connected, onBack }: DetailProps) {
  const { saveCredential, removeCredential } = useSettingsStore();
  const [editing, setEditing] = useState(!connected);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    if (!value.trim()) return;
    setBusy(true);
    try {
      await saveCredential(provider.id, value.trim());
      setValue('');
      setEditing(false);
    } catch {
      // error is surfaced through the settings store banner
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await removeCredential(provider.id);
      setEditing(true);
    } catch {
      // error is surfaced through the settings store banner
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="pane-back">
        <button className="pane-back-btn" onClick={onBack} aria-label="Back to AI providers">
          <ArrowLeftIcon />
        </button>
        <h3>{provider.label}</h3>
      </div>
      <p className={connected ? 'provider-status provider-status--connected' : 'provider-status'}>
        {connected ? 'Connected' : 'Not connected'}
      </p>
      {editing ? (
        <div className="credential-edit">
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Paste API key"
            disabled={busy}
          />
          <button onClick={connect} disabled={busy || !value.trim()}>Connect</button>
          {connected && <button onClick={() => setEditing(false)} disabled={busy}>Cancel</button>}
        </div>
      ) : (
        <div className="credential-view">
          <span className="credential-masked">●●●●●●●● API key saved</span>
          <button onClick={() => setEditing(true)} disabled={busy}>Replace key</button>
          <button onClick={disconnect} disabled={busy}>Disconnect</button>
        </div>
      )}
    </>
  );
}
```

Note: `ProviderMetadata` is already exported from `settings.store.ts:4`. The store's `saveCredential`/`removeCredential` throw on failure (settings.store.ts:67,78) and set the store `error`, which `SettingsModal` renders — hence the empty catch blocks, same pattern as the old `ProviderCredentialField`.

- [ ] **Step 2: Verify the build passes**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exit code 0.

- [ ] **Step 3: Commit**

```bash
git add packages/editor-web/src/components/ProvidersPane.tsx
git commit -m "feat(editor-web): add providers pane with list and detail views"
```

---

### Task 4: Rewrite SettingsModal with sidebar navigation

**Files:**
- Modify: `packages/editor-web/src/components/SettingsModal.tsx` (full rewrite)
- Delete: `packages/editor-web/src/components/ProviderCredentialField.tsx`

Navigation state is local and resets when the modal closes, so reopening always lands on the provider list. The footer with the redundant Close button is dropped (the X button, Escape, and backdrop click all still close the modal — the Escape handler in App.tsx is untouched). The error banner moves inside the content pane.

- [ ] **Step 1: Replace the entire content of `SettingsModal.tsx` with**

```tsx
import { useEffect, useState } from 'react';
import { useSettingsStore } from '../stores/settings.store.js';
import { ProvidersPane } from './ProvidersPane.js';
import { GenerationPane } from './GenerationPane.js';

type Section = 'providers' | 'generation';

const SECTIONS: Array<{ id: Section; label: string }> = [
  { id: 'providers', label: 'AI providers' },
  { id: 'generation', label: 'Generation' },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: Props) {
  const { loaded, error, fetchAll, clearError } = useSettingsStore();
  const [section, setSection] = useState<Section>('providers');
  const [providerDetailId, setProviderDetailId] = useState<string | null>(null);

  useEffect(() => {
    if (open && !loaded) void fetchAll();
  }, [open, loaded, fetchAll]);

  useEffect(() => {
    if (!open) {
      setSection('providers');
      setProviderDetailId(null);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--settings" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2 id="settings-modal-title">Settings</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close settings">×</button>
        </header>

        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Settings sections">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                className={s.id === section ? 'settings-nav-item settings-nav-item--active' : 'settings-nav-item'}
                onClick={() => {
                  setSection(s.id);
                  setProviderDetailId(null);
                }}
              >
                {s.label}
              </button>
            ))}
          </nav>

          <div className="settings-pane">
            {error && (
              <p className="modal-error" onClick={clearError} role="alert">{error}</p>
            )}
            {section === 'providers' ? (
              <ProvidersPane
                detailProviderId={providerDetailId}
                onOpenProvider={setProviderDetailId}
                onBack={() => setProviderDetailId(null)}
              />
            ) : (
              <GenerationPane />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Delete the absorbed component**

```bash
rm packages/editor-web/src/components/ProviderCredentialField.tsx
```

- [ ] **Step 3: Confirm nothing else imports it**

Run: `grep -rn "ProviderCredentialField" packages/`
Expected: no matches.

- [ ] **Step 4: Verify the build passes**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exit code 0.

- [ ] **Step 5: Commit**

```bash
git add packages/editor-web/src/components/SettingsModal.tsx packages/editor-web/src/components/ProviderCredentialField.tsx
git commit -m "feat(editor-web): settings modal with sidebar navigation"
```

---

### Task 5: Style the new layout

**Files:**
- Modify: `packages/editor-web/src/App.css` — insert directly after the `.credential-masked` rule (around line 731, end of the "Settings credentials and provider rows" block, before the `.active-slot` rule)

Notes on choices: `--action-generate` (#22c55e, App.css:11) is the existing green token, used for the Connected status. `.modal h3` has a bottom border; inside `.pane-back` it is reset so the back arrow and title sit on one line.

- [ ] **Step 1: Insert this CSS block**

```css
/* Settings modal: sidebar layout */
.modal--settings {
  width: 720px;
  max-width: 720px;
  min-height: 420px;
  display: flex;
  flex-direction: column;
}
.settings-layout {
  display: grid;
  grid-template-columns: 170px 1fr;
  gap: var(--space-xl);
  flex: 1;
  min-height: 0;
}
.settings-nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
  border-right: 1px solid var(--slate-border);
  padding-right: var(--space-lg);
}
.settings-nav-item {
  background: transparent;
  border: none;
  text-align: left;
  padding: var(--space-md) 10px;
  border-radius: var(--radius-sm);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: background-color var(--duration-state) var(--ease-state), color var(--duration-state) var(--ease-state);
}
.settings-nav-item:hover { background: var(--slate-elevated); color: var(--text-primary); }
.settings-nav-item--active { background: var(--slate-elevated); color: var(--text-primary); font-weight: 600; }
.settings-pane { min-width: 0; overflow-y: auto; }

/* Provider list */
.provider-list { list-style: none; margin: 0; padding: 0; }
.provider-list li + li { border-top: 1px solid var(--slate-border); }
.provider-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--space-md);
  padding: var(--space-lg) 10px;
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  font-family: inherit;
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color var(--duration-state) var(--ease-state);
}
.provider-row:hover { background: var(--slate-elevated); }
.provider-name { flex: 1; text-align: left; font-size: 13px; color: var(--text-primary); }
.provider-status { font-size: 11px; color: var(--text-muted); }
p.provider-status { margin: 0 0 var(--space-lg); }
.provider-status--connected { color: var(--action-generate); }

/* Provider detail header */
.pane-back {
  display: flex;
  align-items: center;
  gap: var(--space-md);
  margin-bottom: var(--space-md);
  border-bottom: 1px solid var(--slate-border);
  padding-bottom: var(--space-sm);
}
.pane-back h3 { border-bottom: none; padding-bottom: 0; margin: 0; }
.pane-back-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  cursor: pointer;
  transition: background-color var(--duration-state) var(--ease-state);
}
.pane-back-btn:hover { background: var(--slate-elevated); }
```

- [ ] **Step 2: Verify the build passes**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exit code 0.

- [ ] **Step 3: Commit**

```bash
git add packages/editor-web/src/App.css
git commit -m "style(editor-web): sidebar settings modal styles"
```

---

### Task 6: Manual verification in the browser

**Files:** none (verification only)

- [ ] **Step 1: Start the dev stack**

The project runs Docker-first. If the stack is not already up:

```bash
docker compose up -d
```

Confirm the editor URL from `docker-compose.override.yml` / `docker compose ps` (Vite editor-web dev server).

- [ ] **Step 2: Walk the flow with Playwright (browser MCP tools)**

1. Open the editor, click the Settings (gear) button in the toolbar.
2. Confirm the modal shows the left column with "AI providers" (active) and "Generation"; content shows the provider list with Google Gemini and OpenAI rows and status badges.
3. Click "Generation" — text/image provider+model selects render; click back to "AI providers".
4. Click a not-connected provider row — detail view opens with back arrow, "Not connected", key input, disabled Connect button until input has text.
5. Enter a dummy key, click Connect — status flips to "Connected", masked "API key saved" row with Replace key / Disconnect buttons appears.
6. Click the back arrow — list shows that provider as "Connected" (green).
7. Re-enter the provider, click Disconnect — status flips to "Not connected", key input returns; go back, list shows "Not connected".
8. Close the modal (X), reopen — it lands on the "AI providers" list view, not the detail view.
9. Press Escape — modal closes.

Expected: every step behaves as described, no console errors.

- [ ] **Step 3: Clean up test state**

If a dummy key was saved against a real provider id, disconnect it again so no garbage credential remains in the local DB.

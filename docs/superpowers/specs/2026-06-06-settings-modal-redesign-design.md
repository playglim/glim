# Settings modal redesign: sidebar navigation and provider detail view

Date: 2026-06-06
Status: approved
Scope: packages/editor-web only (no backend or store changes)

## Goal

Replace the flat, single-scroll Settings modal with a two-pane layout: a left
navigation column and a content pane. Split AI configuration into a connection
view (per-provider connect/disconnect) and a generation view (active
provider/model selection).

## Current state

- `packages/editor-web/src/components/SettingsModal.tsx` renders two stacked
  sections: "API Credentials" (one `ProviderCredentialField` per provider) and
  "Active Providers" (`ProviderActiveSelect` for text and image).
- State lives in `stores/settings.store.ts`: `providers`, `credentials`
  (providerId -> boolean), `active.text` / `active.image`, `saveCredential`,
  `removeCredential`, `setActive`, `error`.
- Styling is plain CSS in `App.css` using design tokens; no tab or sidebar
  pattern exists in any modal.

## Design

### Layout and navigation

- Widen the modal to ~720px. Inside, a two-column layout: left nav column
  (~170px) and a right content pane.
- Navigation state is local to `SettingsModal`:
  - `section: 'providers' | 'generation'` (default `'providers'`)
  - `providerDetailId: string | null` (default `null`)
- Closing the modal resets navigation state, so reopening always lands on the
  provider list.
- Left column entries (English labels, consistent with the rest of the UI):
  - **AI providers**
  - **Generation**
- Escape continues to close the whole modal (existing App.tsx handler,
  unchanged).

### AI providers pane (list view)

- One row per provider from `providers`: provider label, a status badge, and a
  chevron.
- Badge text derives from `credentials[provider.id]`: **Connected** /
  **Not connected**.
- Clicking a row sets `providerDetailId`, switching the pane to the detail
  view.

### Provider detail view

- Header: back arrow (returns to the list by clearing `providerDetailId`)
  followed by the provider name.
- Not connected: password input for the API key plus a **Connect** button that
  calls `saveCredential`. No live validation against the provider API (same
  semantics as today).
- Connected: Connected status, masked key indicator, **Replace key** (reopens
  the key input) and **Disconnect** (calls `removeCredential`).
- This view absorbs the logic of `ProviderCredentialField`; that component is
  deleted.

### Generation pane

- The existing `ProviderActiveSelect` blocks for text and image move here
  unchanged.

### Components

- `SettingsModal.tsx` — modal shell, nav column, navigation state, pane
  switching.
- `ProvidersPane.tsx` (new) — list view and detail view (detail may be an
  inner component in the same file or its own file, whichever stays readable).
- `GenerationPane.tsx` (new) — wraps the two `ProviderActiveSelect` blocks.
- `ProviderCredentialField.tsx` — removed.

### Styling

- New classes in `App.css` built on existing tokens: `.settings-layout`,
  `.settings-nav`, `.settings-nav-item` (+ active state), `.settings-pane`,
  `.provider-row`, `.provider-status` (+ connected variant), `.pane-back`.
- Existing modal vocabulary (`.modal`, `.modal-backdrop`, `.modal-header`,
  `.modal-error`) stays.

### Error handling

- The existing `error` from the settings store renders as the current
  `.modal-error` banner inside the active content pane.

### Out of scope

- Backend, API, database: no changes.
- API key validation on connect.
- Any settings sections beyond the two above.

## Verification

Manual pass in the browser (Playwright): open Settings, switch sections,
enter a provider, connect with a key, confirm the list shows Connected,
replace key, disconnect, confirm Not connected, Escape closes the modal.

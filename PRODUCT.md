# Product

## Register

product

## Users

Glim has four user types, in priority order:

1. **Creators** are the primary user. Hobbyists, bedroom game-devs, AI tinkerers, indie folk. They open the editor in a browser, want to make something weird in five minutes, and ship the URL to a friend. They don't read documentation. They expect the editor to be a CAD-like canvas where the chrome stays out of the way and the AI-generated worlds carry the visual energy.
2. **Players** land on a URL someone sent them. They want to click, play, and see ghost silhouettes of whoever else is in the level. Zero setup, no account.
3. **Self-hosters** are OSS-curious, privacy-leaning developers comfortable with `docker compose up`. They bring their own AI keys (BYOK) and run Glim entirely on their hardware. They never want to be told the maintainers are proxying anything.
4. **Contributors** are open-source devs picking up issues. They want a clean monorepo, a one-command dev setup, and a CONTRIBUTING.md that respects their time.

The editor surface optimizes for Creators. The player surface optimizes for Players. Both must work for someone who arrived three seconds ago.

## Product Purpose

Glim is a browser-native 2D platformer where every level looks completely different because the art is AI-generated from text prompts. Creators edit in a Pixi-based canvas; players run in a Phaser 4 runtime; everyone in the same URL meets in a Colyseus multiplayer room as semi-transparent ghosts. The whole stack self-hosts in one docker-compose command, MIT-licensed, no cloud dependency.

Success looks like: a hobbyist runs `docker compose up`, opens localhost, clicks "Demos" to see what's possible, then writes their first style and theme prompts and ships a level URL to a friend within five minutes. The friend joins live without making an account.

## Brand Personality

Three words: **playful, direct, generous**.

- **Playful** — Glim is a toy that happens to be a tool. The chrome should never take itself seriously; the AI-generated worlds inside the levels are where seriousness lives. Editor surfaces should feel closer to Tldraw or Excalidraw than to a SaaS dashboard. Personality belongs in the empty states, the demos, the copy on the win screen, not in marketing flourishes inside the workspace.
- **Direct** — Buttons say what they do. No "AI-powered" badging. No marketing language on functional surfaces. No animated sparkle icons indicating "magic is happening." When the AI is generating, show it generating; when it's done, get out of the way.
- **Generous** — BYOK, MIT license, demos shipped on first run, lean documentation. Friction is the enemy. The five-minute-to-first-level promise is load-bearing.

Voice in copy: short sentences. Active verbs. Never lecture. No emoji. No em dashes.

## Anti-references

Things Glim must explicitly not look like:

- **Generic SaaS dashboards** (Stripe Atlas, Vercel dashboard's most generic pages, Linear's marketing-side splash). Hero-metric cards, big number + small label, identical-card grids, blue button on white card. The current editor leans this way; the visual relaunch is the cure.
- **AI-startup chrome** (Adept, Perplexity-style iridescent gradients, sparkle icons, "powered by AI" stamps, glowing borders during generation). The AI is plumbing, not the brand.
- **Web3 / crypto aesthetic** (neon-on-black, terminal-green text, hacker-maximalist glowing accents). Glim is not edgy; it is warm.
- **Corporate game studio chrome** (Epic Games Store, Battle.net launcher, Steam's heavier surfaces). Faux-3D bevels, AAA-game splash chrome, marketing-driven layout density. Glim is bedroom-energy, not boardroom-energy.

## Design Principles

1. **The chrome is human-crafted, the worlds are AI-generated.** That contrast is the product's identity. Editor surfaces should feel built by a person who cared, so the AI-generated content inside the canvas reads as the creative act rather than a default. The opposite (slick AI-styled chrome wrapping arbitrary content) is the failure mode to avoid.
2. **The canvas is the protagonist.** Tools belong at the edges. The current dark slate-blue + bright blue accent is loud enough to compete with the creator's work; the relaunch should pull chrome back so the AI-generated art is what the eye lands on.
3. **Five minutes to first level is load-bearing.** Anything that blocks the first-level moment for a new creator is a bug, not a polish item. Empty states, demo browsing, prompt entry, generate, place, play, share all need to feel inevitable.
4. **Self-host is total privacy.** UI must never imply a hosted service is involved. No "send to Glim cloud" buttons, no telemetry prompts, no maintainer-branded surfaces inside the running app.
5. **Direct over decorated.** When in doubt, remove. Glim is small; restraint scales. The personality lives in deliberate moments (empty states, win screens, demo titles), not as ambient decoration on every surface.

## Accessibility & Inclusion

- **Target**: WCAG 2.2 AA for application chrome (text contrast, focus visibility, keyboard reachability).
- **Out of scope for chrome compliance**: the editor's canvas content and the player's running level. AI-generated art and creator-authored prompts may produce arbitrary contrast; that is the creator's choice and the player's experience, not a Glim chrome issue.
- **Reduced motion**: respect `prefers-reduced-motion: reduce`. Disable non-essential transitions; never animate as the only signal of state change.
- **Collision color coding**: WALL, HAZARD, WATER, EXIT carry meaning. Color must never be the sole channel; pair with shape, label, or icon so the editor remains usable for color-blind creators.
- **Keyboard-first editor**: every tool reachable by keyboard. Creators in flow shouldn't need the mouse for tool switching.
- **i18n**: English only in MVP. Don't bake English assumptions deep enough to make later i18n a rewrite (avoid concatenated strings, hard-coded plurals).

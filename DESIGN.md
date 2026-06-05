---
name: Glim
description: Browser-native 2D platformer where every level's art is AI-generated; the design system serves the editor and player runtime, not a marketing surface.
colors:
  workshop-blue: "#3b7ddd"
  workshop-blue-deep: "#2d6bc4"
  action-generate: "#22c55e"
  action-process: "#f59e0b"
  action-preview: "#8b5cf6"
  action-danger: "#dc2626"
  action-danger-deep: "#b91c1c"
  slate-canvas: "#131a23"
  slate-surface: "#19222c"
  slate-elevated: "#222e3c"
  slate-border: "#2a3544"
  slate-border-strong: "#3a4554"
  text-primary: "#e2e8f0"
  text-secondary: "#8a96a3"
  text-tertiary: "#94a3b8"
  text-muted: "#5a6a7a"
  pure-white: "#ffffff"
typography:
  headline:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "normal"
  title:
    fontFamily: "system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "normal"
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  bodySmall:
    fontFamily: "system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.05em"
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace"
    fontSize: "10px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "normal"
rounded:
  xs: "3px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "10px"
spacing:
  xs: "2px"
  sm: "4px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  "2xl": "24px"
components:
  button-primary:
    backgroundColor: "{colors.workshop-blue}"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    typography: "{typography.bodySmall}"
  button-primary-hover:
    backgroundColor: "{colors.workshop-blue-deep}"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  button-tool:
    backgroundColor: "{colors.slate-elevated}"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "34px"
  button-tool-active:
    backgroundColor: "{colors.workshop-blue}"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "34px"
  button-toolbar-action:
    backgroundColor: "{colors.slate-elevated}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "30px"
  input:
    backgroundColor: "{colors.slate-canvas}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "8px 10px"
    typography: "{typography.bodySmall}"
  input-focus:
    backgroundColor: "{colors.slate-canvas}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "8px 10px"
  chip-layer:
    backgroundColor: "transparent"
    textColor: "{colors.text-tertiary}"
    rounded: "{rounded.xs}"
    padding: "0 6px"
    height: "28px"
  chip-layer-active:
    backgroundColor: "{colors.workshop-blue}"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.xs}"
    padding: "0 6px"
    height: "28px"
  card-modal:
    backgroundColor: "{colors.slate-surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "24px"
---

# Design System: Glim

## 1. Overview

**Creative North Star: "The Open Workshop"**

Glim's chrome is a workshop, not a showroom. Tools sit honestly along the edges, surfaces are flat and matter-of-fact, and the protagonist is always the AI-generated world inside the canvas. The aesthetic is bedroom-creator energy: built by a person who cared, not styled by a brand team. When a creator opens the editor, the chrome should feel like reaching for a familiar pencil case, not booting a SaaS dashboard.

The visual register is restrained-by-default. The dark Cool Slate palette gives the workspace a quiet, focused atmosphere so the AI-generated tile art reads as the primary content rather than another decoration competing for attention. Where personality appears (empty states, demo browser, win screen, contextual copy) it lives in deliberate moments, not as ambient flourish. This system explicitly rejects the four registers PRODUCT.md names: generic SaaS dashboards, AI-startup chrome (sparkle gradients, "powered by AI" badging), web3/crypto neon-on-black, and corporate game studio launchers (faux-3D bevels, AAA splash chrome).

**Key Characteristics:**
- Flat surfaces, hairline borders, no decorative shadows
- Cool slate neutrals with a single workshop-blue accent for action
- Action role colors (generate, process, preview, danger) as semantic signals, never decoration
- System type at small sizes (10-13px), label uppercase with mild tracking
- Tactile components: small radii, color-swap on hover, no glow halos
- The canvas is dimensionally larger than every other surface; everything else stays at the periphery

## 2. Colors: The Cool Slate Palette

A muted dark slate-blue workshop with one bright workshop-blue accent and four semantic action colors. The neutrals carry the system; the accents earn their place by signaling action, never decoration.

### Primary
- **Workshop Blue** (`#3b7ddd`): The single accent. Used for active tool state, focused inputs, the brand wordmark, and the primary call-to-action button. Roughly 5-10% of any visible surface, never more.
- **Workshop Blue Deep** (`#2d6bc4`): Hover state for Workshop Blue. Same hue, deeper lightness. Never used as a base color.

### Secondary: Action Role Colors
These are semantic. Each has one job; never use them decoratively.
- **Action Generate** (`#22c55e`): The "generate AI tile" call-to-action only. Conveys the moment of creative output.
- **Action Process** (`#f59e0b`): Pre-generation processing steps (sketch processing, tile preprocessing). Signals "in-flight, not yet creative output."
- **Action Preview** (`#8b5cf6`): Preview affordances (preview-prompt, color-map editing). Signals "look, don't commit."
- **Action Danger** (`#dc2626`): Destructive confirms only (delete level, delete tile).
- **Action Danger Deep** (`#b91c1c`): Hover for Action Danger.

### Neutral: The Cool Slate Ramp
Five steps from deepest canvas to strongest border. Every neutral is tinted toward the workshop-blue hue, even in the dark steps; raw graphite would feel cold and clinical.
- **Slate Canvas** (`#131a23`): The body background and the editor canvas backdrop. The deepest neutral; the surface that AI tiles render onto. Also the background of inputs and code-style readonly fields.
- **Slate Surface** (`#19222c`): The primary chrome surface for top toolbar, left toolbar, and side panel. The "frame around the canvas."
- **Slate Elevated** (`#222e3c`): Interactive surfaces at rest (tool buttons, ratio buttons, toolbar actions). One step lighter than Slate Surface to read as touchable.
- **Slate Border** (`#2a3544`): 1px borders separating panels and outlining inputs. The hairline rule that defines every region.
- **Slate Border Strong** (`#3a4554`): Slightly stronger 1px border for top-bar actions. Used sparingly to differentiate persistent action buttons from contextual tool buttons.

### Neutral: Text
- **Text Primary** (`#e2e8f0`): Default body text on Slate surfaces. Cool off-white, never `#fff`.
- **Text Secondary** (`#8a96a3`): Tool labels, secondary copy, button text at rest.
- **Text Tertiary** (`#94a3b8`): Layer chip labels, slightly more present than muted.
- **Text Muted** (`#5a6a7a`): Captions, hex codes, separators, info-bar metadata, placeholder text.

### Pure White (Special Use)
- **Pure White** (`#ffffff`): Reserved for text on saturated accents (Workshop Blue button labels, active tool button labels). Never used as a background, never on neutrals.

### Named Rules

**The One Accent Rule.** Workshop Blue is the only chromatic decision in chrome at rest. The action role colors (green/orange/purple/red) appear inside semantic affordances, not as decoration. If a surface has more than one chromatic accent visible at the same time, it is wrong.

**The Tinted Black Rule.** Every neutral carries a trace of the workshop-blue hue. Pure `#000` and pure `#1a1a1a` are forbidden in chrome; they break the family. The dark inline-style values currently in `BrowseDemosDialog` and `SettingsModal` (`#1a1a2e`, `#1e1e1e`, `#333`, `#444`, `#888`, `#eee`, `#ccc`) are drift, not canon, and should be replaced with the Cool Slate ramp.

**The Canvas Wins Rule.** The AI-generated content inside `canvas-container` is dimensionally and visually the brightest, most chromatic region on the screen. Chrome does not compete: it stays in the dark cool-slate range so the tile art is the eye's destination.

## 3. Typography

**Display Font:** none (no marketing display surface in MVP)
**Body Font:** `system-ui, sans-serif`
**Mono Font:** `ui-monospace, SFMono-Regular, Consolas, monospace`

**Character:** Glim uses the operating system's native UI sans (San Francisco on macOS, Segoe UI on Windows, Roboto/Inter-fallback on Linux). No web font in MVP. The decision is deliberate: the system font is the unfussiest, fastest-loading, most platform-honest typeface available. The workshop already brought its own pencil; we don't ship one.

The type system runs small. Body is 13px and the dense panel sizes drop to 11-10px. This is editor density, intentionally tight, calibrated for power-users who keep many controls in view at once. Body copy in long-form surfaces (modals, demo browser) capped at 65-75ch.

### Hierarchy

- **Headline** (700 weight, `1.25rem`, line-height 1.2): Modal titles, dialog primary headings. Rare. Used when the surface itself stops the editor flow.
- **Title** (700 weight, 14px, line-height 1.3): Tool group headers, section headings inside the side panel. The "you're now in this region" anchor.
- **Body** (400 weight, 13px, line-height 1.5): Default chrome text. Top toolbar, modal copy, prompt section labels.
- **Body Small** (400 weight, 11-12px, line-height 1.5): Panel content, tool labels, button copy. The most common size in the editor.
- **Label** (600 weight, 10px, uppercase, letter-spacing 0.05em): Subsection categories ("BRUSH SIZE", "COLLISION TYPE"), layer chips. Always uppercase, always tracked. Their tracking is what makes them read as labels rather than truncated body.
- **Mono** (400 weight, 10px monospace): Hex codes, file paths, bundle keys. Never used for prose.

### Named Rules

**The System-Font Rule.** No web fonts in MVP. The first-paint cost of a custom font would compromise the five-minute-to-first-level promise. Web fonts are a Phase-2 decision tied to a real brand surface (landing page).

**The Tracked-Label Rule.** Labels are 10px uppercase with `0.05em` letter-spacing. Tracking is non-optional; without it, 10px reads as a typo. Anything below 10px is forbidden.

## 4. Elevation

Glim is flat by default. Surfaces sit on top of one another with no shadow vocabulary at rest; depth is conveyed through hue (Slate Canvas is darker than Slate Surface, which is darker than Slate Elevated) and 1px Slate Borders that hairline panels apart. The workshop is well-lit; nothing casts a shadow until something is moving.

Lift appears only as a response to action: a modal overlay drops a `rgba(0,0,0,0.5)` scrim across the canvas (already present, retained as canon), and active drag states or hover-elevated tool buttons may earn a soft shadow in future polish. Today's editor uses zero box-shadows in `App.css`; that is correct, not an oversight.

### Shadow Vocabulary (minimal, today)

- **Modal scrim** (`background: rgba(0, 0, 0, 0.5)`): The full-viewport backdrop behind any modal or confirm dialog. The only canonical "elevation" today.

### Named Rules

**The Flat-By-Default Rule.** Surfaces are flat at rest. Borders carry depth. A box-shadow added "for visual interest" is an instant rejection.

**The Lift-On-Action Rule.** When a future hover or drag treatment needs lift, the shadow must be soft, low-chroma, and tinted toward Slate Canvas (not pure black). Keep the shadow vocabulary to no more than two steps when added.

## 5. Components

Components feel like physical tools: small radii, clear borders, color-swap (not glow) on hover. The aim is "honest and tactile": the affordance is obvious, the state is unambiguous, the feedback is immediate.

### Buttons

Three button kinds, each with a clear job.

- **Tool button** (`.tool-btn`, in left toolbar): Slate Elevated background, Text Secondary copy, 6px radius (`rounded.md`), 34px tall. Active state: Workshop Blue background, Pure White copy. Hover: Slate Border background, Text Primary copy. Used for editor mode switching (paint, select, place spawn).
- **Toolbar action** (`.toolbar-action`, top bar): Slate Elevated background with Slate Border Strong 1px border, Text Primary copy, 4px radius (`rounded.sm`), 30px tall. Used for persistent actions: Play, Export, Import URL, Demos. The border distinguishes them from contextual tool buttons.
- **Primary action** (e.g. `.pm-create-btn`): Workshop Blue background, Pure White copy, 6px radius. Hover: Workshop Blue Deep. Used at the moment a user commits an irreversible decision (Create level).
- **Action role buttons** (`.generate-btn`, `.process-btn`, `.preview-btn`): Each uses its action role color as background with Slate Canvas as text color, 6px radius, full-width. The contrast is intentional: the dark text on saturated background reads as a tactile keycap.
- **Danger button** (`.confirm-btn-delete`): Action Danger background, Pure White copy, 6px radius. Hover: Action Danger Deep.
- **Ghost button** (`.confirm-btn-cancel`): Slate Elevated background, Text Secondary copy. The unstressed twin of any destructive action.

**Hover transitions** are 150ms ease-out, color and background only. Never animate radius, padding, or transform. **Never** glow.

### Chips (Layer Switcher)

The BG / GAME / FG layer switcher uses chip semantics:

- **Style:** Transparent background at rest, Text Tertiary copy, 3px radius (`rounded.xs`), 28px tall, 600 weight uppercase 11px with `0.05em` letter-spacing.
- **Hover:** Slate Border background, Text Primary copy.
- **Active:** Workshop Blue background, Pure White copy.

The chip group sits inside a Slate Canvas container with 2px padding, giving the segmented control its boundary without an explicit outer border.

### Cards / Containers

The system minimizes card use; most regions are panels framed by hairline borders, not stacked cards. Two card patterns exist:

- **Modal** (`.modal`, `.modal-panel`): Slate Surface background, 8px radius (`rounded.lg`), 24px padding. Min-width 480px (480-640px), max-height 80vh with internal scroll. Sits over a Slate Canvas-tinted scrim.
- **Confirm dialog** (`.confirm-dialog`): Slate Surface background, 10px radius (`rounded.xl`) (the only XL radius in the system, deliberate to differentiate moment-of-decision from regular modals), 20px 24px padding, min-width 260px, centered text.

**No nested cards.** Drift in `BrowseDemosDialog` (currently uses `#1a1a2e` as a background and bordered list rows) is a refactor target.

### Inputs / Fields

- **Style:** Slate Canvas background (deeper than the surface that contains them), Slate Border 1px, 6px radius (`rounded.md`), 8px 10px padding, Text Primary copy, 11px size, `font-family: inherit`.
- **Focus:** Slate Border swaps to Workshop Blue. No glow halo, no `box-shadow` ring. The single-pixel border color change is the focus signal.
- **Placeholder:** Text Muted.
- **Disabled:** opacity 0.4, cursor not-allowed (current `.pm-create-btn:disabled` pattern).

### Sliders

- **Track:** Slate Border (`#2a3544`), 4px tall, 2px radius.
- **Thumb:** Workshop Blue, 14px circle, no border. The thumb's accent color reinforces One Accent Rule.

### Color Swatches

- **Idle:** 22px square, 4px radius, transparent border.
- **Active:** Pure White 2px border (the one place pure white earns a non-text role: a saturated swatch needs maximum contrast against any color it represents).

### Layer / Layer Item

The layer panel uses a different chip variant:

- 6px 8px padding, Slate Elevated background, transparent left border with 3px stripe in the layer's own color, 4px radius. **Note:** this is the only sanctioned use of a side stripe in the system; it carries information (layer color identity), it is not decoration. Outside this exact context, side stripes are forbidden (see Don'ts).

### Settings Modal Drift

`SettingsModal.tsx` currently uses a separate dark vocabulary (`#1e1e1e`, `#eee`, `#888`, `#444`). This is documented drift, not canon. Future work should migrate it to the Slate ramp + Body/Body Small typography.

## 6. Do's and Don'ts

### Do
- **Do** treat the canvas as the protagonist. Chrome stays cool-slate; the tile art carries chroma.
- **Do** use Workshop Blue (`#3b7ddd`) as the only chrome accent. Reserve action role colors for their semantic affordances.
- **Do** keep neutrals tinted toward workshop blue (every Cool Slate value carries a hint of the brand hue).
- **Do** size body chrome at 11-13px. Editor density is intentional.
- **Do** track labels at 10px uppercase, `0.05em` letter-spacing.
- **Do** swap colors on hover; transition `background-color` and `color` over 150ms.
- **Do** rely on hairline 1px Slate Borders to separate regions. They are the system's depth.
- **Do** name the registers in copy: "Generate," "Play," "Export," "Demos." Direct, active, no marketing words.

### Don't
- **Don't** build a generic SaaS dashboard. No hero-metric tiles, no big-number-small-label cards, no identical-card grids. (Anti-reference from PRODUCT.md.)
- **Don't** style anything as AI-startup chrome. No iridescent gradients, no sparkle icons, no animated glow during AI generation, no "powered by AI" badging. The AI is plumbing. (Anti-reference from PRODUCT.md.)
- **Don't** drift toward web3/crypto aesthetics. No neon-on-black, no terminal-green text, no glowing borders. (Anti-reference from PRODUCT.md.)
- **Don't** copy corporate game studio chrome. No faux-3D bevels, no AAA-launcher splash, no marketing chrome inside the editor. (Anti-reference from PRODUCT.md.)
- **Don't** use `#000` or `#fff` as backgrounds or surfaces. Pure White is text-on-accent only; pure black is forbidden.
- **Don't** introduce new dark neutrals (`#1a1a2e`, `#1e1e1e`, `#333`, `#444`). Use the Cool Slate ramp. The drift in `BrowseDemosDialog.tsx` and `SettingsModal.tsx` is what to clean up, not a pattern to copy.
- **Don't** use `border-left` or `border-right` >1px as a colored stripe. The single sanctioned exception is the layer panel, where the stripe carries information.
- **Don't** use `background-clip: text` for gradient text. Emphasis is weight, size, or accent color, not decoration.
- **Don't** add box-shadows for ambient depth. Lift is a response to action, not a default treatment.
- **Don't** animate `transform`, `width`, `height`, `padding`, or `margin`. Animate `background-color`, `color`, `opacity`, `border-color`. Never ease-in-out for state; ease-out only.
- **Don't** introduce a custom web font in MVP. System sans is canonical until a marketing surface forces the question.
- **Don't** write em dashes or "--" anywhere in UI copy or documentation. Use commas, colons, semicolons, or periods.
- **Don't** use emoji in chrome, copy, or documentation.

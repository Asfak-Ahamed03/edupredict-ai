# EduPredict design system

**Mode:** Operate. Teachers are mid-task between classes, so the interface should disappear into the work.
**Thesis:** a caseload, not a scoreboard. The first screen answers "who do I talk to this week, and why?"
**Scene:** a lecturer at a laptop in a staff room in daylight, sometimes checking on a phone in a corridor. That's why the UI is light.

## Colour (Restrained: tinted neutrals plus one action colour)

| Token | Value | Job |
|---|---|---|
| `canvas` | `#f4f5f2` | Page ground (grey-green paper) |
| `surface` | `#ffffff` | Panels, inputs |
| `panel` | `#eceeea` | Second neutral layer: sidebar, chips, avatars |
| `line` / `line-strong` | `#dfe2dc` / `#c7ccc4` | Dividers / control borders |
| `ink` / `ink-2` / `ink-3` | `#131a18` / `#46514c` / `#66706b` | Text, secondary text, meta (all ≥4.5:1 on surface) |
| `accent` | `#17594a` spruce | **Actions, selection and focus only** |
| `high` (+ `-soft`, `-line`) | `#b3361d` clay | Needs attention, values outside the usual range |
| `medium` (+ `-soft`, `-line`, `-mark`) | `#8a5a06` text, `#b97c12` mark | Watch |
| `low` (+ `-soft`, `-mark`) | `#56625d` | No current flag. **Deliberately neutral, not green**: no flag is not a grade |
| `success` | `#2f6b3a` | Completed interventions, successful imports |

Rules: risk colours only ever mean risk. Spruce never decorates. Red text is for values outside the usual range, never for whole panels.

## Type

One family: **Geist Variable** (self-hosted via `@fontsource-variable/geist`).
Fixed rem scale, no fluid type: 11 · 12 · 13 · 14 (body) · 15 · 16 (section titles) · 20 · 24/28 (page titles) · 40–48 (login headline only).
Headings use `text-wrap: balance` and −0.015em tracking. All numbers use `.tabular`.

## Shape and depth

- Radius: 8px controls (`rounded-control`), 12px panels (`rounded-panel`), full for pills and avatars.
- Shadows always have an offset and soft blur: `shadow-panel` (resting), `shadow-raised` (tooltips), `shadow-overlay` (drawer, toasts).
- Never nest panels. Inside a panel, separate with `border-line` dividers or a `#f8f9f7` band.

## Components (`src/components`)

- `Button` / `buttonClass()` in primary, secondary and ghost variants, sizes sm (32px) and md (40px). Every button has hover, press (`scale(.97)`), focus, disabled and loading states.
- `RiskPill`, `RiskDot` use the risk vocabulary. Probabilities never show 0% or 100% (`formatProb`).
- `field`: one style for every input, select and textarea (hover, focus ring, `aria-invalid`, disabled).
- `Skeleton`, `EmptyState` (teaches the next step), `ErrorState` (retry), `Notice` (info, warning, error).
- `PageHeader`, `SectionTitle`, `FieldLabel`, `Avatar`, `Logo`, `Kbd`.

## Layout

- Desktop: 248px sidebar (`panel` layer) and content up to 1180px wide.
- Below `lg`: sticky top bar plus a native `<dialog>` drawer (focus trap and Esc built in).
- Detail pages: main column plus a sticky 320–340px rail for facts and actions. The rail drops below the main column on mobile.
- Tables become stacked rows below `md`. The caseload row keeps the name, estimated risk and drivers visible at 390px.

## Admin surfaces

- **Overview** leads with one sentence set large: how many students who need attention have no support logged yet, followed by the list to act on. No stat-tile row.
- **Risk mix** (`components/admin.tsx`): a 100% stacked bar with printed counts underneath, so it never relies on colour alone.
- **Coverage**: "n of m supported" with a success or clay dot.
- Destructive actions such as deactivating an account use a two-step button that disarms after 4 s, not a modal.
- Create forms sit in the right rail. On small screens a header button jumps to them.

## Motion

From Emil Kowalski's guidance: `--ease-out: cubic-bezier(0.23,1,0.32,1)`, `--ease-drawer: cubic-bezier(0.32,0.72,0,1)`.

| What | Motion |
|---|---|
| Button press | `scale(.97)`, 160ms |
| Hover colour changes | 150ms |
| Route change | fade + 4px rise, 220ms, once |
| Drawer | slide in, 300ms drawer curve |
| Row chevron | 2px nudge on hover |
| Loading | skeleton shimmer, no spinners in content |

Motion only shows a change of state. No scroll reveals, no staggered page loads. `prefers-reduced-motion` turns it all off.

## Refused on purpose

A row of identical stat tiles (replaced by one distribution strip that also filters the list), eyebrow labels, a coloured bar down one side of a card, gradient text, decorative glass, emoji icons, monospace as decoration (it's only used for spreadsheet column names), and `window.prompt` (replaced by inline forms).

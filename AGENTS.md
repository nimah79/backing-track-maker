# Agent guide — Backing Track Maker

This repository is a **Next.js** (App Router) app: a chord-chart editor with **iReal** import/export, **SoundFont** playback, drum loops, and MP3 render. Much of the interaction model lives in a large imperative module (`src/lib/chord-chart/chart-app.ts`) bridged to **React** via stable DOM ids, `ChordChartUiBridge`, and small client components.

Use this file when changing UI, audio, or chart behavior.

---

## Hard rules (follow in all new work)

### `useEffect` is forbidden

Do **not** add `useEffect` (or `useLayoutEffect`) in new code. Do **not** expand reliance on effects in refactors.

Prefer instead:

- **Events and callbacks** — `onClick`, `onChange`, `onOpenChange`, form actions, etc.
- **Ref callbacks** — `ref={(el) => { … }}` for one-time DOM wiring when the tree commits.
- **Server data** — Server Components, `fetch` in RSC, Route Handlers, Server Actions.
- **External stores** — `useSyncExternalStore` when you must subscribe to non-React state (use sparingly).
- **Imperative module APIs** — extend `chart-app` or the bridge with explicit functions called from handlers rather than “reacting” from an effect.

**Note:** Some existing files still use `useEffect` (e.g. bridge registration). When you touch those areas, **remove** effects if you can do so safely; do not add new ones elsewhere.

### Prefer shadcn-style UI

Use primitives under `src/components/ui/` (Button, Dialog, Slider, Select, Checkbox, Card, etc.) and patterns consistent with **shadcn/ui** + **Radix**. Add new surfaces with the same stack (Tailwind, `cn()`, CVA variants) instead of ad hoc HTML/CSS.

### Tailwind CSS — preferred utilities

Prefer **idiomatic Tailwind** over ad hoc lengths in class names:

- **Breakpoints** — Use the framework’s responsive prefixes (`sm:`, `md:`, `lg:`, `xl:`, `2xl:`) and `max-*` variants (e.g. `max-lg:`) instead of raw media queries or one-off `rem`/`px` widths in arbitrary values when a standard breakpoint fits.
- **Spacing and sizing** — Prefer the **theme scale** (`p-4`, `gap-2`, `w-full`, `max-w-md`, `text-sm`, `rounded-md`, etc.) instead of arbitrary `rem`/`px` values like `p-[1.25rem]` or `text-[14px]` unless there is a clear design reason (e.g. matching a non-Tailwind spec).
- **Arbitrary values** — Use `[…]` only when the design token scale is insufficient; keep them rare and consistent with surrounding code.

Global “paper” sheet CSS in `globals.css` may still use explicit `rem`/`px` where the chord strip is tuned by hand.

### CSS logical properties

Use **logical** properties and values for layout and spacing where appropriate, for example:

- `margin-inline`, `margin-block`, `padding-inline`, `padding-block`
- `inset-inline-start` / `inset-inline-end`, `inset-block-start` / `inset-block-end`
- `border-inline-*`, `border-block-*`, `min-inline-size`, `max-block-size`

**Exception:** the **chord measures** strip (`#measures`, `.measure-cell`, and related “sheet” layout) may keep **physical** directions (`left`/`right`, `width`, etc.) where the fixed horizontal strip design depends on it. Prefer logical properties everywhere else (toolbar, dialogs, global layout).

### Translatable text (i18n)

All **user-visible strings** (labels, buttons, dialogs, toasts, `aria-label`, `title`, status messages surfaced in React) must be written so they can be translated:

- No long-lived hardcoded English in components that ship to users; use a **message key** pattern or shared dictionary as the project’s i18n solution is introduced or extended.
- Avoid concatenating sentences with variables in a way that breaks grammar in other locales; use ICU-style placeholders or per-locale templates when the i18n library is chosen.
- Keep **technical log identifiers** and file paths in English if they are not user-facing.

Until a single i18n package is wired for the whole app, centralize copy in dedicated modules (e.g. `messages/en.ts`) and import from there so extraction/translation is straightforward.

### React and Next.js best practices

- **App Router** — Prefer Server Components by default; use `"use client"` only where browser APIs, Radix, or local interactivity require it.
- **Data and mutations** — Prefer server-side fetching and mutations for anything that should be persistent or authoritative; keep client state for true UI/ephemeral concerns.
- **Bundling** — Avoid pulling heavy or Node-only code into client components unless necessary.
- **Accessibility** — Preserve Radix primitives’ semantics; don’t strip labels, roles, or focus management.
- **TypeScript** — Match existing strictness in each file; improve types when you touch legacy `@ts-nocheck` areas rather than spreading `any`.

---

## Project mechanics (short)

- **Prebuild** inlines **lamejs** and bundles the Spessa synth worklet to `public/`.
- **Drum assets** are listed via `assets/drum-manifest.json` (regenerate with `npm run drums:manifest` when clips change).
- **Chart app** attaches to the DOM once; toolbar disabled state and dialog open state are synced through **`ChordChartUiBridge`** / **`patchToolbarDisabled`** so React and imperative code stay aligned.

---

## Tooling

- **Lint / format (use when developing):** **[Biome](https://biomejs.dev/)** is the project’s **JavaScript/TypeScript linter and formatter**. Run `npm run lint` before committing; use `npm run format` (or your editor’s Biome integration) to apply fixes. Do not introduce ESLint/Prettier for this repo unless the team explicitly migrates.
- **Build:** `npm run build` (runs prebuild automatically).

When in doubt, keep changes small, match surrounding patterns, and avoid drive-by refactors unrelated to the task.

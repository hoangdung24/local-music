# CloudPulse Music — Design System (Operate Mode)

## Surface Mode & Visual Direction
- **Mode:** Operate (personal music utility — scanability, speed, earned familiarity, zero visual noise).
- **Theme:** Dark Mode (OLED) — Audio + Play Green (`design-system/cloudpulse-music/tokens.css`).
- **Typography:** Single self-hosted sans-serif family (`Poppins`, bundled via `@fontsource/poppins`) across headings, buttons, track rows, and labels. Fixed `rem` scale (`1.125–1.2` step ratio), `text-wrap: balance` on headings, and `font-variant-numeric: tabular-nums` on durations, file sizes, and sync counters.

## Color & Contrast Tokens
- `--color-background`: `#0F0F23` (primary canvas)
- `--color-card`: `#1B1B30` (sidebar, player bar, cards, dialogs)
- `--color-muted`: `#27273B` (hover rows, inputs, progress tracks)
- `--color-primary`: `#1E1B4B` / `--color-secondary`: `#4338CA` (selected nav & active filter states)
- `--color-accent`: `#22C55E` (`--color-on-accent: #0F172A`) — reserved strictly for primary Play CTA, active playback progress, and Synced status.
- `--color-foreground`: `#F8FAFC` (18.2:1 on `#0F0F23`) / `--color-muted-foreground`: `#94A3B8` (6.4:1 on `#1B1B30`).
- `--color-border`: `#312E81`
- `--color-destructive`: `#EF4444` (`--color-on-destructive: #000000` or `#FFFFFF` on dark tinted surfaces)
- `--color-ring`: `#FFFFFF` (2px `:focus-visible` ring)

## Craft & Accessibility Rules
1. **Elevation once:** Declare border *or* shadow, never both stacked. No nested cards, no zero-offset neon glows, no one-sided accent bars, no eyebrow/kicker labels.
2. **Icons:** Strictly `lucide-react` SVG icons (`1.75px` stroke). Decorative icons get `aria-hidden="true"`; icon-only buttons get explicit `aria-label`. Never use emojis as UI icons.
3. **Interactive states:** Every control implements default, hover, focus-visible, active, disabled, loading, and error states.
4. **Touch & Safe Areas:** Minimum `44×44px` touch targets on mobile with `>= 8px` spacing, `env(safe-area-inset-*)` clearance, and `scroll-padding-bottom` matching the persistent Player Bar.
5. **Status cues:** Always pair color with an icon and text cue (e.g., Synced, Offline, Downloading, Error).
6. **Motion:** Compositor-friendly (`transform`, `opacity`, `background-color`, `color`, `150–250ms`), wrapped in `@media (prefers-reduced-motion: no-preference)`.

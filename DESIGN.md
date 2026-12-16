# CloudPulse Music — Design System (Operate Mode)

## Surface Mode & Visual Direction
- **Mode:** Operate (personal music utility — scanability, speed, earned familiarity, zero visual noise).
- **Theme:** Victoria's Secret Editorial Luxury Light Theme (`design-system/cloudpulse-music/tokens.css`) — stark runway black, crisp gallery white, soft porcelain-blush surfaces, and signature rose-pink accents.
- **Typography:** Single self-hosted sans-serif family (`Poppins`, bundled via `@fontsource/poppins`) across headings, buttons, track rows, and labels. Fixed `rem` scale (`1.125–1.2` step ratio), `text-wrap: balance` on headings, and `font-variant-numeric: tabular-nums` on durations, file sizes, and sync counters.

## Color & Contrast Tokens
- `--color-background`: `#FFFFFF` (primary gallery canvas)
- `--color-card`: `#FFF9FB` (porcelain-blush sidebar, player bar, cards, dialogs)
- `--color-muted`: `#F8EDF1` (pale blush hover rows, inputs, progress tracks)
- `--color-primary`: `#FCE6EE` (`--color-on-primary: #141112` — blush pink active nav & selected tracks)
- `--color-secondary`: `#141112` (`--color-on-secondary: #FFFFFF` — editorial black borders & secondary CTAs)
- `--color-accent`: `#C91D54` (`--color-on-accent: #FFFFFF` — signature VS rose-pink for Play CTA, active progress, and Synced status; 5.54:1 on `#FFFFFF`, 4.71:1 on `#FCE6EE`)
- `--color-foreground`: `#141112` (18.7:1 on `#FFFFFF`) / `--color-muted-foreground`: `#62555A` (7.1:1 on `#FFFFFF`, 6.1:1 on `#F8EDF1`)
- `--color-border`: `#E8D4DC` (rose-taupe hairline border)
- `--color-destructive`: `#B91C1C` (`--color-on-destructive: #FFFFFF`, 6.47:1 on `#FFFFFF`)
- `--color-ring`: `#141112` (2px `:focus-visible` ring)

## Craft & Accessibility Rules
1. **Elevation once:** Declare border *or* shadow, never both stacked. No nested cards, no zero-offset neon glows, no one-sided accent bars, no eyebrow/kicker labels.
2. **Icons:** Strictly `lucide-react` SVG icons (`1.75px` stroke). Decorative icons get `aria-hidden="true"`; icon-only buttons get explicit `aria-label`. Never use emojis as UI icons.
3. **Interactive states:** Every control implements default, hover, focus-visible, active, disabled, loading, and error states.
4. **Touch & Safe Areas:** Minimum `44×44px` touch targets on mobile with `>= 8px` spacing, `env(safe-area-inset-*)` clearance, and `scroll-padding-bottom` matching the persistent Player Bar.
5. **Status cues:** Always pair color with an icon and text cue (e.g., Synced, Offline, Downloading, Error).
6. **Motion:** Compositor-friendly (`transform`, `opacity`, `background-color`, `color`, `150–250ms`), wrapped in `@media (prefers-reduced-motion: no-preference)`.

---
name: Victoria's Secret Vietnam (victoriassecret.com/vn/)
description: Editorial luxury lingerie & beauty design system built on crisp white gallery space, blush-pink signature CTAs, deep plum ink, and high-contrast runway black.
colors:
  blush-pink: "#f4c6cf"
  blush-soft: "#f9e2e7"
  blush-hover: "#f7d4db"
  plum-noir: "#4e3844"
  plum-muted: "#7a6a73"
  wcag-rose: "#d91560"
  berry-promo: "#af5071"
  berry-tint: "#d8abbb"
  champagne-gold: "#d4b073"
  champagne-light: "#f4ebdd"
  champagne-border: "#ede4d3"
  oat-pill: "#faf5ef"
  pink-crimson: "#b90022"
  pink-magenta: "#dd0da2"
  pure-white: "#ffffff"
  surface-snow: "#f9f8f9"
  surface-alabaster: "#f7f7f8"
  surface-mist: "#f5f5f6"
  hairline-sand: "#e0dad5"
  border-stone: "#958f8f"
  ink-taupe: "#605858"
  ink-espresso: "#221d1d"
  pure-black: "#000000"
  status-positive: "#8cc24a"
  status-warning: "#d4b073"
  status-error: "#ce2b21"
typography:
  display:
    fontFamily: "VictoriaTwoDisplay, 'Times New Roman', serif"
    fontSize: "2.74rem"
    fontWeight: 400
    lineHeight: 1.186
    letterSpacing: "0em"
  display-mobile:
    fontFamily: "VictoriaTwoDisplay, 'Times New Roman', serif"
    fontSize: "1.71rem"
    fontWeight: 400
    lineHeight: 1.17
    letterSpacing: "0em"
  headline:
    fontFamily: "'Public Sans', PublicSans, Helvetica, Arial, sans-serif"
    fontSize: "1.52rem"
    fontWeight: 600
    lineHeight: 1.48
    letterSpacing: "0.04em"
  title:
    fontFamily: "'Public Sans', PublicSans, Helvetica, Arial, sans-serif"
    fontSize: "1.068rem"
    fontWeight: 400
    lineHeight: 1.404
    letterSpacing: "0.04em"
  editorial-cta:
    fontFamily: "Calibre, 'Libre Franklin', Helvetica, Arial, sans-serif"
    fontSize: "0.844rem"
    fontWeight: 600
    lineHeight: 1.185
    letterSpacing: "0.08em"
  body:
    fontFamily: "'Public Sans', PublicSans, Helvetica, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.667
    letterSpacing: "0.04em"
  label:
    fontFamily: "'Public Sans', PublicSans, Helvetica, Arial, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: 1.545
    letterSpacing: "0.04em"
  nav-link:
    fontFamily: "'Public Sans', PublicSans, Helvetica, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.667
    letterSpacing: "0.16em"
  pink-nav:
    fontFamily: "PinkSans, 'Arial Narrow', Helvetica, Arial, sans-serif"
    fontSize: "1.2015rem"
    fontWeight: 400
    lineHeight: 1.456
    letterSpacing: "0.08em"
rounded:
  none: "0px"
  input: "2px"
  control: "3px"
  card: "10px"
  swatch: "20px"
  pill: "9999px"
spacing:
  grid-col-gap: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
  3xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.blush-pink}"
    textColor: "{colors.plum-noir}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0px 24px"
  button-primary-hover:
    backgroundColor: "{colors.blush-hover}"
  button-pink-cta:
    backgroundColor: "{colors.pink-crimson}"
    textColor: "{colors.pure-white}"
    typography: "{typography.editorial-cta}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "12px 48px"
  button-filter-pill:
    backgroundColor: "{colors.oat-pill}"
    textColor: "{colors.ink-espresso}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "30px"
    padding: "6px 12px 6px 8px"
  input-search:
    backgroundColor: "{colors.surface-snow}"
    textColor: "{colors.ink-taupe}"
    rounded: "{rounded.input}"
    height: "48px"
    padding: "18px 40px 8px"
  select-qty:
    backgroundColor: "{colors.champagne-light}"
    textColor: "{colors.ink-espresso}"
    rounded: "{rounded.control}"
    height: "48px"
    width: "68px"
    padding: "0px 16px 0px 20px"
  card-category-tile:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.ink-espresso}"
    rounded: "{rounded.card}"
    width: "120px"
  card-product:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.ink-espresso}"
    rounded: "{rounded.none}"
    width: "293.5px"
---

# Design System: Victoria's Secret Vietnam

## Overview
**Creative North Star: "The Editorial Boudoir"**

Victoria's Secret Vietnam (`victoriassecret.com/vn/`, powered internally by the **Prism** design token architecture) pairs high-fashion magazine editorial restraint with tactile, conversion-focused e-commerce precision. Pure white gallery space and hairline-separated 4-column product photography dominate the canvas, allowing garment silhouettes and skin tones to carry visual weight without decorative chrome or drop shadows.

Warmth and brand signature arrive through disciplined blush-pink (`#f4c6cf`), deep plum-noir (`#4e3844`), and warm champagne-cream (`#f4ebdd` / `#faf5ef`) surfaces rather than heavy gradients or saturated fills. Under the **PINK** sub-brand (`/vn/pink`), the tone pivots sharper and sportier: condensed `PinkSans` uppercase navigation, runway black (`#000000`), and punchy crimson (`#b90022`) hero CTAs replace soft blush and serif elegance.

**Key Characteristics:**
- **Zero-shadow flat hierarchy:** Structural separation relies on whitespace, `2px` hairline product grids, and `1px` borders (`#e0dad5`, `#ede4d3`, `#958f8f`) rather than box shadows.
- **Tri-voice typography:** `VictoriaTwoDisplay` serif for romantic campaign headlines, `Public Sans` for clean tracked UI/navigation, and `Calibre` for editorial captions and promo CTAs.
- **Blush-on-Plum primary conversion:** Signature `ADD TO BAG` and checkout CTAs pair `#f4c6cf` fills with `#4e3844` uppercase text at a consistent `48px` height and subtle `3px` corner radius.
- **Multi-page coverage (15 audited pages + mobile):** Synthesized from live computed styles across Homepage (desktop `1440×900` & mobile `390×844`), Bras PLP, Panties PLP, Lingerie PLP, Beauty PLP, PINK sub-brand, New Arrivals, Sale, Apparel PDP, Beauty PDP, Search Results, Shopping Bag/Checkout, Account Sign In, Email Signup, and Terms & Editorial.

---

## Colors
An airy neutral canvas (`#ffffff` to `#f5f5f6`) anchored by espresso ink (`#221d1d`), softened by signature blush pink and warm champagne highlights.

### Primary
- **Blush Pink (`#f4c6cf`):** Primary conversion button fill (`ADD TO BAG`, `SIGN IN`, `CONTINUE`, `SUBMIT`), paired exclusively with Plum Noir text.
- **Soft Blush (`#f9e2e7`):** Secondary header announcement bar background (`FREE DELIVERY…`) and gentle promotional surfaces.
- **Blush Hover (`#f7d4db`):** Hover/active state shift for primary Blush Pink buttons.
- **WCAG Rose (`#d91560`):** High-contrast focus ring (`--color-focus-main-rgb`) and accessible pink accent where `#f4c6cf` lacks contrast.

### Secondary
- **Plum Noir (`#4e3844`):** Primary button ink, review links, size-chart triggers, accordion headers, and search filter-pill borders (`1px solid #4e3844`).
- **Plum Muted (`#7a6a73`):** Secondary hover state (`--secondaryHover`) for plum interactive text and borders.

### Tertiary
- **Berry Promo (`#af5071`):** Promotional callout copy on product cards (`Limited Time Offer`) and sale highlights.
- **Champagne Light (`#f4ebdd`) & Oat Pill (`#faf5ef`):** Quantity `<select>` background (`#f4ebdd`), social-proof ribbon, and `Filter & Sort` pill / carousel button fills (`#faf5ef`).
- **Champagne Border (`#ede4d3`):** Warm `1px` border framing horizontal style-category carousel tiles (`120px` wide).
- **PINK Sub-brand Accents (`#b90022` & `#dd0da2`):** Crimson hero CTA fill (`Shop the Latest` on `/vn/pink`) and high-energy magenta highlight token (`--highlightOne` on PINK).
- **Semantic Status:** Positive (`#8cc24a`), Warning / Loyalty Gold (`#d4b073` / `#c79856`), Error (`#ce2b21`).

### Neutral
- **Pure White (`#ffffff`) & Snow (`#f9f8f9`):** Primary page background (`#ffffff`) and recessed search/sign-in input fill (`#f9f8f9`).
- **Alabaster (`#f7f7f8`) & Mist (`#f5f5f6`):** Top utility announcement bar and footer neutral surfaces.
- **Hairline Sand (`#e0dad5`) & Stone (`#958f8f`):** PDP size-tile borders (`#e0dad5`) and form input / unselected swatch borders (`#958f8f`).
- **Taupe (`#605858`), Espresso (`#221d1d`), & Pure Black (`#000000`):** Muted metadata/placeholders (`#605858`), universal body/nav ink (`#221d1d`), and editorial/PINK high-contrast black (`#000000`).

### Named Rules
**The Blush-on-Plum Conversion Rule.** Reserve Blush Pink (`#f4c6cf`) fills with Plum Noir (`#4e3844`) text for primary `48px` conversion CTAs (`ADD TO BAG`, `SIGN IN`, `CONTINUE`) so interactive actions feel unmistakably Victoria's Secret without competing with editorial photography.

**The Flat Grid Rule.** Product cards sit directly on `#ffffff` separated by a `2px` column gap (`32px` row gap) with `0px` border radius and `none` box shadow—never wrap PLP product cards in tinted boxes or elevated cards.

---

## Typography
**Display / Body / Label Fonts:** `VictoriaTwoDisplay, "Times New Roman", serif` for campaign display statements; `'Public Sans', PublicSans, Helvetica, Arial, sans-serif` (weights `200`, `300`, `400`, `600`, `700`, `800`) for UI, navigation, forms, and long-form prose; `Calibre, "Libre Franklin", Helvetica, Arial, sans-serif` for editorial captions and promo CTAs; `PinkSans, "Arial Narrow", sans-serif` exclusively on `/vn/pink` navigation.

### Hierarchy
- **Display Desktop (`43.84px` / `52px` lh, weight `400`, `VictoriaTwoDisplay`):** Full-bleed campaign feature headlines (`30.3px` / `36.75px` on secondary hero overlays; scales to `27.37px` / `32px` and `21.29px` / `26.25px` on `390px` mobile).
- **Headline — PLP & Editorial (`24.32px` / `36px` lh, weight `600`, tracking `0.96px`, `Public Sans`):** Category page `h1` (`Bras`, `Panties`, `Lingerie`, `Beauty`, `New Arrivals`, `Sale`); Legal `h1` drops to weight `400`.
- **Headline — Search (`24px` / `29px` lh, weight `400`, tracking `1.44px`, `Public Sans`):** Search results `h1`.
- **Title — PDP & Bag (`17.09px` / `24px` lh, weight `400` PDP / `600` Bag, tracking `0.68px`, `Public Sans`):** Product detail titles and Shopping Bag heading.
- **CTA & Accordion Label (`15.19px` / `20px` lh, weight `600`, tracking `1.22px`, `Public Sans`):** Primary `48px` buttons (`ADD TO BAG`, `CONTINUE`), `View Size Chart`, and PDP accordions (`COMPOSITION`, `INGREDIENTS`).
- **Nav Link — Core VS (`12px` / `20px` lh, weight `400`, tracking `1.92px`, uppercase, `Public Sans`):** Top-level desktop navigation; **PINK** overrides to `19.22px` / `28px` lh, tracking `1.54px` in `PinkSans`.
- **Body & Legal Prose (`12px` / `20px` lh, weight `300`–`400`, tracking `0.44px`–`0.48px`, `Public Sans`):** PDP descriptions, form helper copy, and legal pages; base `<body>` defaults to `11px` / `17px` lh (`0.44px` tracking).
- **Micro Label & Promo (`9.48px`–`10.67px` / `12px`–`16px` lh, tracking `0.48px`–`1.71px`, `Public Sans`):** Footer column headers (`10.67px` weight `600`), PDP `ABOUT THIS PRODUCT` (`10.67px` weight `800`), search filter pills (`9.48px` weight `600`), and `Limited Time Offer` promo labels (`9.48px` `#af5071`).

---

## Layout
A `1440px` full-bleed editorial outer frame paired with a centered `1180px` commerce container.
- **Desktop Grids:** PLP 4-column product grid spans `1180px` (`293.5px` per card, `2px` horizontal gap, `32px` vertical row gap). PDP splits into a left 2-up image gallery and a `413px` right-hand purchase column. Form pages use `408px` (Sign In) or `620px` (Email Signup) single-column widths.
- **Header & Footer Heights:** Desktop header measures `299.4px` (with promo banners) or `257.4px` (utility pages), collapsing to `174px` on `390px` mobile. Desktop footer is `332px` tall, expanding to `505.6px` accordion rows (`48px` per row, `20px` horizontal gutters) on mobile.
- **Breakpoints:** Key responsive thresholds at `320px`, `425px`, `640px`, `768px` (mobile-to-tablet/drawer switch), `1024px`, `1200px` (`1180px` container lock), `1280px`, `1536px`, and `1920px`.

---

## Elevation & Depth
Surfaces are **flat**—page sections, product cards, and inputs rely on tonal contrast (`#ffffff` vs `#f9f8f9` vs `#f5f5f6`) and `1px` hairline borders rather than drop shadows.

**Shadow Vocabulary:**
- **Unselected Swatch Ring (`0px 0px 0px 0.5px #958f8f`):** Crisp hairline ring framing `20px` circular color swatches.
- **Active Swatch Double-Ring (`0px 0px 0px 3px #f9f8f9, 0px 0px 0px 4px #221d1d`):** `3px` snow-white inner gap plus `1px` espresso outer ring marking the selected color.
- **Floating Chat FAB (`0px 1px 4px 0px #000000`):** The single lifted element on the page (`34px × 34px` `#000000` circle anchored bottom-right).

**The Hairline Over Shadow Rule.** Never add ambient card shadows to product tiles or form containers; reserve `box-shadow` strictly for circular swatch selection rings and floating utility triggers.

---

## Shapes
Sharp rectangular photography meets subtly softened interactive controls and pill-shaped utility chips.
- **`0px` (Sharp):** Full-bleed campaign banners, PLP product cards (`293.5px × 507–526px`), and header divider bars.
- **`2px` (Crisp Micro-bevel):** Text inputs (`48px` height), country `<select>` dropdowns, and header search fields.
- **`3px` (Subtle Control):** Primary `48px` CTA buttons (`ADD TO BAG`, `SIGN IN`, `CONTINUE`, PINK `Shop the Latest`), `68px × 48px` quantity `<select>`, PDP size tiles (`1px solid #e0dad5`), and `32px`-tall search filter pills (`1px solid #4e3844`).
- **`10px` (Editorial Card):** Horizontal style-category carousel tiles (`120px` wide, `1px solid #ede4d3`, top image corners `10px 10px 0px 0px`).
- **`20px` / `9999px` (Circular & Pill):** `20px` circular PDP color swatches, `30px`-tall `Filter & Sort` oat pill (`#faf5ef`), `32px` carousel arrow circles (`rgba(255,255,255,0.7)`), and `50px` modal search pills.

---

## Components
- **Buttons:**
  - *Primary VS CTA (`ADD TO BAG` / `SIGN IN` / `CONTINUE`):* `48px` height, `3px` radius, `#f4c6cf` fill, `#4e3844` `15.19px` weight `600` text (`1.22px` tracking), `0px` shadow; shifts to `#f7d4db` on hover.
  - *PINK Campaign CTA (`Shop the Latest` / `Shop New Arrivals`):* `48px` height, `3px` radius, `12px 48px` padding, `#b90022` fill with `#ffffff` text (or `#ffffff` fill with `#000000` text), `13.5px` `Calibre` `600`.
  - *Filter & Sort Pill:* `30px` height, `9999px` radius, `6px 12px 6px 8px` padding, `#faf5ef` fill, `#221d1d` `11px` text.
  - *Search Filter Chips:* `32px` height, `3px` radius, `6px 8px` padding, `#ffffff` fill, `1px solid #4e3844`, `#4e3844` `9.48px` weight `600` text.
- **Navigation & Promo Bars:** Dual top announcement strips (`#f7f7f8` + `#f9e2e7` with `VIEW OFFERS` outlined button), brand-switcher tabs (`VICTORIA'S SECRET` | `VICTORIA'S SECRET PINK` underlined in `#221d1d`), and `12px` uppercase tracked primary links (`1.92px` tracking).
- **Product Cards:** `293.5px` wide, `0px` radius, `2px` grid gutter, top-left white pill badge (`Top Seller`) or wing icon, circular color swatches with `+N` overflow count, and `#af5071` `9.48px` `Limited Time Offer` promo text.
- **Swatches & Selectors:** `20px` circular color swatches grouped by fabric (`Lace`, `Novelty`) using double-ring active state; paired `68px × 48px` `#f4ebdd` quantity `<select>` next to `337px × 48px` `ADD TO BAG`.
- **Inputs & Search:** `48px` height, `2px` radius, `18px` top padding for floating label clearance, `16px` font size (prevents iOS zoom), `#f9f8f9` fill (search/sign-in) or `#ffffff` with `1px solid #958f8f` (signup).
- **Footer:** `#f5f5f6` / `#f7f7f8` neutral band (`332px` desktop height), `10.67px` weight `600` uppercase column headers (`HELP`, `ORDERS & RETURNS`) collapsing into `48px`-tall `22px` mobile accordions.

---

## Do's and Don'ts
### Do:
- **Do** use `16px` font size on all `<input>` and `<select>` controls (`48px` height, `2px` radius) to match the live forms and prevent mobile zoom.
- **Do** pair `#f4c6cf` primary CTA fills with `#4e3844` text (`ADD TO BAG`, `CONTINUE`, `SIGN IN`) and `#f7d4db` hover states.
- **Do** keep PLP product grids tight (`2px` column gap, `32px` row gap, `0px` card radius, `none` shadow) inside the `1180px` content frame.
- **Do** indicate selected swatches with the exact double-ring (`0px 0px 0px 3px #f9f8f9, 0px 0px 0px 4px #221d1d`) and focus rings with `#d91560`.

### Don't:
- **Don't** put `#ffffff` text on `#f4c6cf` (Blush Pink)—contrast fails WCAG AA; always use `#4e3844` (Plum Noir) or `#221d1d` (Espresso).
- **Don't** apply drop shadows to product cards, inputs, or modals; reserve `box-shadow` for swatch rings and floating utility buttons (`0px 1px 4px #000000`).
- **Don't** mix Core VS `VictoriaTwoDisplay` serif headlines with PINK's condensed `PinkSans` / `#b90022` palette on the same surface.
- **Don't** round product card images on PLP grids (`0px` radius); reserve `10px` radius for `120px` category carousel tiles and `9999px` for filter pills.

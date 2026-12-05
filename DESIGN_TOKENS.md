# Vikings Cyber Reference Tokens

Status: research and proposal only. No HEM source files have been changed.

## Source and Method

- Reference page: [vikings.vn](https://www.vikings.vn/), inspected in the browser on 2026-11-30.
- Stylesheets inspected: `/_next/static/css/e7ba1c3117b82713.css` and `/_next/static/css/0f9ae44f11a28a74.css`.
- Values below distinguish declared root tokens from component colors and utility classes; the compiled stylesheet contains many one-off product and campaign colors.
- The requested `design-system-extractor`, `playwright-verifier`, and `ui-ux-guidelines` skills were not found in `.agents/skills/` or `.claude/skills/`. Extraction used browser CSSOM/computed styles and the available `frontend-design`, `ui-ux-pro-max`, and `web-design-guidelines` instructions instead.

## Verified Tokens

| Role | Value | Evidence |
| --- | --- | --- |
| Page canvas | `#060606` | Computed `body` background; CSS body rule |
| Primary surface | `#0E0E0E` | Root `--primary-bg` |
| Secondary surface | `#111111` | Compiled `bg-menu-color` utility |
| Heading | `#FFFFFF` | Root `--title-color` |
| Supporting text | `#FFFFFF80` | Root `--content-color` (white at 50% opacity) |
| Content width | `1100px` | Root `--max-width` |
| Wider wrapper | `1530px` | `.wrapper` rule; `20px` horizontal padding |
| Page maximum | `1920px` | Computed stylesheet body rule |

### Accent Colors

These are confirmed in the compiled component utilities, not all global root tokens:

| Use | Value | Evidence / note |
| --- | --- | --- |
| Primary gold CTA | `#FCCE01` | `bg-golden`, CTA/reel controls |
| Bright yellow | `#FDD409` / `#FFC91F` | campaign and highlight utilities |
| Burnt orange | `#E88B15` | button, border and gradient utilities |
| Purple | `#7633FF` / `#9747FF` | brand/campaign accents and glow utilities |
| Red | `#F34646` / `#E83852` | component and status accents |
| Deep purple gradient | `#6B1DAA` to `#2A0F47` | campaign background utility |

The live page is not uniformly gold/red: it uses a near-black canvas, gold CTAs, and prominent purple campaign treatments. Keep gold as the proposed HEM action color; use purple sparingly for secondary emphasis, and retain red only where it supports HEM status or alert semantics.

## Typography

| Role | Family | Observed sizing / notes |
| --- | --- | --- |
| Body default | `Manrope Regular` | Computed body: `16px / 24px`, `0.5px` letter spacing |
| Content token | `Space Grotesk` | Root `--content-font`; compiled `font-content` utility |
| Display headings | `SVN-Tungsten Bold` | Root `--title-font`; a measured section heading was `36px / 36px` |
| Alternate display | `SVN-Tungsten Black` | Declared as a separate display face |
| Gaming accent | `Tektur` | Locally declared family; use for limited technical labels/numbers |
| Additional family | `SVN Gilroy` | Declared weights 200–900, including italic variants |

The compiled responsive type utilities include display sizes from `32px` through `100px`; observed breakpoint prefixes include `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, and `2xl` 1600px. Treat these as available utility steps, not a single prescribed heading scale.

## Layout and Spacing

- Main content uses a `1100px` root width; `.wrapper` expands to `1530px` with `20px` side padding, while the page caps at `1920px`.
- Large feature sections use responsive vertical spacing around `60px`, `70px`, and `80px`; the utility stylesheet also uses a compact `4px`–`48px` spacing rhythm.
- Feature storytelling alternates large venue images and copy; the esports space is a carousel/showcase rather than a repeated uniform card grid.
- The F&B area uses photo-led cards, compact uppercase item names, and a clearly separated VND price.
- Buttons and smaller content cards commonly use `4px`–`8px` radii; selected panels/dialogs use larger radii up to `12px`.
- Motion includes carousel transitions and short hover/transform effects; preserve reduced-motion support when adapting these patterns.

## Proposed Mapping to HEM Gaming

| HEM area | Vikings-inspired treatment | Existing content/behavior to preserve |
| --- | --- | --- |
| Header and navigation | Lean, high-contrast header; gold booking CTA; restrained secondary links | Existing anchors/routes, booking dialog and mobile navigation |
| Hero | Full-bleed HEM venue image or existing campaign artwork, darkened for legibility; strong HEM-specific headline and two clear CTAs | Existing HEM branding, booking entry point and real offer copy; do not reuse Vikings slogan or artwork |
| Space and hardware showcase | Asymmetric image/copy feature blocks with small spec badges | Existing venue photos, machine tiers, prices and known hardware only; do not claim 240–360Hz or certifications that HEM has not confirmed |
| Interactive PC map | Re-skin surfaces, labels and controls to the approved tokens | Keep SVG layout, all 40 machine positions, live API/Socket.IO state, filters, counters and booking behavior unchanged |
| Promotions | Gold-highlighted offer hierarchy with supporting dark/red accents | Existing top ticker and combo terms/prices |
| Food and drink | Image-led dark grid, uppercase names, clear prices | Existing menu names, prices and bill counter; use HEM-owned photos if available |
| Hiring/community/footer | High-contrast recruitment CTA and compact contact/social links | Existing hiring route, phone, Maps, Facebook and Zalo; do not add Discord until HEM has a confirmed invite URL |
| FAQ and arrival guide | Keep information dense and scannable with the new typography/surfaces | Existing Vietnamese answers, address and booking instructions |

## Approval Gate

This document records the proposed design direction only. No page, stylesheet, script, data, API, or routing changes have been made. Please approve or adjust:

1. Gold `#FCCE01` as the primary action accent, with purple `#7633FF` used sparingly and red reserved for HEM/status semantics.
2. The mapping above, especially the full-bleed hero using HEM-owned imagery and the asymmetric showcase blocks.
3. Use only currently verified HEM hardware claims and current real links; no invented refresh rates, certifications, or Discord invite.

After approval, the UI-only implementation can proceed while preserving all current data/API behavior.
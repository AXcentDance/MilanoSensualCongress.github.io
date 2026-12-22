---
trigger: always_on
---

# Homepage visual identity is mandatory

Every new website page must follow the same style and color palette as the
homepage so that Milano Sensual Congress has one coherent visual identity.
This applies to all page types, including news articles, guides, landing pages,
and forms, and equally to all five published language versions.

## Source of truth

Before designing or creating a page, inspect `index.html`, `it/index.html`,
`tailwind.config.js`, and `css/fonts.css`. Reuse the current homepage's visual
patterns and shared assets. A subpage with a different aesthetic is not a brand
reference. If the user changes the homepage's brand direction, follow that
updated direction on subsequent new pages.

## Required visual language

- **Official logo (owner approved 25 September 2026):** Use the supplied
  tricolor spires and pink/purple Milano Sensual Congress wordmark for the
  website, presentations, videos, and future congress materials. The rectangular
  logo is retired. The exact supplied source is
  `images/brand/milano-sensual-congress-official-logo-source.png`; web copies use
  the `milano-sensual-congress-official-` filenames. Rebuild size variants with
  `python3 scripts/build_official_logo.py`. Preserve the artwork, lettering,
  colors, and proportions. The older rectangular assets and color-flex SVG
  concepts are historical references, not current brand assets. See the
  [official logo notes](../../images/brand/milano-sensual-congress-official-logo-notes.md).

- **Browser favicon (owner requested 28–29 September 2026):** Use only the
  seven tricolour spires, with pyramid tops and lower stems extended to a
  symmetrical common baseline, on a transparent background. On 29 September
  the owner selected medium stems between the thin live icon and the bold
  preview, with less outside padding for legibility in tabs. Preserve alpha in
  the PNG and ICO exports. This favicon is separate from the full official logo;
  its source and export recipe are in the
  [official logo notes](../../images/brand/milano-sensual-congress-official-logo-notes.md#arrows-only-browser-favicon).

- **Palette:** Preserve the dark navy base (`brand.dark`, `#0f172a`), white/slate
  text, and the homepage's pink, purple, and indigo accents. The shared brand
  tokens are purple `#4c1d95`, pink `#be185d`, accent `#f43f5e`, and gold
  `#fbbf24`; use gold sparingly as on the homepage. Reuse the homepage's existing
  shades, gradients, and transparency treatments rather than inventing a new
  palette or changing the page to a light theme.
- **Typography:** Use self-hosted Inter for body copy, navigation, and controls,
  and Playfair Display for display headings, following the homepage's weights,
  scale, and use of italics. Do not introduce a different font pairing.
- **One site header on every page.** The homepage is the single source for the
  sticky header on all pages and in every language. This includes news, archives,
  forms, utility pages and the error page. Keep the same logo and home link,
  Weekend schedule, Hotel, Transfer, News, language selector and Book your pass action
  in the same layout. Use the same booking destination. Only translate labels,
  adapt links to existing page translations and mark the current page and language.
  Do not add page-specific menus or banners above the header.
- **Phone navigation.** Keep one row. Put a three-bar menu button at the top
  left, then the logo, language selector and booking button. Open the four navigation
  links in a dropdown without moving the page. Keep the links in the main row
  where they fit on larger screens. Never add a second navigation bar.
- **Header verification.** Edit the English homepage first. Run
  `python3 scripts/render_headers.py --language en`, rebuild the affected
  [critical CSS](performance.md#render-and-load) with
  `python3 scripts/inline_critical_css.py --language en`, then run
  `python3 scripts/check_page_contract.py --headers-only --language en`.
  At release, build the translated homepages first and omit the language filter.
  Check the closed header and open menus with touch and keyboard on phones,
  tablets and desktops. Keep the homepage footer styling and follow the
  [breadcrumb contract](breadcrumbs.md).
- **Buttons and controls:** Reuse the rounded primary CTA with the homepage's
  pink-to-purple gradient (`135deg`, `#ec4899` to `#8b5cf6`) and hover gradient
  (`#db2777` to `#7c3aed`). Match existing secondary buttons, links, and dark
  translucent form fields, with accessible keyboard focus states.
- **Layout and surfaces:** Match the homepage's container widths, spacing
  rhythm, rounded cards, translucent dark surfaces, subtle light borders,
  shadows, and restrained hover effects. Adapt content structure and reading
  width to the page's purpose while keeping this visual language recognizable.
- **Imagery and motion:** Keep imagery treatments, dark overlays, and animation
  consistent with the homepage. Preserve accessibility, reduced-motion support,
  and the project's performance requirements; do not copy effects that violate
  those requirements.

## Precedence and verification

A separate visual identity requires an explicit user instruction; use the
precedence in [AGENTS.md](../../AGENTS.md#precedence-and-scope).

Before considering a new page complete, compare it visually with the homepage
at mobile, tablet, and desktop widths (375, 768, and 1440px), and check equivalent
English styling during editing and all four translations at push time. Fix unintended differences in palette, typography,
navigation, buttons, and surfaces. Complete the shared
[delivery checks](delivery.md#verification-and-completion); automated checks do
not replace this visual comparison.

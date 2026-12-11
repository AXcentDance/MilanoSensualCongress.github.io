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
- **Navigation and footer:** Carry over the homepage's logo treatment, glass
  navigation, mobile menu, language switcher, and footer styling. Adapt link
  paths and active states to the page and language; follow the
  [breadcrumb contract](breadcrumbs.md). Every public page, including articles,
  archived editions and the error page, must show direct links to Weekend
  schedule, Hotel and Transfer in its sticky header with the menu closed.
  Run `python3 scripts/check_page_contract.py --headers-only --language en`
  during English edits. At release, omit the language filter. Use the browser
  navigation tests to verify visibility on phone, tablet and desktop.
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

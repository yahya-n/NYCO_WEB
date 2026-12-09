---
version: alpha
name: NYCO Hallmark Coral
colors:
  primary: '#1D1614'
  warm-paper: '#F8F4F1'
  cotton: '#FDFBF8'
  lower-surface: '#F1ECE8'
  felt-desk: '#F0EBE7'
  pressed-coral: '#BA4A34'
  focus: '#BD3A2B'
  muted-text: '#615955'
  hairline: '#D9D3CF'
  control-border: '#807572'
  error: '#A21C20'
typography:
  display-desktop:
    fontFamily: General Sans
    fontSize: 3.5rem
    fontWeight: 600
    lineHeight: 1.143
    letterSpacing: '-0.02em'
  display-mobile:
    fontFamily: General Sans
    fontSize: 2.25rem
    fontWeight: 600
    lineHeight: 1.167
    letterSpacing: '-0.02em'
  heading-desktop:
    fontFamily: General Sans
    fontSize: 2.5rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: '-0.015em'
  heading-mobile:
    fontFamily: General Sans
    fontSize: 1.75rem
    fontWeight: 600
    lineHeight: 1.214
    letterSpacing: '-0.015em'
  body:
    fontFamily: General Sans
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: General Sans
    fontSize: 1rem
    fontWeight: 500
    lineHeight: 1.5
  tabular:
    fontFamily: Geist Mono
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.429
rounded:
  sm: 4px
  control: 8px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 48px
  xxl: 96px
components:
  page:
    backgroundColor: '{colors.warm-paper}'
    textColor: '{colors.primary}'
    typography: '{typography.body}'
  recessed-panel:
    backgroundColor: '{colors.lower-surface}'
    textColor: '{colors.primary}'
  footer:
    backgroundColor: '{colors.felt-desk}'
    textColor: '{colors.primary}'
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.cotton}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
  button-secondary:
    backgroundColor: '{colors.cotton}'
    textColor: '{colors.primary}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
  field:
    backgroundColor: '{colors.cotton}'
    textColor: '{colors.primary}'
    typography: '{typography.body}'
    rounded: '{rounded.control}'
  card:
    backgroundColor: '{colors.cotton}'
    textColor: '{colors.primary}'
    rounded: '{rounded.control}'
    padding: 24px
  quiet-copy:
    backgroundColor: '{colors.warm-paper}'
    textColor: '{colors.muted-text}'
  field-error:
    backgroundColor: '{colors.cotton}'
    textColor: '{colors.error}'
  link-accent:
    backgroundColor: '{colors.warm-paper}'
    textColor: '{colors.pressed-coral}'
---

## Overview

A warm, ordered desk for small-business buyers and a single CMS owner. Prioritize calm hierarchy, useful status language and traceable actions. Derived from private project `projects/12295463327388865012`, design asset `assets/d5d20979e5f74aab98895ccbe15b3312` (v1), using its authored brand roles with accessibility corrections. Not a change to the remote asset.

## Colors

Ink is default for text and actions; coral is for underlined links on warm paper/cotton, checked/approval accents and focus. On lower-surface/felt panels use ink for link text with coral underline, not small coral text. Text labels/icons accompany status. Hairline is structural and decorative only: use control-border token for essential input/checkbox/secondary-control outlines, with at least 3:1 contrast against adjacent surfaces. Focus ring is 2 px with 2 px offset; use Cotton as an alternate on an incompatible or mixed dark background. Verify actual adjacent colors and focus visibility in application. Error is a separate semantic token.

## Typography

General Sans weights 400/500/600 for editorial headings, body and controls; system sans if font rights/delivery are unverified. Geist Mono uses tabular numerals for timestamps/counts/identifiers only; system mono fallback. Keep article measure about 60–70 characters; sentence case and real labels rather than decorative eyebrows. Do not hard-lock a text container’s height.

## Layout

Use a centered max 1312 px content container. Desktop ≥1024: 12 columns, 24 px gutters, at least 64 px outer margin until max width takes over. Tablet 768–1023: 8 columns, 20 px gutters, 32 px margins. Small <768: 4 columns, 16 px gutters, 20 px margins. 48–96 px vertical separation on public pages; denser CMS rows with adequate targets and expanded wrapping. Test actual 320 px reflow; large strings wrap. CMS mobile tables become readable labeled rows; nav is an accessible disclosure.

## Elevation & Depth

Make depth by paper tone and clean borders. No nested cards, washes, unexplained badges, glass, heavy shadows or decorative motion. Use subtle plain surfaces and rules to organize actual workflow states.

## Shapes

8 px controls/cards; 4 px only for small utility shapes. Public inputs/buttons have min-height 48 px (not fixed height): wrap labels and maintain target when zoomed. Use error summary, inline help and one clear ergonomic action per surface.

## Components

Public masthead and CTA, service/resource list, article, error summary, field group, button, fallback callout and status panel. CMS navigation, editor fields, media picker, review checklist, request card/table row, detail and notification badge. Preserve distinction between draft, published-unverified, verified public; and between captured, email queued, provider accepted, failed, unknown.

## Do's and Don'ts

- Adapt text, layout, content and states where required. Use explicit status copy, reduced motion and keyboard/focus behavior. Keep examples clearly synthetic.
- Do not use coral for large decorative fills, text on insufficient-contrast surfaces, or as the sole indicator; never use hairline as sole control boundary.
- Do not show a cookie banner, fake Work proof, team invites, budget/timeline or lead data in the design prompt.

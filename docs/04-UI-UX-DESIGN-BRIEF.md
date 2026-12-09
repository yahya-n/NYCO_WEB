# DOCUMENT 04 — UI/UX DESIGN BRIEF

NYCO | Website & CMS — Hallmark Coral · v1.0 review draft · Owner: Yahya

## Direction

Use the [private Stitch project](https://stitch.withgoogle.com/projects/12295463327388865012) as visual baseline; its project design system is `assets/d5d20979e5f74aab98895ccbe15b3312`, version 1. Use authored warm-paper/ink/coral brand roles, not the automatic theme's generic black/coral swaps. One coherent system: a quietly capable editorial site up front and a practical, compact desk-like CMS behind it. Use General Sans and Geist Mono only where appropriate; verify rights/local files and use system fallbacks meanwhile. [DESIGN.md](DESIGN.md) defines roles, layout and contrast corrections. [STITCH-HANDOFF.md](STITCH-HANDOFF.md) tracks all source screens and has a copy-ready prompt.

## Page compositions and responsive behavior

| Surface | What to carry forward / adapt |
|---|---|
| Home | Lead with the buyer’s outcome and one “Start a project” action. Support it with truthful service propositions, a real process sequence and one useful Insights entry. If proof is not approved, omit the space rather than inserting generic client marks. Use 01/02 as responsive anchors. |
| Services | A browsable directory with recognizable problem statements. Use one reusable detail hierarchy: outcome, fit, deliverables/limits, process, FAQ if helpful, next action. Screens 04–09 supply compositions; four exact service paths in doc 03. Consulting has no exact matching named Stitch screen; adapt the shared detail template. |
| About / fallback pages | Use the About layout with verifiable company copy; privacy is readable text. 404 is calm and routes back. Terms and Work need explicit eligibility. Do not feature a cookie banner with no optional trackers. |
| Insights | One good article must look intentional; never fill a large card grid with dummies. Article template uses readable line lengths, descriptive headings and topic-to-service CTA; never label example content published. |
| Contact | One form, logical order, logical grouping; Start a project / Consultation are intents, not separate forms. Use visible labels, required markers, inline and summary errors with focus links. Keep fallback copyable on all states. Use 15–17 as baseline and design disabled, stale settings, unavailable, rate-limited and unknown receipt variants. |
| CMS shell | Persistent section navigation desktop, disclosure mobile; breadcrumb plus one meaningful primary action. Overview links to drafts, form settings, inquiries and actual system state. No fake charts, notifications or role switches. Sign-in screen is the branded entrance; native provider UI must not be simulated. |
| CMS editor | Content library → typed editor → private preview → publish review; display draft version, conflict, missing requirement, unknown, activated and verified-live outcomes. Media chooser is an approved asset selector, not uploader at launch. Limit brand UI to safe structured publication controls; defer free-form global design editing. |
| CMS form settings | Compose desktop and mobile from screen 30. Fixed fields visibly locked, with editable label/help. Optional Company toggle, ordered eligible service choices + locked Not sure, reviewed confirmation, form on/off, fall-back preview, change summary. Invalid/dirty/saving/saved/conflict/disabled and verified states. |
| CMS inbox | A status-filtered list with keyboard navigation, empty/failure states, and detail with notification state separate from inquiry status. Mobile list becomes rows/cards with visible status; detail uses screen 32. Explicit deletion, never reveal contact data in notification or URL. |

## Review checklist

- Provide 320, 390, 768, 1024 and 1440 CSS-pixel evidence (or approved equivalence); try 200% text and reflow at 320 CSS px. Avoid lateral scroll and touch targets hidden by sticky bars. Mobile frames use their own navigation/interaction design.
- Meet WCAG 2.2 AA target, with manual keyboard + screen reader journeys for public form, article/nav, actual provider sign-in, editor/preview/publish, form settings and inbox. Text 4.5:1 unless documented large text; functional boundaries/focus at least 3:1; statuses have text/icons, not color only. Preserve visible focus, reduced motion, labels and polite status announcements; use alert summaries selectively.[12]
- Verify contrast and state meaning on actual exports and actual application. Existing Stitch mobile/desktop PNG metadata demonstrates assets exist, not responsive behavior or native viewport. Never adopt generated HTML as trusted application code. Originals unchanged; propose specific diffs, review actual screenshot, label version and reason.

## Sources

[12] [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22)

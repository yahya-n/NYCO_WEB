# DOCUMENT 02 — TECHNICAL REQUIREMENTS DOCUMENT

NYCO | Website & CMS — Hallmark Coral · v1.0 review draft · Owner: Yahya

## Architecture proposal, not provider approval

Keep Astro + TypeScript and minimal browser JS. Use prerendered/static build assets; render CMS-managed public routes and owner views on demand to avoid a separate build/CI callback for each publish. One application/source tree, private owner hostname (candidate `owner.nyco.company`), exact host routing, no public admin fallback. Separate production and staging resources/bindings and Access policies; local development uses synthetic fixtures. Existing `../NYCO_website` baseline is a local frontend relative to the project root (sibling), not this backend. Its `package.json` showed Astro `7.4.13`, TypeScript `6.0.3`; pin and verify actual Astro adapter/runtime compatibility on the chosen branch before adoption. Official adapter docs describe per-route on-demand rendering, not proof of this project’s compatibility.[9]

```text
Visitor ── public host ── Astro on Workers ── public release projector ── D1
                     └── inquiry capture ── validation ── D1 inquiry + outbox
Yahya ── identity + MFA ── Access ── owner host ── same app, private handlers
                               ├── drafts / preview / publish / inbox ── D1
                               └── approved media intake/select ── private R2 (conditional)
D1 outbox ── bounded notification runner ── proposed Resend ── verified inbox
```

D1 is proposed canonical data store. Its documented transactional `batch()` supports all-or-nothing statements; test constraints and conditional mutations explicitly rather than assuming `0 rows changed` fails a transaction.[2] Read current publication head, rights and form config consistently from primary; no stale CDN/public database replicas for mutable decisions at launch. Version public schema and render safely; do not expose content APIs by default. A release-head change exposes eligible approved content, not a hosting deployment. Code rollout is separate and must stay compatible with active/staged snapshots. Latest revocations veto historical rollback.

Use distinct modules for public projection, content editing/publication, inquiries/outbox, media and auth. Route decisions are fail-closed on unknown hosts and preview aliases. Only Git source/immutable build artifacts include code; no editorial dumps, private assets or data. Reuse existing checks only after inspecting the actual project; new scripts/commands in doc 10 are for binding later.

## Candidate technology and gates

| Binding | Candidate and verification before use |
|---|---|
| INT-HC01 Runtime and host | Workers Free candidate. Vendor documents 100,000 daily free Worker requests and pricing for paid usage.[1] Verify actual CPU/request caps, host ownership, behavior at limit and live protected/public routing. |
| INT-HC02 Data and recovery | D1 Free candidate; documented 5M rows read/100k written per day; hitting daily limits causes query errors.[3] Documented 7-day free Time Travel is not a substitute for isolated recovery/export tests.[11] Measure indexed public reads, busiest-day behavior, bounded backups and restore. |
| INT-HC03 Owner authentication | Cloudflare Access plus an approved MFA-capable identity provider; verify plan, enforce MFA and exact Yahya identity. Access documentation specifies JWT verification at origin; do not trust a forwarded header without validation.[5][6] |
| INT-HC04 Media | Private R2 only if need and billable exposure can be bounded. Published allowlisted media served via app, never a public raw bucket. R2 documentation lists Standard free allotments and operation/storage charges beyond; no “free forever” assumption.[4] Lean launch option: bundle only approved public design assets that are safe in old artifacts, e.g. owner-controlled icon primitives. Omit rights-sensitive editorial images if gated revocable delivery cannot fit. Never bundle sensitive or candidate-only assets. |
| INT-HC05 Notifications | Resend candidate: published Free plan 3,000/month and 100/day; verify account eligibility, sender authentication, recipient, actual receipt, data handling and overage settings.[7] Server-only key, small blind payload, count attempts. |
| INT-HC06 Abuse prevention | Rate limits plus approved, tested accessible challenge if needed (candidate Turnstile; server-side validation is mandatory for this provider).[10] Verify data handling, provider limits and outage behavior; email fallback remains. |
| INT-HC07 Git/CI/deploy | Approved private repository and exact CI identity, artifact access and cost, immutable SHA/lockfile, staging ownership and protected promotion. No remote or provider credentials assumed. |

## Quality and the ₹1,000 hard ceiling

Performance target: representative public mobile lab runs with LCP ≤2.5 s and CLS ≤0.1 under a repeatable profile; use INP ≤200 ms as a field target only if later measurement is approved/available. Optimize responsive images and fonts, load JS only where it adds behavior, avoid motion and blocking third parties. Include testing keyboard/no-JS visitors’ readable pages and email alternative; enhanced submission is allowed to require JS for abuse control so long as fallback clearly works. Accessibility target in doc 04. No availability or response SLA is promised.

Before provider selection: ledger `monthly equivalents of domain renewals + hosting + database + storage/backups + identity + email + CI + tools + taxes/FX + expected and bounded overage`. Fill each actual quote/currency, renewal cycle, country/tax, included limits, staged peak read/write/CPU/storage/email/egress, cap/kill behavior and accountable owner. Domain renewal and scoped account costs not verified; no cost-fit claim. Hard ceiling is ₹1,000/month; billing alerts alone do not cap charges. Start with eligible hard-limited services, no auto-upgrade, no billable export/cache dependency, no optional Work, teams, uploads, analytics or integrations. If a vendor cannot be bounded, remove optional storage/automation or propose lower-risk equivalent. If required controls/capture/notifications/Insights/custom owner CMS still cannot fit, stop launch for explicit rescope; do not bypass safeguards.

## Sources

[1] [Pricing · Cloudflare Workers docs](https://developers.cloudflare.com/workers/platform/pricing)
[2] [D1 Database · Cloudflare D1 docs](https://developers.cloudflare.com/d1/worker-api/d1-database)
[3] [Pricing · Cloudflare D1 docs](https://developers.cloudflare.com/d1/platform/pricing)
[4] [Pricing · Cloudflare R2 docs](https://developers.cloudflare.com/r2/pricing)
[5] [Validate JWTs · Cloudflare One docs](https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json)
[6] [Zero Trust & SASE Plans & Pricing | Cloudflare](https://www.cloudflare.com/plans/zero-trust-services)
[7] [Pricing · Resend](https://resend.com/pricing)
[9] [@astrojs/cloudflare | Docs](https://docs.astro.build/en/guides/integrations-guide/cloudflare)
[10] [Validate the token · Cloudflare Turnstile docs](https://developers.cloudflare.com/turnstile/get-started/server-side-validation)
[11] [Time Travel and backups · Cloudflare D1 docs](https://developers.cloudflare.com/d1/reference/time-travel)

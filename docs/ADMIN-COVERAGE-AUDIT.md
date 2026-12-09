# NYCO admin coverage audit

## Scope and evidence

Read-only implementation audit of the current public routes, public layout/components, CMS pages, content model, editor, APIs and publishing logic. Public route availability was checked with HTTP GET requests against the existing server at http://127.0.0.1:4321. No content was saved, published or deleted; no inquiry or email was sent. This report is a recommendation, not an approved scope change or release acceptance.

The local checks returned HTTP 200 for Home, Services, all four main service pages, three service specialty pages, About, Insights, the website-brief article, Contact, Privacy, Terms, FAQ, Work, the illustrative workflow detail and Cookie Preferences. These are local-preview results, not production publication or copy approval. Owner route requests redirected to sign-in, so admin findings are source-verified, not authenticated browser interaction tests. Tests/build were not run for this read-only audit. Git status/branch discovery failed because the workspace is not recognized as a Git repository.

The source now contains Work, FAQ, Terms, cookie information, brand/navigation review and owner access/activity pages that were absent from the earlier inventory. That earlier inventory should not be treated as current.

## Executive finding

The CMS supports a useful draft/publish foundation but does not yet manage the entire visible website. Its generic content fields are title, description, introduction, and heading/paragraph sections. Many prominent marketing sections still come from templates and TypeScript data. Adding a generic section generally does not edit the existing hardcoded section. The Work area is a specific illustrative workflow, not a reusable project portfolio manager. Media is an empty placeholder.

## Priority ranking: highest to lowest

### 1. Complete the production approval-to-publication workflow — critical

Existing: revisioned drafts, publish review, confirmation, eligibility checks, public readback, history/withdrawal and recovery controls.
Gap: production saves create unreviewed revisions; publishing requires approved eligibility. No approval mutation or owner approval UI was found in the current source. The final review checkbox does not itself establish eligibility.
Needed: an explicitly authorized exact-revision approval action, recorded approval/evidence, clear blocker messages, review of changes versus live content, and publication of that same approved revision. Preserve stale-version and unknown-operation reconciliation protections.
Evidence: src/lib/server/editing.ts:109–160, 189–229; src/pages/owner/publish/index.astro:78–85.
Acceptance: in isolated staging, a new unreviewed revision is blocked, the owner approves the exact revision, and only that revision publishes and passes readback; a changed revision requires a new approval.

### 2. Make visible page sections genuinely editable — critical for a complete CMS

Existing: generic heading, summary, introduction and text sections.
Gap: homepage workflow, service groups, process, FAQs and CTAs; Services directory; About checkpoints; service offering/example/FAQ data; and specialty examples remain code-owned.
Needed: typed blocks for hero, CTA, cards, process steps, workflow examples, FAQs, related content and approved media. Support reorder, visibility, validation and route-safe links. Keep layout/accessibility templates controlled; do not add arbitrary HTML, scripts or CSS.
Evidence: src/components/owner/ContentFields.astro; src/pages/index.astro:20–50, 96–145, 173–196; src/pages/about.astro:18–45; src/pages/services/index.astro:19–53; src/data/editorial-services.ts; src/data/service-specialties.ts.
Acceptance: each advertised editable field changes the corresponding actual public section after an approved publish, rather than appending duplicate copy underneath it.

### 3. Preview the real page layout — high

Existing: protected exact-revision text/form preview with wide/narrow modes.
Gap: content preview is a generic owner-styled article, not the actual public template with its hardcoded sections, navigation and CTA composition.
Needed: protected full-template preview of the selected revision and its dependencies using the real public components, desktop/mobile widths, no indexing/public draft exposure, and no live contact submissions from preview.
Evidence: src/pages/owner/preview/[revisionId].astro:31–78.

### 4. Contact, inquiry and notification operations — high

Existing: form labels/help, Company visibility, service choice selection/order, confirmation copy, draft/publish, emergency closure, inbox/status changes, pagination, per-inquiry email configuration/status, and retention actions.
Gaps: no central notification health/reconciliation UI was found; SMTP setup is outside the CMS; fallback address is displayed but not editable in the form settings. Some contact notes/buttons/state copy remain fixed.
Needed: an operational view for queued/failed/unknown notifications, last attempt and safe error summaries, explicit evidence-based reconciliation, setup/recipient status without exposing secrets, controlled test email to an authorized destination, and a clear path for approved public fallback/contact changes. Keep provider acceptance distinct from inbox delivery and never blindly resend unknown outcomes.
Evidence: src/pages/owner/settings/contact/index.astro; src/pages/owner/inquiries/[id].astro:66–70; src/pages/api/v1/admin/notifications/[id]/reconcile.ts; src/pages/contact.astro:35–58, 123–133.

### 5. Legal, privacy and retention readiness — high before real inquiries

Existing: generic legal editing, completeness/publication checks, inquiry retention review/extensions/deletion, disposition journal safeguards.
Needed: exact approved Privacy/Terms revisions, applicability/effective-date fields, approval status, approved processor/contact/retention disclosures, and visible configuration-versus-policy consistency checks. Production policy currently requires review; local sample text is not evidence of approval. Use real storage behavior for Cookie Preferences, not cosmetic switches.
Evidence: src/pages/privacy.astro; src/pages/terms.astro; src/pages/owner/inquiries/retention.astro; src/lib/server/retention-policy.ts.

### 6. Projects / Work portfolio manager — high next feature, not mandatory for basic launch

Existing: Work index and one specific illustrative quote-to-job detail page, with generic text records.
Gap: no Add Project option, project content type, reusable project detail route or collection listing.
Needed: Projects navigation; add/edit/archive; unique slug; client/internal/demo classification; category; short summary; challenge; solution; NYCO role; verified outcomes; date; cover/gallery with alt text; optional safe live link; related services; featured/display order; draft/preview/approve/publish/withdraw. Include permission and claims approval. Public list must derive from eligible projects, not one fixed example. Existing illustrative content must never be relabeled as delivered client work.
Evidence: src/lib/server/models.ts:5; src/components/owner/ContentEditor.astro:139; src/pages/work/index.astro; src/pages/work/from-quote-request-to-scheduled-job.astro; src/data/work-fixture.ts:45–48.

### 7. Functional media library — high dependency for projects/images

Existing: empty page and API returning an empty array.
Needed: approved asset browse/select, alt text, captions, dimensions, rights/consent and usage references, safe image variants and draft/public access separation. An upload UI is an optional scope expansion; if added, enforce type/size checks, safe storage/serving, metadata handling and deletion-in-use warnings. Never accept arbitrary executable uploads.
Evidence: src/pages/owner/media/index.astro:5–10; src/pages/api/v1/admin/media.ts:3.

### 8. Services and specialty management — high/medium

Existing: generic service copy editing and fixed catalog/routes; three specialty templates.
Needed: editable directory groups/cards and service order, offering cards/checklists, scope notes, workflow/example text, per-service FAQs, related services and CTA labels; parent-child specialty relationships and publication/visibility. Show dependencies with contact choices, navigation, related links and sitemap. Preserve established URLs unless a redirect is approved. Avoid a free-form route creator initially.
Evidence: src/pages/services/index.astro; src/pages/services/[slug].astro; src/pages/services/[slug]/[specialty].astro; src/components/editorial/ServiceOfferings.astro; src/lib/server/models.ts:9–15.

### 9. Home page management — high/medium

Needed beyond current heading/intro/extra sections: both hero CTAs; illustrative workflow; automation band; service groups/cards; process steps; manually selectable eligible featured Insight/project; inline FAQ; closing CTA; section visibility/order. Reuse shared service/FAQ records where appropriate rather than maintaining inconsistent copies.
Evidence: src/pages/index.astro:20–50, 60–197.

### 10. Complete content discovery and lifecycle — medium; required before growth

Existing: content type tabs and editing seeded pages; new content creation limited to Insights.
Needed: server-side filtering, search, pagination, draft/live/withdrawn filters, clearly typed creation actions and safe archival. The CMS library fetches only the first 50 records before applying its type filters and exposes no next-page control; publish candidates/dashboard also use the bounded list. Remove this hidden management ceiling before collections expand.
Evidence: src/pages/owner/content/index.astro:9–17; src/lib/server/store.ts:142–146; src/pages/owner/publish/index.astro:12–25; src/pages/owner/index.astro:9–17.

### 11. Insights editorial enhancements — medium

Existing: create article, unique slug, text sections, drafts/history, publication and public listing/detail.
Needed: structured topic/category, related-service selection, featured placement, optional cover image, controlled inline links/lists, explicit editorial date, archive/withdraw usability and index pagination as volume grows. Currently some category/related-service treatment is specific to the website-brief fixture. Separate author display and editorial dates from save timestamps if added. Scheduling is optional and lower priority.
Evidence: src/pages/insights/index.astro:16–18, 40–49; src/pages/insights/[slug].astro; src/components/owner/ContentFields.astro.

### 12. Shared FAQ manager — medium

Existing: standalone FAQ derived from generic section paragraphs; Home and Services have separate hardcoded FAQs.
Needed: proper question/answer fields, categories, display order, draft/publish, and reuse on Home, relevant services and FAQ. Avoid encoding question and answer by a newline inside a paragraph.
Evidence: src/pages/faq.astro:18–28; src/pages/index.astro:173–186; src/data/editorial-services.ts.

### 13. Global company identity, header/footer and CTA settings — medium

Existing: Navigation & Brand review page and eligibility-driven optional links.
Gap: review page has no editing controls; wordmark, tagline, labels and CTA copy are hardcoded.
Needed: approved company display details, controlled logo/favicon selection, footer tagline/contact/social links where used, header/footer labels/order, validated optional-page visibility and shared CTA copy. Keep legal/essential links protected and show a dependency preview. Do not allow broken unpublished destinations or arbitrary scripts/design tokens through an ordinary content editor.
Evidence: src/pages/owner/settings/brand/index.astro; src/layouts/PublicLayout.astro:15–30, 45–71; src/lib/server/public-navigation.ts.

### 14. SEO and sharing metadata — medium

Existing: title, summary-derived description, canonical, noindex rules, sitemap and robots endpoints.
Needed: separate SEO title from H1, social sharing title/description/image with preview, safe canonical overrides only where justified, visible indexing status and broken-link checks; redirects when approved URL changes occur. Keep owner/draft/error indexing restrictions non-editable. Do not expose raw robots.txt or arbitrary structured-data script editing to normal content fields.
Evidence: src/layouts/PublicLayout.astro:16–30; src/components/owner/ContentFields.astro; src/pages/sitemap.xml.ts; src/pages/robots.txt.ts.

### 15. About page structured controls — medium/low

Existing: heading, intro and additional sections.
Needed: actual checkpoint cards, review outputs, scope/ownership/access/support blocks and closing CTA; optional founder profile only using approved information/images. Do not imply client credentials/team size that have not been verified.
Evidence: src/pages/about.astro:18–45, 54–76.

### 16. Operational dashboard and activity improvements — medium/low

Existing: pending drafts, new inquiries, active generation, form availability, recent saves; Access page has owner permissions information and activity filters.
Needed: accurate whole-collection totals, notification failures/unknowns, retention deadlines, missing approvals, blocked publications, last public verification and recovery/backup evidence links. Keep monitoring status tied to real checks; avoid invented traffic/revenue metrics. Access/MFA/password recovery remain with Cloudflare Access, not a new local admin-password system.
Evidence: src/pages/owner/index.astro; src/pages/owner/settings/access/index.astro.

### 17. 404, service-outage and cookie-information copy — low

Existing: template-based recovery pages and cookie information with no optional trackers.
Needed only if there is a real editorial need: editable safe heading/message and approved recovery links. HTTP 404/503 behavior, auth cookies, noindex and tracker enforcement must remain code-controlled. Do not add meaningless consent toggles for trackers that do not exist.
Evidence: src/pages/404.astro; src/components/editorial/PageState.astro; src/pages/preferences/cookies.astro.

### 18. Future expansion — lowest / separate approval

Defer multi-user teams/invitations, granular roles, scheduled publication, visitor analytics, newsletter, CRM sync, automated replies and a visual free-form page builder until justified. These are not prerequisites for the owner-managed NYCO brochure/inquiry website. Runtime AI/chat, payment systems and client portals are service offerings, not automatically features this website needs. Any new tracking, automation schedule, integration, spending or permission change needs its own scope and safeguards.

## Page-to-admin coverage map

| Surface | Current coverage | Main admin requirement |
|---|---|---|
| Home | Partial | Hero actions, workflow, service groups, process, featured content, FAQ, closing CTA |
| Services directory | Partial | Group/card content, order, relationships, CTA |
| Four main services | Partial | Offerings, checklists, examples, scope notes, FAQs, related links, CTAs |
| AI workflows / Digital products / SaaS specialties | Partial | Parent mapping, examples/steps, FAQs, CTA and visibility |
| About | Partial | Checkpoint and working-term blocks, CTA |
| Work index | Specific example only | Real project collection and featured/order controls |
| Work detail | One fixed illustrative route | Reusable case-study template with permissions and verified claims |
| Insights index | Partial | Intro, featured/order/category, pagination and related-content choices |
| Insight article | Basic creation/editing exists | Metadata, related service, structured body/media and lifecycle improvements |
| Contact | Strong form settings; partial surrounding content | Contact/fallback workflow, remaining copy, health and notification operations |
| FAQ | Generic text encoding | Shared typed Q&A collection with placement controls |
| Privacy | Generic legal editor | Exact approved policy, effective date, retention/processor consistency |
| Terms | Generic legal editor | Applicability, exact approved text and effective date |
| Cookie Preferences | Hardcoded factual information | Only truthful policy copy; no cosmetic tracking controls |
| Header/footer | Read-only admin review | Controlled shared identity/link/CTA editing |
| 404/outage | Code templates | Optional safe copy; preserve real response semantics |
| CMS overview | Exists | Whole-collection totals and real operational warnings |
| CMS media | Placeholder | Actual approved media source and selection |
| CMS access/activity | Exists | Retain owner-only access, safe audit and provider-managed MFA |
| CMS publish/recovery | Substantial foundation | Approval completion, real-template preview, scalable candidate discovery |

## Recommended implementation sequence

1. Close approval/publish and full-template preview gaps; define typed content blocks and migration approach. Preserve inbox, access and retention protections.
2. Implement Projects with its media dependency; make existing Home/Services sections use those typed content sources.
3. Add complete collection search/pagination/lifecycle; extend Insights, shared FAQ, About, global settings and SEO.
4. Add operational polish and only then consider optional expansion.

For every new editable area, verify save → private preview → exact-revision approval → publish → actual public readback, draft exclusion from public routes/sitemap/media, keyboard/mobile behavior, stale edits and recovery. No production activation is implied by this report.

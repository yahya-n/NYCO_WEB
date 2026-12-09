# DOCUMENT 03 — APPLICATION FLOW DOCUMENT

NYCO | Website & CMS — Hallmark Coral · v1.0 review draft · Owner: Yahya

## Public routes and transitions

| Route | Journey and state |
|---|---|
| `/`, `/services/`, `/about/` | Understand offer and trust; link into Services, Insights and Contact. Primary action: “Start a project”; consultation links open the same form with visible editable intent. |
| `/services/websites/`, `/services/automation-ai/`, `/services/software-products/`, `/services/consulting-integrations/` | Four established service routes; choose next action. Retain these slugs unless change/redirect is approved; map the more granular Stitch compositions to sections, not extra launch routes. |
| `/insights/`, `/insights/{slug}/` | Discover/read published, eligible article; link to related service and Contact. Missing/draft/withdrawn slug is 404. Zero eligible articles at launch blocks release; after launch, omit empty Insights navigation/listing and use 404 until an eligible article returns. |
| `/contact/` | Contact and one form for both intents. Validation, pending, success, rejected, unknown and disabled states live here; screen 17 is a capture-confirmed state, not a separately visitable proof URL. |
| `/privacy/`, `/terms/` | Approved privacy mandatory; terms only if applicable/approved. No PII in URL or browser storage. |
| `/work/`, `/work/{slug}/` | Only after explicit activation and eligible proof; otherwise 404 and no navigation. |
| Unknown URL | Actual HTTP 404 with links to Home, Services and Contact; a service failure is 503, not Home or fake 404. |

Safe contact context: allowlisted `intent=project|consultation` and current enabled `service` code. Missing, duplicate or invalid values fall back to `project` and `not-sure`. The visitor’s visible final selections win. Never accept a redirect, destination or user data from prefills. Nav uses real links and a keyboard-operable mobile disclosure; footer reflects actual eligible routes.

## FLOW-HC1 — Submit an inquiry (`HC-R03`, `HC-R04`)

1. Show enabled settings revision and form with accessible labels/hints plus manual email fallback. Disabled shows fallback only; no automatic mail-client opening. Server unavailability is a separate outage state.
2. On submit obtain a short-lived, server-issued per-attempt credential, hold it and inputs in memory only, prevent duplicate clicks without losing focus, and show “Sending…”. Use the revision on which the visitor made their choices; if it changed while obtaining the credential, review the updated form before sending. Validate fixed fields plus current Company/service settings. Give error summary links and inline messages. Challenge or rate-limit failures explain recovery and keep the fallback available.
3. Committed inquiry + outbox or matched committed replay → accepted. Show reviewed confirmation; don't promise a delivery time. An untrusted result URL/refresh cannot claim success. Do not send the visitor an auto-reply.
4. Stale settings → reload current safe options while preserving entered text in memory; remove Company if hidden and ask the visitor to confirm updated choices. Closed → no new capture, fallback remains. Definitely rejected → actionable retry with a corrected/new attempt after explicit review. Timeout/unknown → “We couldn’t confirm receipt”; retry only the same key and matching payload with fresh challenge when required. If unable to reconcile, offer email with a suggestion to mention the earlier attempt. No auto-resubmit or first-time success assumption.

## FLOW-HC2 — Owner edits and publishes (`HC-R02`, `HC-R04`, `HC-R05`)

Proposed routes below are on the protected owner hostname only. They are application routes, not Google Stitch URLs.

| Route | Entry and screen reference |
|---|---|
| `/` | Authorized overview (23); signed-out visitor goes through native identity flow, with branded entry referencing 22 |
| `/content/`, `/content/{id}/` | Content library and structured editor (24/25); selected media via 27 |
| `/settings/contact/` | Contact form editor (new adaptation of 30) |
| `/preview/{revisionId}` | Exact-revision protected responsive preview (new state) |
| `/publish/` | Review current eligible candidate and display effect/readback states (26) |
| `/inquiries/`, `/inquiries/{id}/` | Inbox and detail (28/32); generic inbox path in alerts |

1. Private owner entry → native provider authentication → server checks exact owner. Wrong identity: denied; expired session: sign in again, no local storage of unpublished content; warn before losing unsaved changes where feasible.
2. Overview → content library → choose page/article or form settings → edit known fields. Clean/dirty/saving/saved-draft; invalid fields keep draft visible; stale editor gets a version conflict with explicit reload/compare; ambiguous save reconciles to the same operation/candidate.
3. Preview exact revision in private route, including mobile/narrow composition and private media. Publish review shows route and settings changes, missing approvals, unsafe links or asset blockers; save and preview are not publication.
4. Confirm submit → publishing → either rejected, unknown (recheck exact operation), or activated/verification pending. Verify exact release revision on real public routes; then “Live verified”. If blocked before activation, retain current **eligible** content. If content becomes ineligible, contain it even when rollback or a replacement is unavailable.
5. Form controls use same review path. Turning off submissions requires confirmed working fallback and explicit confirmation. Removing a service from the form never erases old inquiry labels. Turning it back on requires form and inbox preflight. Emergency form off must be available under approved incident procedure and visible in audit.

## FLOW-HC3 — Inbox and fallback (`HC-R06`, `HC-R08`)

1. Overview → Inquiries → list by status → detail (desktop and mobile). Provide empty, load error, denied and expired states. Keep workflow status New / In progress / Closed separate from notification queued / sent to provider / failed / unknown; do not label provider acceptance “delivered.”
2. Owner replies manually from the approved inbox outside CMS, changes status without re-sending, and uses outbox reconciliation for failed/unknown alerts. Email opens an authenticated generic inbox URL, with no inquiry data e-mailed or in the URL. A notification is not required to read/act on a captured record.
3. Owner confirms irreversible deletion under approved policy; UI explains limits for copies/backups. Preserve current deletion dispositions on restore; avoid showing deleted record contents in history. See [schema](05-BACKEND-AND-DATABASE-SCHEMA.md), [API states](06-API-INTEGRATION-AND-SPECIFICATION.md) and [runbook](10-DEPLOYMENT-AND-TESTING-RUNBOOK.md).

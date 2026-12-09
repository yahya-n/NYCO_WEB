# DOCUMENT 07 — SECURITY AND ACCESS CONTROL

NYCO | Website & CMS — Hallmark Coral · v1.0 defensive control specification · Owner: Yahya. Controls are requirements, not verified security or a legal compliance statement.

## Access matrix

| Operation | Anonymous | Yahya (approved authenticated owner) | Runtime operational identities |
|---|---|---|---|
| Read public pages/eligible asset | Yes | Yes | Read projected only; no browser credentials |
| Submit inquiry when enabled | Yes, bounded | Same public route | Narrow insert/capture and internal validation only |
| Admin, private preview/media | No | Yes, exact subject + MFA | None outside necessary trusted runtime |
| Draft/edit/publish and close form | No | Explicit action; recheck authorization/current revision | No independent publish permission for mail runner or CI |
| See/triage/delete lead | No | Yes under approved policy | Runner reads minimal outbox envelope only; redact logs |
| Deploy, backup/restore, secret rotation | No | Exact authorized environment/incident | Dedicated least-authority identities; no production token in stage/test |

Enforce Access at the owner host and app-level verification of issuer, expected audience, signature/key rotation, expiry and exact stable authorized identity; enforcements at protected UI, API, direct media and preview, not just navigation. Enforce MFA through verified policy; email-only login isn't MFA. Allowlist exact custom domains; disable/deny provider aliases with private/production state, no publicly reachable owner path on website host, default deny unknown hosts including previews. No wildcard CORS for admittance; no browser DB/storage credentials. Platform bindings with coarse DB rights are a residual design risk: separate notification handler permissions/surface when feasible, expose only fixed queries and payload, never call the binding directly from browser. Scoped reviews test actual runtime capabilities, not just labels.

## Controls and acceptance promises

| Risk | Required controls and verification |
|---|---|
| Private drafts, inquiries or provider tokens leak | Use typed public projector, no raw DB IDs for external records, no browser persistence for lead/draft data, no-store and non-indexability for protected resources, restricted logs/dumps, no mixed stage/prod data. Test direct unauthorized fetches across hostnames, routes, previews and assets; no-index is supplementary only. |
| CMS change/forgery or stale write | Bind same-origin secure session, CSRF token and checked Origin for write operations, HTTP method allowlists, version precondition, server validations and auditable review. No mutations from GET. Native MFA/recovery/log-out/session expiry tested, long-lived sessions not assumed. |
| Dangerous content, links or media | Structured renderer/escape output, no raw HTML or arbitrary embeds, narrowly permit URL schemes/approved sources, bounded image transforms, valid MIME and safety checks for accepted curated intake; no arbitrary public uploads or media fetches. Policy headers CSP, nosniff, frame protections and restrictive referrer policy must be verified with selected integrations; no applicable protection disabled just for convenience. |
| Spam, duplicated/out-of-order capture or unbounded costs | Body/field/attempt bounds, privacy-aware edge/app rate limits, server challenge if selected, signed attempt key, atomic capture, fresh config gate, circuit break and email fallback; rate/challenge data not in lead records. Synthetic negative contract tests and staged budget/usage reconciliation required. |
| Notification leak or spoof | Fixed sender and verified inbox binding, no lead data in email/links, server secret and provider tracking off. SPF/DKIM/DMARC alignment as applicable and verified real receipt; no secret in Git/logs and no blind retry. |
| Lost data, withdrawn proof or restored deleted record | Restricted backup, versioned recovery; current disposition journal outside restore target; no restoration to public until revoked assets and deletion dispositions are reapplied and behavior checked. Panic-close capture with ready non-form fallback; escalate active revoked public material. |

## Privacy, cost and incident gates

Gather only named inquiry fields; warn against passwords, patient data and other sensitive details; escape display and never treat visitor text as instructions. Approve identity/disclosures, inquiry purpose, rights-request process, applicable legal basis/jurisdictions, data processing regions and processor terms incl. backups/challenge/email before data collection. Do not install nonessential tracking. Confirm retention deadline/extensions and deletion for database, exports, notifications, logs and backups (90 days is a proposal). Authorized owner follows documented escalation for access loss, misdelivery, possible exposure, withdrawal and budget exhaustion; contain narrowly, preserve sanitized evidence, obtain qualified advice as needed and release changes only with scope. The hard budget is not permission to omit essential security, recovery or privacy.

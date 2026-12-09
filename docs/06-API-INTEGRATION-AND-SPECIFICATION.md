# DOCUMENT 06 — API INTEGRATION AND SPECIFICATION

NYCO | Website & CMS — Hallmark Coral · v1.0 proposed interfaces · Owner: Yahya. No routes, provider calls, secrets or live bindings are deployed by this document. All private writes require exact owner permission and CSRF protection (doc 07).

## Public endpoints (public hostname only)

| Method and path | Purpose and result |
|---|---|
| `GET /api/v1/inquiry-config` | No-store current published config with `configRevision`, `enabled`, plain approved copy, Company flag, visible service choices and an opaque time-limited per-attempt credential only when enabled. No recipient/config secrets. The initial page can server-render these public choices; the enhanced client requests a credential per new attempt, never persists it. |
| `POST /api/v1/inquiries` | Strict same-origin capture; JSON `application/json`, proposed 16 KiB max. Required envelope `configRevision`, `inquiry`; optional `challengeToken` only when prescribed by the enabled abuse-control mechanism. `Idempotency-Key` is the issued attempt credential. Returns no visitor fields, admin ID or query-token link. |
| `GET /media/{assetId}/{variant}` | If private R2 chosen, numeric/opaque allowlisted asset id and bounded safe variant only, final public projection and rights check before bytes. Otherwise bundled approved assets only; no raw media API. |

`inquiry` keys: `name`, `email`, `intent`, `service`, `description`; `company` optional only when visible. `project` and `consultation`; initial catalog codes `websites`, `automation-ai`, `software-products`, `consulting-integrations` and locked `not-sure`. Catalog data governs safe list membership; no arbitrary values or HTML. Strict decoding rejects duplicate and unknown keys, nonstrings and disallowed controls (including CR/LF in name/email/company); trim only boundary whitespace, no silent internal normalization/case rewrite, parse email server-side and treat syntax as distinct from delivery. Company blank is omitted if enabled; hidden submitted Company is invalid/stale. Use server-owned field codes in errors; no raw submitted values. Limits in doc 05.

### Capture and status semantics

| HTTP/result | Client meaning and response |
|---|---|
| `201 accepted`, `200 accepted_replay` | Only after sufficient commit/readback (exact same issued key + normalized business digest). `{"status":"accepted"}` or `{"status":"accepted_replay"}`. Notification is not part of success. |
| `400 invalid_request`, `413 too_large`, `415 unsupported_media`, `422 invalid_fields` | Definite rejection before any capture; bounded field codes and optional navigation-safe correlation id. |
| `403 challenge_required`, `429 rate_limited` | No new capture for this request, actionable recovery and accessible fallback; `Retry-After` when meaningful. |
| `409 config_changed`, `409 form_closed`, `409 attempt_conflict`, `409 attempt_expired` | No new row from request; expired/conflicted attempt is not evidence an earlier request never committed. Refetch confirmed config or reconcile, don't auto-create a new attempt. |
| `503 not_accepted`, `503 acceptance_unknown`, timeouts | `not_accepted` only if no capture effect is established. Unmatched error/timeout remains unknown. Keep controls editable after resolution; show uncertainty and fallback. |

Per-attempt token is proposed signed, short-lived with random nonce and issue/expiry; validate bounded size/scope, key version and age. Digest key/op payload includes canonical normalized fields and settings revision, excludes challenge token. Use a keyed digest, not plaintext visitor data in state indexes/logs. Recognize an already committed matching key before applying *new-capture* flags (without disclosing data; abuse gates on lookups still apply). Replay of an unresolved attempt uses same unexpired key and same payload, plus new challenge if required. Expired keys are never permitted to create captures; evaluate retention/tombstones and replay window in staging. Fresh IDs only after explicit visitor decision. No public read-by-ID endpoint, email-trigger control, public status lookup or capture-by-GET. Do not automatically classify generic `2xx`, rejected request or opaque network response as outcome of a previous attempt.

## Owner interfaces (private hostname only)

| Method/path | Contract summary |
|---|---|
| `GET /api/v1/admin/session` | Minimal verified owner/session state; no token. Deny invalid/expired/other actor, no-cache. Provider manages sign-in/recovery. |
| `GET/POST /api/v1/admin/content`; `GET/PATCH /api/v1/admin/content/{id}` | Bounded list (cursor, allowlisted filters), approved structured types and editor; PATCH writes immutable draft with `If-Match` and operation key; includes form settings type. Returns draft version, not public state. |
| `GET /preview/{revisionId}` | Private server-rendered exact-revision preview; no-store, access checked for every resource. No public token links. |
| `GET /api/v1/admin/media` | Cursor list of authorized approved assets; preview/file reads are private. No launch uploading API. |
| `POST /api/v1/admin/release-review`; `POST /api/v1/admin/releases` | Produce exact review checks without editing live; publish references immutable candidate checksum, expected current generation, and operation key. Revalidate on submit. Activation response requires later public readback. Recovery uses reviewed republish of an eligible candidate, not auto-rollback. |
| `GET /api/v1/admin/operations/{id}` | Authorized sanitized status and revision correlation for ambiguous saves/publications. Never makes a missing operation proof of no side effect during outages. |
| `POST /api/v1/admin/form/close` | Emergency disable only with confirm/version/audit; reopening goes through reviewed publish/preflight and explicit removal of emergency flag. |
| `GET /api/v1/admin/inquiries`; `GET/PATCH/DELETE /api/v1/admin/inquiries/{id}` | Cursor/inbox and detail, CAS triage/status, scoped audited deletion with explicit confirmation and current retention authority. No launch bulk export. |
| `POST /api/v1/admin/notifications/{id}/reconcile` | Owner-authorized bounded reconcile of failed/unknown send, not unconditional resend. |

Use `401` for missing authentication (UI may redirect to provider), `403` denied scope/origin, `404` nonexistent or deliberately undisclosed target, `412` stale `If-Match`, `409` state conflicts, and request-sensitive statuses above. Return sanitized `{code, fieldErrors?, correlationId?}` and no private caching. Version changes and errors are contract-tested before implementation approval.

## Provider operations

See doc 02 for actual candidate register and approval gates. Capture/outbox use transactional DB write; task leases and de-duplicates sends, retries only classified transient events in capped batches/time, backs off, and stops at unknown/outside dedupe window for manual reconciliation. Candidate Resend `/emails` idempotency lasts 24 hours.[8] Use deterministic per-outbox keys and a no-retry deadline strictly inside verified provider window; no retries beyond without owner-reviewed evidence and change. Send to fixed server-configured, verified owner inbox from verified sender; generic “New NYCO website inquiry” and fixed protected inbox link only. No visitor name/address/description, no Reply-To from input, no open/click tracking. A response ID means provider acceptance only. Real controlled recipient readback is staging/launch evidence. Begin with a bounded notification runner binding rather than unbounded automatic jobs; schedule/SLA approval is separate. No webhook required for launch; daily reconciliation of known provider state and manual fallback procedure are documented in doc 10.

## Sources

[8] [Idempotency Keys - Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)

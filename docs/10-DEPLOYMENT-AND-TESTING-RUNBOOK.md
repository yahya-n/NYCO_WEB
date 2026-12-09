# DOCUMENT 10 — DEPLOYMENT AND TESTING RUNBOOK

NYCO | Website & CMS — Hallmark Coral · v1.0 · Operator/release approver: Yahya. Run staging with synthetic data. The HC-10 section below records the local drill and hosted checks.

## Environments and start conditions

| Environment | Data and controls |
|---|---|
| Local | Loopback, deterministic synthetic data, fake providers, no real credentials or outgoing mail. Record tool versions and source. |
| Staging | Separately protected owner and public-site test endpoints, separate DB/media and identity policy, attributable and bounded test usage, synthetic recipient; exact candidate artifact + schema. Test actual integrations with explicit scope and small budget; protect direct aliases and media. |
| Production | Verified apex, owner host and fallback; protected deploy/artifact approval and separate bindings; permitted content only, monitored cap. Never reuse staging credentials or test leads. |

Prior sibling frontend had `npm run check`, `npm test`, `npm run build`, `npm run preview`. Re-inspect and bind exact new repository/lock/runtime and CI commands before running, e.g. `npm ci` in a permitted test environment, then check/test/build and equivalent versioned contract, migration, browser and security jobs. `npm run preview` on the old frontend is not evidence for Workers/Access/D1. Do not invent provider commands, targets, credential names or logins; record exact commands and outputs on approval. Build from exact reviewed source, one immutable artifact and compatible migration checksums. Restrict preview artifacts and deployment aliases.

## Test and acceptance matrix

| Test | Requirements | Required evidence/oracle |
|---|---|---|
| HC-T01 | HC-R01, HC-R07, HC-R10 | Public routes/statuses, canonical links/sitemap, keyboard/touch/nav, no Work/conditional route leakage, 404 and provider-error separation; article/heading/footer/chosen content rights review. |
| HC-T02 | HC-R02, HC-R05, HC-R08 | Article with one approved record renders/listed; draft/missing/withdrawn article/media denied via direct alias/asset/query/searchable output; authenticated exact revision; conflicting edit/atomic publish and verified-public generation; revoked rights survive recovery. |
| HC-T03 | HC-R03, HC-R04 | E2E project and consultation, all field boundaries, no budget/timeline or hidden Company, current catalog (`not-sure` locked), on/off fallback, stale forms/capture race; one commit plus outbox, matching replay, mismatched key denial, pending/lost response and safe same-attempt retry/expiry. Email not required for success. |
| HC-T04 | HC-R05, HC-R08 | Real owner MFA/recovery and second-identity denial, signed-out/expired states, direct host/alias/asset/API denial, same-origin write protections, private cache/header verification, test role, secrets/logs/exports and absence of raw data. |
| HC-T05 | HC-R06, HC-R08 | CMS list/detail and triage; one submission and no duplicates across same-key retries; queued/provider-accepted/failed/unknown; real authorized recipient receipt with no visitor data. Email outage leaves capture visible. Delete under synthetic approved workflow; restore does not resurrect or re-send. |
| HC-T06 | HC-R07 | Keyboard and screen reader manual journeys (public form and both intents, navigation, article, provider auth, editor/preview/publish, CMS form settings and inbox); 320/390/768/1024/1440, zoom/reflow, reduced motion, contrast/focus/accessible disabled and error states; representative mobile performance budget. |
| HC-T07 | HC-R08, HC-R09 | Peak and outage behavior, asset/DB/CPU/email/CI and support costs; effective cap/stop/alert checks, current regional terms, data lifecycle and customer rights. Under-limit actual figures and limits recorded; staging test protects spend. |
| HC-T08 | HC-R05, HC-R06, HC-R08, HC-R10 | Isolated code/data/media restore including record/checksum/count/warnings, RTO/RPO evidence against approved thresholds, current revocations/deletions without notification replay, emergency form off and safe mode/fallback; separate conditional Work case after activation. |

Use synthetic records in e2e and backup trials. Accessibility cannot pass from automation alone; if provider sign-in or required critical flow has no accessible equivalent, block launch. Record exact commit/artifact, environment/settings, test date, expected vs actual, tester and passed/failed/blocked/not-run. Keep real UAT checks separate from mocks. Release reviewer is independent of the writer; owner acceptance remains distinct.

## Promotion and owner checks

1. Bind actual provider plans/regions/auxiliary costs, auth and recovery, protected webhook-free configuration and approved deployment path; confirm hard cost cap and bounded aborts. Disable or omit unnecessary services. Check secure secret references, permissions and staging isolation before any migration/test. Record approved RPO/RTO, retention and named outage contact. Confirm verified copy/links/media licenses and at least one eligible Insights article.
2. Back up exact active/public generation, schema, eligible content/media and data per policy. Validate counts, checksums and warnings in isolated restore, reconcile independent revocation/deletion journal, and suppress scheduler/retries until recovery validated. Check last compatible code revision. No destructive production migration without exact scope.
3. Deploy same reviewed artifact to protected staging, run all required checks/UAT, independently review evidence, and get explicit scoped approval for production target and candidate. Confirm fallback can be used by owner without CMS. No site contact goes live with no verified receiver/policy/capture.
4. At approved production change: validate latest dispositions again, apply compatible migration if authorized, promote, recheck rendered public pages/canonical/legal/404, authenticated owner access, disabled/enable states and controlled production-safe synthetic capture/receipt only if separately scoped. Read back exact host/artifact/content generation; complete required observation window and sanitize incident evidence. Declare no release if readback is unclear; reconcile actual state.

## Recovery and daily operations

- Capture/DB incident: check exact prior outcome before retry; close form or serve eligible safe fallback (ensure approved manual fallback), preserve captured records and alert Yahya. No false successful state. Do not flip emergency flag via code rollback.
- Email incident: inquiry inbox remains authoritative. Yahya checks inbox and aged `queued/failed/unknown` statuses daily on operating days and reconciles with provider evidence, not a blind resend. Candidate automatic runner uses a fixed bounded interval and batch, locked leases, finite attempts and a sub-limit within the monthly all-in ceiling; exact schedule activation needs separate approval. Do not treat a notification API acknowledgment as owner inbox receipt.
- Bad code/content: freeze promotions; a compatible, still-eligible previous release may be reactivated only after latest disposition checks. Ineligible live material needs authorized containment/removal, not default “keep last good.” Recheck artifact and live public generation after action.
- Restore: isolate, validate versions, counts/links/media and warning-free completeness, apply current dispositions, suppress historical sends; if journal/verification unavailable keep affected routes/form off. Escalate provider, privacy, quota or identity failure; never work around Access or widen scope. Close only after exact-effect readback and owner acceptance.

Go/no-go owner receipt: exact artifact/release + current eligible content + approved fallback/domain/identity/recipient + hard cap + required test matrix + verified staging/recovery + production scope and observation owner. Any mandatory unknown is no-go; missing optional Work alone is not.

## HC-10 recovery and retention

### Retention and privacy requests

- Before collecting real inquiries, record the approved policy reference, ordinary retention days from capture, extension criteria, request-verification procedure, processor terms, backup expiry, and disposition/audit expiry. Configure `INQUIRY_RETENTION_POLICY_REF`, `INQUIRY_RETENTION_DAYS`, and the independent `DISPOSITION_DB`. Apply `journal-migrations/` to the journal database. Local preview uses a synthetic 90-day policy for new fixtures. Existing records with no assigned deadline appear under **Unscheduled** for review.
- In **Inquiries → Retention review**, inspect due cases. Apply an extension only to a specific inquiry after recording a policy reference and confirming the updated deadline. Verify a privacy request through the approved process before sharing, correcting, or deleting an inquiry. Keep correspondence and identity evidence in the approved private channel.
- Confirm each deletion explicitly. The application hides the inquiry and stops new email attempts when it records the deletion intent. It copies the opaque disposition to the independent journal and then removes the inquiry and outbox entry from the live database. An active email attempt can delay deletion. If journal confirmation fails, use **Pending deletions** to retry the existing operation. An inquiry deletion does not remove copies already stored in email or backups. Apply the approved expiry policy to those copies.
- For a content withdrawal, open the exact revision in CMS history and confirm withdrawal. A recorded withdrawal removes that revision from public eligibility and vetoes future publication or recovery. If the journal write is interrupted, use **Verify withdrawal journal** for the same revision and hold restore promotion until its journal entry is confirmed.
- Gmail notifications contain only a generic inbox link. Record provider acceptance and inbox receipt separately. For an unknown outcome, check the authorized recipient or provider evidence before deciding on any follow-up. The CMS remains the source of record.

### Containment and restore

1. Use **Contact form settings → Emergency closure** if the intake path is affected. Confirm that the approved fallback remains reachable. Hold publication and automatic email until the incident is understood.
2. Record the exact code artifact and release generation, schema, backup capture time and checksum, and current journal reference. Before freezing the journal for final reconciliation, resolve pending deletions and withdrawals from the active system. Archive the backup and journal separately in restricted storage under the approved retention schedule.
3. Import the verified backup into a newly created, protected candidate database. Apply compatible migrations and check schema, integrity, counts and release generation. Use the Cloudflare export and import procedure for the approved environment. A Time Travel restore overwrites its target in place, so keep that operation away from the active database during rehearsal. [D1 import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
4. Bind the isolated candidate as `RECOVERY_DB` and the current journal as `DISPOSITION_DB` on the protected recovery Worker. Set `RECOVERY_MODE=true`. Set a fresh opaque marker on the **candidate only** in `recovery_checkpoint.target_marker`, then bind the same value as `RECOVERY_TARGET_MARKER`. The owner recovery page checks the marker and rejects a candidate that matches the active binding. Keep the public route and mail dispatch closed during reconciliation.
5. Use the protected `/recovery/` owner page to reconcile. Capture stays closed. Archived `queued`, `retry_wait`, and `leased` notices are marked `unknown` for review. Previously terminal outcomes stay intact. With the active database bound, reconciliation requires every live deletion and withdrawal record to match the journal before it records a checkpoint. Verify the journal sequence, deletion effects, withdrawn routes, counts, fallback, denied private paths and restored release in the protected candidate. Rerun the reconciliation if the journal advanced. Resolve discrepancies before promotion.
6. Obtain independent review and Yahya's sign-off for the exact candidate, observed recovery time and recoverable point. Rotate the approved inquiry attempt signing secret before reopening capture so pre-restore attempt credentials expire. Follow the normal release review and verify the public readback. Reopen form and notification processing only after approved checks and record the result.

### Verification

```sh
npm run check
npm test
npm run build
npm run recovery:drill
```

The synthetic drill takes an online SQLite backup in a protected temporary directory, verifies its checksum before opening a distinct restore copy, and removes the temporary artifacts at exit. It reports only hashes, timings, counts and pass/fail results. It exercises the same disposition and outbox code as the Worker.

The 6 December local rehearsal verified the exact restored publication generation, applied one later inquiry deletion and one later revision withdrawal, suppressed three historical notifications, and observed zero notification attempts. Reconciliation was repeatable. The simulated backup was 90 seconds older than the failure, and one later inquiry fell outside the snapshot. That observation is local drill evidence. Hosted recovery objectives and notification receipt still require their own verification.

### Launch sign-off

| Item | Evidence required |
|---|---|
| Approved privacy and retention policy | Policy reference, ordinary and extended deadlines, requester verification, active and backup copy handling, disposition expiry, named operator. |
| Hosted rehearsal | Protected candidate IDs, candidate digest, journal sequence, counts, intended RPO and RTO, measured outcomes, controlled notification receipt, denial and assistive-technology checks. |
| Decision | Independent reviewer, Yahya's release approval, exact candidate and timestamp. |

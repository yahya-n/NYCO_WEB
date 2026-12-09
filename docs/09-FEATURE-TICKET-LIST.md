# DOCUMENT 09 — FEATURE TICKET LIST

NYCO | Website & CMS — Hallmark Coral · v1.0 local planning records · Owner: Yahya. Implementation evidence is linked on the relevant ticket. Assign review to an independent reviewer and bind the exact candidate and environment before promotion.

| ID | Priority | Depends on | Requirement | Scope → acceptance evidence |
|---|---|---|---|---|
| HC-01 | Launch | — | HC-R09 | Provider/account/cost feasibility → exact pricing ledger, peak/overage/fail-closed evidence and signed go/no-go at ≤₹1,000 before deeper work. |
| HC-02 | Launch | — | HC-R01, HC-R02, HC-R08 | Content/rights intake → approved claims, links, legal/contact evidence and ≥1 useful approved article, with marked withheld Work proof. |
| HC-03 | Launch | — | HC-R07 | UI handoff → Hallmark public/CMS states, mobile/focus/privacy notes and exact screen/approved output references (Doc 04). |
| HC-04 | Launch | HC-01 | HC-R05, HC-R08 | Runtime, owner host, auth fixtures/bindings → only exact Yahya MFA-authorized, no staging/prod alias leakage, protected assets and negative path tests. |
| HC-05 | Launch | HC-04 | HC-R02, HC-R05, HC-R08 | Schema, draft/version/release projection, rights and dispositions → transaction/version and draft/revocation tests, backup/restore seams. |
| HC-06 | Launch | HC-02, HC-03, HC-05 | HC-R01, HC-R02, HC-R07, HC-R10 | Build public shell/route templates/Insights and omit Work by default → accurate routes/status/nav/SEO, one actual eligible approved article and responsive review. |
| HC-07 | Launch | HC-03, HC-05 | HC-R04, HC-R05 | Custom owner CMS: content editor, draft previews, safe media selection, config and review/publish → owner sees current and draft versions; safe settings change only after explicit publication; authenticated mobile workflow. |
| HC-08 | Launch | HC-06, HC-07 | HC-R03, HC-R04, HC-R08 | Contact UI and authoritative capture → fields/config guard; close/enable with fallback; atomic commit/replay/unknown; disabled and stale contract tests. |
| HC-09 | Launch | HC-08 | HC-R06 | CMS inbox/detail and outbox → same record exactly once; status separation, actual controlled email and tests for unavailable/unknown/no replay past window. |
| HC-10 | **Launch** | HC-09 | HC-R05, HC-R06, HC-R08 | Retention review, approved deletion, independent disposition journal and isolated recovery. Local implementation and synthetic rehearsal completed. Hosted rehearsal, adopted retention policy and owner sign-off are launch gates. [Operations and evidence](10-DEPLOYMENT-AND-TESTING-RUNBOOK.md#hc-10-recovery-and-retention) |
| HC-11 | Launch | HC-10 | HC-R01, HC-R02, HC-R03, HC-R04, HC-R05, HC-R06, HC-R07, HC-R08, HC-R09, HC-R10 | Exact candidate review, load/cost, staging/UAT/go-no-go → all applicable doc 10 tests; owner approval, no assumption from test plan. Contains mandatory omission check, not Work activation. |
| HC-12 | Conditional | HC-02, HC-05, HC-06 | HC-R10 | Work index/detail with separately approved rights and activation; test prior omission, released eligibility and revocation. If attached to a release, add it to that release review as mandatory predecessor; otherwise keep out. |

## Definition of ready and done

Ready: explicit owner scope for the named change, relevant design/contract acceptance, bound provider/plan/privacy as needed, dependency completion, clean authorized work path, test plan and recovery/cost boundaries. Optional removal is preferred to budget expansion. Done: exact updated requirement/API/UI/test links, draft/live and rights behavior tested, review disposition, no unresolved required checks, and actual effects verified or marked not run. Supporting IDs do not invent a remote issue or establish release approval. Full trace: [requirements](01-PRODUCT-REQUIREMENTS.md) → these tickets → [test matrix](10-DEPLOYMENT-AND-TESTING-RUNBOOK.md).

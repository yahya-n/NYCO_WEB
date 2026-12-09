# Stitch handoff — Hallmark Coral

[Private project: NYCO | Website & CMS — Hallmark Coral](https://stitch.withgoogle.com/projects/12295463327388865012) · `projects/12295463327388865012` · [UI/UX brief](04-UI-UX-DESIGN-BRIEF.md) · [DESIGN.md](DESIGN.md)

## Source screen inventory

API list verified numbered assets 01–33 plus one prototype resource, not their final visual/functional behavior. Suffixes below identify exact screen resources under `projects/12295463327388865012/screens/`. Mobile resources are identified by API device metadata; image dimensions are not CSS viewport measurements. “Keep” means a design anchor, not approved output. “Adapt” means preserve direction, update scope/states. “Conditional/defer” means no mandatory launch design feature claim.

| Frame | Stitch title | Screen ID | Decision |
|---|---|---|---|
| 01 | Home — desktop (Refined) | `142a17eac3c5458f9fad56f140a427ce` | Adapt: house style, honest offers, Insights, omit unapproved proof |
| 02 | Home — mobile | `b5f553b07efd48f8aa42dfeca1c8630e` | Adapt: parity and real mobile states |
| 03 | Services | `05b3ee1c116144f8a5c08173e0d4904c` | Keep IA direction; align four routes |
| 04 | Business websites | `6d820dea642440e9883743b5b421284b` | Adapt detail template |
| 05 | Custom software and web apps | `a88c8bccb64c4964b346ee7582fccedc` | Adapt software/products group |
| 06 | Business process automation | `56424e847475433c820d559325ae8aeb` | Adapt automation detail/sections with frame 07 |
| 07 | Agentic AI automation and AI workflows | `0c875b891b9b4775b9e7b0fba3abb469` | Adapt automation group; describe service, no runtime AI |
| 08 | Digital products | `6158a43f6b30403e97755cfaca9deb64` | Adapt software/products group, no shop |
| 09 | SaaS products and services | `e6f80ff0621e46fab1c1e49b7a024f9d` | Adapt software/products group, no subscription feature |
| 10 | Work | `a97bf86e6a174ccebf0d9dddb30ece1d` | Conditional; omit until exact proof approval |
| 11 | From quote request to scheduled job | `01931994ed2c4733b5e4c9db6c189699` | Conditional example; not verified client work |
| 12 | About NYCO | `f0baf015aa7d45c3bf7047d2d88600ac` | Adapt legal identity/verified copy |
| 13 | Insights | `1216f7da21d54e04aae15b8df904659a` | Keep; ensure single-article listing works |
| 14 | What to include in a website brief | `50133ad7ec0d4d4a9c13ae91bf995c0c` | Keep article template; text approval separate |
| 15 | Start a project | `8a2236e68d4847ef820db911e76a69d3` | Adapt inquiry fields/states |
| 16 | Start a project on mobile | `2e660fad187440fba89d751b98a9df47` | Adapt inquiry mobile states and fallback |
| 17 | Project inquiry received | `5b191ed1ae124947997c4976ecddb71d` | Adapt to Contact success state only after durable capture |
| 18 | Frequently asked questions | `b8467c078d9447cba328afcf826e0b93` | Reuse pattern inline; standalone deferred |
| 19 | Privacy policy | `54345414cc9e460d9b13c95fac8ccbe2` | Keep readable layout; text approval required |
| 20 | Terms of use | `9c0c1ea9e35f4968b265acd413e5264a` | Conditional as applicable |
| 21 | Page not found | `f9d1f33d253a47a7aff56e7564f6b286` | Keep 404 template and recovery actions |
| 22 | CMS — sign in | `06d5e01a8a094f4cb7f0212e45288b79` | Adapt to branded gateway/native MFA, no fake password form |
| 23 | CMS — overview | `9a949be1fc2a469992677eade80bcbe6` | Adapt to single owner/real system state |
| 24 | CMS — content library | `33fc51ff42eb49738eaf2d69d8a40e37` | Keep with page, service and article types |
| 25 | CMS — page editor | `da3078ed5671413abb5b6037ed14ed60` | Adapt shared structured editor incl. article and private preview |
| 26 | CMS — publish review | `7d29913607984e6aaa4b9b9d5de2021f` | Adapt status/review/rights and confirm |
| 27 | CMS — media library | `2cced8355d3346d89023f82a998d4900` | Adapt to approved media browse/select only |
| 28 | CMS — inquiries | `c645ca8105494f0ba798e4d0703dd622` | Adapt authoritative inbox, desktop detail and notification state |
| 29 | CMS — navigation and brand | `718b6aa126754406bbb1b7827d76db9f` | Defer free-form controls, keep design system/eligible nav from templates |
| 30 | CMS — site settings | `6f61615262b94fd28a684f5ac88dcf27` | Adapt to first-class Contact form settings |
| 31 | CMS — team permissions and activity | `9663d30f7e5645a4b0cf30e1cbe1c4e7` | Defer teams/invites; keep necessary audit in publish workflows |
| 32 | CMS — inquiry detail on mobile | `cb819e491b1241b2854d3415e0f1fd96` | Adapt mobile owner detail with approved statuses |
| 33 | Cookie preferences | `8ddbcb0f6eae4decac57d48232696cad` | Defer; no optional trackers at launch |
| Prototype | NYCO Website & CMS Prototype | `5277699339b34384a9786c8c71b01973` | Reference only; no behavior, accessibility or code-adoption claim |

## Next exact design gaps, in order

1. 15/16 Contact states: validation, sending, received, stale settings, off with fallback, unknown receipt and failure. Check 17 does not masquerade as a standalone confirmation receipt.
2. 30 Contact form settings: dedicated desktop and mobile; visible immutable required structure, reviewed configurable service choices/Company, change review, disabled and unsaved/conflict states.
3. 28/32 inbox: desktop detail and mobile list, independently labeled inquiry/notification state, empty/denied/load error and safe delete confirmation.
4. 13/14 Insights responsive and single-content layout; adapt 05–09 template for Consulting & Integrations; cover mobile private preview/publish states. Review exact exports, device metadata and safe navigational destinations before visual acceptance.

## Copy-ready Stitch prompt (for later authorized use)

```text
Work within the existing private project “NYCO | Website & CMS — Hallmark Coral.” Preserve original frames and reuse the Hallmark Coral visual language: General Sans, warm paper #F8F4F1, cotton #FDFBF8, ink #1D1614, restrained coral #BA4A34, 8px corners, clean rules and visible keyboard focus. No gradients, nested cards or decorative badges. Use dark functional control borders, not a faint structural rule alone. Use synthetic content and no live lead information.

Design desktop and mobile Contact form states based on frames 15 and 16. Name, Email, Intent (Project or Consultation), Service (including Not sure), and Project description are required. Company is optionally visible. No budget, timeline, uploads, booking or visitor accounts. Use one clear send action and persistent email fallback. Design validation, sending, received only after confirmed capture, uncertain receipt, stale settings, limit/unavailable and disabled-with-fallback states. Do not promise delivery time. Use neutral placeholder fallback text, not invented addresses.

Design the owner-only form settings surface based on frame 30: fixed mandatory fields with editable labels/help; curated eligible service options with Not sure locked; optional Company visibility; confirmation copy; form on/off with fallback preview and confirmation. Show dirty/saving/saved draft, conflict, review, publishing and verified live as distinct. Follow the shared CMS shell. No team, role invites, arbitrary field builder or public draft URL. Render specific and actionable copy, readable narrow layouts, visible interaction states, and no fake testimonials or performance metrics.
```

No Google Stitch write, generation, sharing, upload or design application occurred in this documentation task.

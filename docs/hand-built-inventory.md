# Hand-built mechanism inventory

Status: proposal · 2026-12-09

The team runs on rules, hooks, message conventions, registries, prompts and scheduled jobs that were built by hand. Each one should become a feature of a product, so that our own setup is configuration and our team is the first install. This inventory lists each mechanism, the product that absorbs it, whether an outside user would need it, and the check that proves the product version works. After that check passes on the delivered revision, the hand-built copy is deleted.

A private companion keeps the same row IDs with exact locations, owners and deletion steps.

## Rules

- **One absorbing product per row.** Products: Agent Workbench (AWB), Ostrom, Semon, Duhem, and T3 Code upstream.
- **Public need.** "Yes" means an outside team would need the feature. "Ours" means only our setup needs it. Ours items stay private configuration and never become product features. A product feature takes our values as configuration and ships no team names, hosts or addresses.
- **Retirement pattern.** Each row follows the roster retirement: (1) the product owns the data and the behaviour; (2) the old interface is generated from the product while consumers still read it; (3) consumers get a local product snapshot with last-good behaviour on bad input; (4) each consumer cuts over after its check passes on the delivered revision; (5) the hand-built copy is deleted, with rollback by reinstalling the last reviewed revision.
- **Release guard.** Nothing in phases 0 and 1 changes the AWB v0.4 release path or the Ostrom self-hosted preview release path. Phase 2 onward starts after both ship.

## Order

| Phase | When | Contents |
| --- | --- | --- |
| 0 | Now | Private cleanups and design: rows marked phase 0. No product release path is touched. |
| 1 | Now, design and checks only | Lane status design, rule format and Duhem definitions. Code lands in phase 2. |
| 2 | After AWB v0.4 and the Ostrom preview ship | Lane status implementation, then everything that reads lane status. |
| 3 | After phase 2 | Decisions and owner actions. |
| 4 | After phase 2 | Harness gates and Worker dispatch in AWB. |
| 5 | Any time after phase 2 | Telemetry into Semon. |
| 6 | Filed now, absorbed when upstream ships | T3 Code upstream features. |
| — | Stays private | Ours items. |

## Inventory

### Phase 0: private cleanups

| ID | Mechanism | Absorbing product and feature | Public need | Depends on | Check that proves it | Phase |
| --- | --- | --- | --- | --- | --- | --- |
| chief-hourly-rollback | A disabled hourly intake task kept as rollback for the coordinator sweep | None; keep as fallback until the coordinator role has been stable for a week, then delete | Ours | coordinator-hourly | Exactly one hourly intake is active | 0 |
| coordinator-prompt-drift | The live hourly coordinator prompt still states superseded authority and scope rules | Config fix now; becomes coordinator-hourly | Ours | — | Prompt text matches the current coordinator rules | 0 |
| schedule-registry | A hand-kept list of scheduled jobs, owners, hosts and end conditions, with stale entries | Ostrom: schedule registry showing desired against observed jobs | Yes | — | Missing, paused, rebound and extra jobs show as drift; an unknown cap stays unknown | 0 cleanup, 3 product |
| queue-monitor | Queue length and oldest-age alerts built from replicated state | T3 Code: authoritative queue metric | Yes | — | Old queued runs don't inflate the live queue; an unavailable source differs from a verified zero | 0 fix, 6 product |

### Phase 1 and 2: lane status first

| ID | Mechanism | Absorbing product and feature | Public need | Depends on | Check that proves it | Phase |
| --- | --- | --- | --- | --- | --- | --- |
| lane-status | Managers hand-write status, progress, ETAs and results | Ostrom: status from code facts, then versioned deterministic rules, then a recorded assessment for what rules can't decide | Yes | checkpoint, case-acceptance | Board matches source facts on the same revision; stale input is shown; missing evidence gives unknown, never an invented outcome | 1 design, 2 code |
| checkpoint | Free-form status checkpoints | Ostrom: checkpoint API narrowed to next step, deadlines and failed routes | Yes | lane-status | An accepted update appears once on the right lane; a cross-lane write is rejected | 2 |
| goal-updates | Managers keep weekly goals by hand | Ostrom: goal ownership and structured key results | Yes | lane-status | Wrong-lane write denied; no duplicate open goal | 2 |
| case-acceptance | Plan cases are checked by hand against delivered work | Duhem: a receipt per plan case for the delivered revision; Ostrom reads it as progress | Yes | pinned-plan | Green CI or a merged PR alone can't close a case; a wrong revision stays open | 1 definitions, 2 consumer |
| pinned-plan | Approved plans pinned by path and commit; narrowing needs a cited reversal | Ostrom: plan registry; Duhem: contract-change review | Yes | case-acceptance | A narrowed or deleted case without an active reversal fails review | 2 |
| lane-freshness | A host script nudges silent lanes and checks tracked services | Ostrom: freshness from lane status, with subscriptions | Yes | lane-status | Silence is judged from fresh facts; a parked lane is skipped; one alert per episode | 2 |
| status-board | The coordinator hand-renders an hourly board and digest | Ostrom: board and digest generated from lane status | Yes | lane-status, case-acceptance | Side-by-side parity with the hand board at phone and desktop widths; no missing or duplicate decision | 2 |
| owner-digest | Twice-daily owner brief joining decisions, waits, delivery and cost | Ostrom: owner board from snapshots | Yes | lane-status, spend-rollups | Owner waits lead; spend scope and age visible; a missing source is marked | 2 |
| roster-file | A generated peer table still shipped to hosts and read by people and scripts | Ostrom: canonical roster; AWB: offline snapshot | Yes, roster; ours, the table | — | Parity on every join; incomplete export keeps the last good snapshot; a lane move preserves reply history | 2 |
| manager-enrolment | Hand reconciliation of roster, local role files, hook trust and model on handover | AWB: enrolment projected from the Ostrom roster | Yes | roster-file | The exact local Manager is enrolled; a wrong host or stale thread is excluded; rollback restores previous permissions | 2 |
| inbox-routing | Senders choose the coordinator, chief of staff or status log by hand | Ostrom: configurable routing by kind, urgency and authority | Yes | lane-status | Routine result goes to the coordinator; reserved or urgent request reaches the chief of staff; routine status stays out of both inboxes | 2 |
| alert-routing | Critical alerts pushed, warnings pulled and routed by hand | Ostrom: typed severity routing | Yes | inbox-routing | A mixed batch pushes only criticals; warnings stay readable and linked to their source | 2 |
| coordinator-hourly | A scheduled prompt drains inboxes and samples lane, wait and alert state | Ostrom: scheduled, versioned triage | Yes, triage; ours, the prompt | inbox-routing, status-board | Empty and failed inputs are distinct; a reserved request surfaces immediately; the exact PR head is rechecked | 2 |

### Phase 3: decisions and owner actions

| ID | Mechanism | Absorbing product and feature | Public need | Depends on | Check that proves it | Phase |
| --- | --- | --- | --- | --- | --- | --- |
| decision-authority | Prose assigns decision categories to roles; a veto returns a category to the owner | Ostrom: authority policy as configuration | Yes, engine; ours, values | roster-file | Allowed and denied actor and category pairs; a veto revokes the grant | 3 |
| owner-action | Prepared owner questions, cards and elapsed waits | Ostrom: decision inbox with T3 Code question cards | Yes | decision-authority | The card reaches the intended owner once; the answer resolves the linked action; open waits stay visible | 3 |
| decision-record | Owner answers linked and relayed by hand; policy changes cite them | Ostrom: auditable decision receipt with supersession | Yes | owner-action | An exact cited answer verifies; a superseded one fails; private references never reach public changes | 3 |
| direction-provenance | Authority-bearing relays and direction checked by sender and citation | Ostrom: authenticated direction and forwarding linked to the decision | Yes | decision-record | A spoofed or out-of-scope relay can't authorize work; the original stays available | 3 |
| escalation | A CLI prepares an action, blocker and deadline for the chief of staff | AWB: typed escalation into the Ostrom decision inbox | Yes | owner-action | Deadline and authority survive delivery; urgent asks skip batching | 3 |
| delegation | The coordinator decides routine categories and logs borderline calls | Ostrom: scoped delegation with audit | Yes | decision-authority | An eligible green head passes; plan narrowing is rejected; a borderline call is visible | 3 |
| objection | Recorded objection, then commit to the decision | Ostrom: objection on a decision | Yes | decision-record | Objection visible before and after the decision | 3 |
| attempt-stop | Diagnose after two failures; stop and rescope after three | Ostrom: attempt policy with events | Yes, engine; ours, limits | lane-status | Second failure pauses; third needs a diagnosis; fourth is denied | 3 |
| schedule-registry (product) | See phase 0 | Ostrom | Yes | lane-status | See phase 0 | 3 |

### Phase 4: harness gates and dispatch

| ID | Mechanism | Absorbing product and feature | Public need | Depends on | Check that proves it | Phase |
| --- | --- | --- | --- | --- | --- | --- |
| turn-limit | A hook counts Manager calls per turn and blocks past a limit; command-level allowlist | AWB: counted-action and command capabilities | Yes | manager-enrolment | Boundary, exempt and dispatch calls behave the same on every adapter | 4 |
| turn-approval | A text line in the first message admits approved Manager work | AWB: approval context attached to the turn, linked to a decision receipt | Yes | decision-record | A current-turn approval works; quoted, later or earlier text doesn't | 4 |
| inbox-admission | A hook admits only allowed message kinds at named inboxes and forces queue mode | AWB: typed intake | Yes | inbox-routing | Correlated result accepted; unrelated status rejected; an open question survives queued delivery | 4 |
| message-footer | A text footer carries sender, kind, reply link and ETA | T3 Code: structured message metadata; AWB keeps a legacy decoder | Yes | inbox-admission | One authoritative sender record; monotonic IDs; reply correlation across providers | 4, 6 |
| schedule-gate | Only approved Managers may start scheduled jobs or PR watches | AWB: schedule capability | Yes | schedule-registry | A registered job runs on its thread; a Worker or unregistered job is denied | 4 |
| worker-dispatch | Tier ladder, model routes, budgets and brief checklists in config and prose | AWB: dispatch profiles and structured briefs | Yes, engine; ours, values | — | Dispatch picks the declared tier and model, reports unsupported limits, and passes the brief's limits without extra authority | 4 |
| host-capabilities | No local builds on agent hosts; thermal gate; runner placement | AWB: host capabilities and job placement | Yes, engine; ours, hosts | — | An unsupported local job is denied; a typed job goes to an approved runner; a thermal stop is recorded | 4 |
| install-attestation | Installed versions checked against reviewed hashes | AWB: installation attestation; Ostrom shows drift | Yes | — | A wrong revision reports drift separately from health | 4 |

### Phase 5: telemetry

| ID | Mechanism | Absorbing product and feature | Public need | Depends on | Check that proves it | Phase |
| --- | --- | --- | --- | --- | --- | --- |
| budget-alerts | An hourly host script checks spend and coverage | Semon: budget observability; Ostrom receives the notice | Yes | — | Exact and estimated spend are labelled; stale input raises no fresh alert | 5 |
| spend-rollups | Host timers collect spend and owner-interaction counts for the dashboard | Semon: producer-owned snapshots; Ostrom only displays | Yes | — | Dashboard totals equal producer totals; the old timer is removed only after parity | 5 |
| runtime-metrics | A textfile collector and alert rules for services, heat, network and drift | Semon: runtime metrics; Ostrom: health cards | Yes | — | A stale exporter differs from a healthy service; each alert names its source | 5 |
| service-health | Local and public health probes for the control plane | Ostrom: packaged health; Duhem: public-entry probe | Yes | — | Local success can't hide a broken public path | 5 |

### Phase 6: T3 Code upstream

| ID | Mechanism | Absorbing product and feature | Public need | Depends on | Check that proves it | Phase |
| --- | --- | --- | --- | --- | --- | --- |
| idle-compaction | A timer sends compaction to idle Managers above a context threshold | T3 Code: native context maintenance | Yes | — | Boundary and cooldown cases; skip when queued, asked or locked; no duplicate on overlapping ticks | 6 |
| provider-failover | A monitor switches a Manager to a reviewed fallback model on outage and back after recovery | T3 Code: provider failover; the route map stays configuration | Yes, engine; ours, routes | roster-file | One switch per qualifying outage; no switch while busy; readback confirms before success | 6 |
| queue-question | Senders check for an open question before sending | T3 Code: delivery that preserves an open question | Yes | — | Queued send leaves the question intact and delivers once after the answer | 6 |
| question-timeout | A script defers a stalled owner card after a timeout | T3 Code: expiring question with deferred status | Yes | owner-action | Expiry is recorded once as deferred, never as approval | 6 |
| pr-watch-health | Scripts flag stale watches and nudge ready PRs | T3 Code: watch lifecycle and actionable notification | Yes | — | Draft, conflict and closed cases fire; a mixed actionable set stays quiet; a new head cancels the nudge | 6 |
| file-handoff | Attachments, a share CLI and Git references instead of pasted files | T3 Code: linked-environment attachments with checksums | Yes | — | Recipient verifies the checksum; unauthorized retrieval fails | 6 |
| read-only-review | Reviewer Workers run under hand-built read-only profiles | T3 Code: read-only delegate mode | Yes | — | Reads succeed and file or connector writes fail on every harness | 6 |

### Duhem

| ID | Mechanism | Absorbing product and feature | Public need | Depends on | Check that proves it | Phase |
| --- | --- | --- | --- | --- | --- | --- |
| ui-signoff | Golden-path checks at set widths and themes before UI releases | Duhem: reusable release journeys and sign-off receipts | Yes | — | Existing journeys run on the exact delivered revision | 2 |
| port-parity | Migration checklists of kept, planned and dropped behaviour | Duhem: old against new acceptance comparison | Yes | — | Every source case is classified; a missing consumer blocks retirement | 2 |
| restore-check | Scheduled encrypted backups with retention | Duhem: restore checks; backups stay configuration | Yes, check; ours, backups | — | A restore opens the expected schema with matching counts | 5 |

### Ours: stays private configuration

| ID | Mechanism | Why it stays private |
| --- | --- | --- |
| team-charters | Lane charters, ownership map and authority values | Values for decision-authority and inbox-routing |
| architect-review | Architecture review routing before decisions | Our review process |
| incident-practice | Postmortems, repeat-incident reviews and the friction retro cadence | Our process on top of Ostrom's friction log |
| owner-action-slo | Owner-action error budget and freeze rule | Our policy, fed by Semon and Duhem data |
| external-filings | Register of issues filed outside the org | Our record |
| glossary-audit | Private glossary and weekly undefined-term audit | Our documents |
| publication-steps | Launch claim checks and scheduled publishing jobs | Our content process |
| research-pulls | Weekly research prompt and nightly work slots | Our schedule, run through schedule-registry |
| host-janitors | Runner cleanup, quota checks and signing-expiry checks | Our hosts |
| search-helper | A private social search helper | Our tool |

# Operating model

**Owner-adopted operating model · 2026-12-06**

The owner adopted the dependency-layer model on December 6, 2026 (“Adopt as drawn”; owner decision in `699c10d9`, relayed by Coase `3cbc4675:2453`). This document records the operating rules, maps ownership of data that currently overlaps, and tracks the current violations and their removal plans. Product, infrastructure, credential, and deployment changes remain outside the scope of this document.

## 1. Operating principles

- **OM-01 — Apps are first-class product surfaces.** Ostrom, Hayek, Kirzner, Semon, and other apps expose their domain capabilities to the agents that work with them. Each app documents its product surface, the state it owns, and the agent entry points.\
  **Verification check** — Product review traces one representative job from the app surface through the documented agent entry point to the app's stored result.
- **OM-02 — Each app owns its domain state and storage.** Other apps resolve references to that state through the owner app. Each durable change has one authoritative write path through that app's domain logic.\
  **Verification check** — Design review names the owner for every new persisted field. A cross-app journey changes a record at the source and checks that the consumer reflects the new value without a second write.
- **OM-03 — Agents use documented machine interfaces.** Expose operations through MCP, CLI, and HTTP API as required by [interface parity (IP-01 through IP-06)](interface-parity.md). Record scoped exceptions in the capability registry.\
  **Verification check** — Use the IP-04 CI gate and compare success, invalid input, and permission errors for the same capability across its in-scope interfaces.
- **OM-04 — Apps return information to agents.** An app can send an agent a message or update durable state the agent can read. Document which path carries each result an agent needs.\
  **Verification check** — In a journey for a completed operation, verify either an agent read of the updated record or a delivery receipt for the message linked to that record.
- **OM-05 — Humans and agents work against the same state.** People use the app UI or work through an agent in chat. Both paths read the same records and submit changes under the caller's own permissions.\
  **Verification check** — Change a fixture through the UI and query it as an authorized agent, then change it through the agent entry point and check the UI for the same record ID and updated value.
- **OM-06 — One system of record per kind of data.** Consumers link or read by stable ID. Allow derived values that the consumer owns, such as Ostrom's management ratios calculated from Semon facts. Allow rebuildable copies under OM-07 so local reads and builds can continue when a source is unavailable.\
  **Verification check** — Map each field to its source and compare its stable ID or calculation inputs. Check that every path that edits a source field reaches its owner.
- **OM-07 — Keep generated views identifiable and rebuildable.** Agent memory, Markdown, and config can carry references and durable context. Live app status belongs at the source. Generated read-only views show the source and its freshness timestamp, or the pinned source revision and checksum for a build artifact. Automate refresh or verify the pinned copy in CI.\
  **Verification check** — Refresh a generated view after changing a source fixture and check the value and timestamp. For a vendored asset, compare SHA-256 against the pinned source in CI.
- **OM-08 — Share API contracts and write auditing.** Route comparable UI and agent actions through the same domain operation and audit path. Enforce permissions using verified caller identity, including Ostrom M4's pinned owner `sub` for owner decisions. Record the verified actor, capability, and originating interface. A request field cannot grant owner authority.\
  **Verification check** — Compare the audit records for permitted UI and agent writes. Exercise an owner-only decision with a verified owner credential, an agent credential, and an incorrect subject. Verify that only the owner can resolve it.
- **OM-09 — Read routine updates and push exceptions.** Agents normally query the source for routine progress. Use Ostrom M4 send or the nudge service for active decisions, blockers, and alerts. Send a record link when the recipient needs to act. Routine polling keeps agents informed without waking them for each update.\
  **Verification check** — Verify that a routine progress update becomes readable without sending a message. Trigger an actionable exception and trace the approved route to the intended recipient and source record.
- **OM-10 — Keep usable content visible during an outage.** Show static content or the last good read with its age and a plain-language stale or offline message. If no prior read exists, explain which part is unavailable and how to retry. See [UI-05 and UI-09](ui-aesthetics-guidelines.md).\
  **Verification check** — In a Duhem browser journey, make the upstream read fail with and without cached data. Verify that the briefing and navigation still render, the decision panel says “Decision status unavailable”, and recovery restores live status.

- **OM-11 — Read strictly downward through the four dependency layers.** From bottom to top: (1) Outside sources: T3, GitHub, Magpie, Alertmanager; (2) Facts: Semon, Duhem, Tolmap, Kirzner; (3) Control: Ostrom; (4) What people read: Hayek, the Ostrom UI and digest, budget alerts, and the AWB contact list. An app reads only the layer immediately below it through that layer’s owner API, live, and shows the data age. Reads never go upward and dependencies never form cycles. See OM-02, OM-06, and OM-07.\
  **Verification check** — Trace each app read to the immediately lower layer’s documented owner API, confirm age is shown, and check the dependency graph for upward edges or cycles.
- **OM-12 — No app reads another app’s tables or files.** Cross-app reads use the owner app’s documented API, never its database tables or local files. This reinforces OM-02.\
  **Verification check** — Review cross-app reads and verify each uses the owner’s documented API; confirm no consumer query or file read bypasses it.
- **OM-13 — No timer copies between apps.** Scheduled batch and timer jobs do not copy state from one app into another. A cache is allowed only when short-lived and labeled with its data age. This refines OM-06 and OM-07.\
  **Verification check** — Inspect scheduled jobs for cross-app writes; for each cache, verify its expiry and displayed source age.
- **OM-14 — Writes go into the owner app through its API.** Durable changes go directly to the owning app through its documented API under verified caller identity. See OM-02 and OM-08.\
  **Verification check** — Trace each durable cross-app write to the owner API and verify its audit record identifies the verified caller.
- **OM-15 — Onsager tokens are a pinned copy usable by any layer.** Shared design tokens from Onsager’s [`brand/tokens.css`](../brand/tokens.css) are vendored as a pinned, checksum-verified copy. Any layer may use that copy without creating a runtime upward dependency. This refines OM-07.\
  **Verification check** — Verify the vendored token file’s pinned revision and SHA-256 in CI, and confirm consumers do not fetch it at runtime.
- **OM-16 — Govern new connections and layer changes.** Add every new cross-app connection to the approved connections list for Chief of Staff review. Changing an app’s layer assignment requires owner approval.\
  **Verification check** — For each new connection, verify its entry and Chief of Staff review; for each layer change, verify the owner approval record.

## 2. System-of-record map

The map describes the December 5 review. Paths are relative to the product checkout where applicable. The fixes are proposals.

| Data type | System of record | Where it is duplicated today | Disposition | Concrete fix |
| --- | --- | --- | --- | --- |
| Briefing decisions and follow-ups | Ostrom owns decisions and follow-up goals. Hayek owns the briefing text. | Hayek's `briefings/**/*.md` and `briefs/*.md` carry body `Status:` labels. The brief index in Hayek's `README.md` repeats the classification. `scripts/build_portal.py` supports `decision_id` and conditionally includes `scripts/portal_decisions.js`. The audited owner bundle had zero IDs or decision panels. [Hayek audit][hayek-audit] | Remove | Reconcile labels against real decisions before removing them. Keep only a `decision_id` reference where there is a decision. Read the decision live and use its `followUpGoalId` to resolve the follow-up goal. Keep editorial metadata for informational reports and show unavailability when Ostrom cannot answer. |
| Lane roster and thread routing | Ostrom's `/v1/lanes` owns lane identity, status, and registered owner routing. The runtime owns actual thread state. | The hand-edited `peers.md` and agent memory repeat lane and thread routing. The file retains retired aliases that the live list omits. The live list also has ambiguous display names. The file supplies host-and-project attribution data that needs an explicit owner before replacing it. | Remove hand-edited routing. Keep (generated view) where local consumers need it. | Resolve conflicting entries against current thread registrations and key reads by lane ID. If a local cache is required, generate it with a source timestamp. Verify the freshness and attribution consumers against the same host/project mapping before retiring the file. |
| Weekly goals and progress | Ostrom goal records, updated through `ostrom goal set` and `ostrom goal complete`. | Lane memory, weekly checklists, and repo `README.md` status bullets are manually maintained places to look for progress. Versioned product roadmaps record longer-term intent. Live weekly completion belongs on the goal record. [Ostrom goal commands][ostrom-goals] | Link instead. Remove manual weekly status mirrors. | Link each weekly goal by stable ID, or read it with `ostrom goal get`. Preserve product roadmaps and link the relevant live goal from them when needed. |
| Agent telemetry and operational statistics | Semon owns session, run, token, cache, and valued-cost facts. Ostrom owns its control state, management ratios, GitHub/CI rollups and digest. Upstream platforms own their original event records. | The November 30 *Semon and Ostrom metrics ownership* inventory identifies overlap in historical T3 interactions and run outcomes (`src/platform/owner-interactions.ts`, `src/platform/t3-supervisor.ts` in Ostrom), alongside spend and analytics readouts. The December 4 *Get Semon data onto Ostrom within two minutes* review traces the extra scheduled SSH import and browser refresh. [Ostrom audit][ostrom-audit] | Keep (generated read-only view) for Semon facts and Ostrom calculations. Remove parallel historical collectors after reconciliation. | Read Semon directly and carry source and publication age through to Ostrom. Keep live wait supervision. Use the existing two-day comparison to match source coverage, host/time windows, issued versus answered prompts, and historical merge dates before removing an overlapping path. |
| Launch packs, post schedules, and publication state | Kirzner's local app database owns tracked campaign dates, channel state, and recorded receipts. The destination verifies that publication actually occurred. | Campaign import manifests repeat `target_date`, channel status, and optional posted evidence stored by `migrations/sqlite/0004_campaign_tracking.sql`. The standalone `campaign.md` runner also has its own approval and status workflow. Launch automation can repeat which post is due. [Campaign workflows][kirzner-campaigns] · [Campaign storage][kirzner-storage] | Keep (generated view) for handoff packs. Link instead for live schedule and channel state. | Use a manifest to stage approved input. After import, read dates, holds, status, and receipts from Campaigns or its machine interface. Have wake jobs query due work. Reconcile standalone runner receipts before replacing an existing execution path. |
| Shared design tokens and UX rules | Onsager's [`brand/tokens.css`](../brand/tokens.css) and [UI Aesthetics Guidelines](ui-aesthetics-guidelines.md). | Hayek vendors `brand/tokens.css` and its `test_shared_tokens_are_inlined_before_portal_rules` checks the rendered integration. Duhem imports `crates/duhem-dashboard/web/src/vendor/onsager-tokens.css`. Ostrom defines local styles in `src/platform/dashboard-v2.html`. [Duhem token import][duhem-tokens] | Keep (generated/vendored view). Link to shared UX rules. | Record the upstream commit for each vendored artifact and have CI compare the SHA-256 to that pin. Keep the rendered integration test. Map app-specific styles to the shared roles where applicable. |

## 3. Gaps against the operating model

The counts below are Duhem's direct source implementations over its reconstructed scope at [`8e30bb24`][duhem-audit], in CLI, MCP, HTTP API order. In the audit, direct implementations can still differ in contract or authorization. The callback and human-path columns describe documented paths, with runtime limits called out where they matter.

| App | Machine interface parity | App → agent | Human path | Key gap |
| --- | --- | --- | --- | --- |
| Ostrom | **49/84 · 2/84 · 78/84.** Scoped read-only MCP and private socket HTTP are distinct interfaces. | M4 sends to sessions. Agents can also read decisions, lanes, and goals. | Dashboard and agent threads use the control-plane records. Duhem counted **31/84** direct UI outcomes. | Close the machine contract gaps (OM-03) and retain verified actor identity and owner authorization across write paths (OM-08). Duhem found separate dispatch definitions and legacy socket attestations. [Ostrom audit][ostrom-audit] |
| Hayek | **0/14 · 0/14 · 0/14.** Static document serving and delegated Ostrom actions are outside its first-party API count. The lane counts **0/0** per interface. | Agents can read published reports. The decision integration reads Ostrom and delegates its writes there. | Duhem counted **14/14** source UI outcomes, including five decision outcomes whose controls were absent from the audited owner bundle. Readers can also work through the research agent. | Connect decision-bearing reports to Ostrom and exercise the resulting owner journey (OM-02, OM-05, OM-10). Define which document operations need a machine interface (OM-03). [Hayek audit][hayek-audit] |
| Semon | **37/51 · 13/51 · 29/51.** Shared native-query dispatch covers a subset. Viewer HTTP, analytics admission, and push have distinct boundaries. | Agents query session facts and analytics. Publishing updates to those facts is the routine feedback path. | Viewer (**12/51** direct, UI development paused) and agent queries. Ostrom shows derived telemetry views. | Serve the same Semon facts to Ostrom with age and coverage (OM-06, OM-07). Reconcile query scope and errors across machine interfaces (OM-03). [Semon audit][semon-audit] |
| Kirzner | **27/65 · 0/65 · 46/65.** CLI publication status and loopback HTTP use different result shapes. | Agent CLI or HTTP reads expose workspace revisions and publication evidence. | Campaigns and handoff UI (**21/65** direct), plus agent-driven CLI or HTTP work. | Make launch schedules and channel receipts queryable from the campaign record and align the publication contract across interfaces (OM-03, OM-05, OM-06). [Kirzner audit][kirzner-audit] |
| Tolmap | **18/29 · 7/29 · 15/29.** CLI and MCP share some query execution. MCP comparison has reduced scope. | Agents read maps, provenance, and available job state. | React map and library UI (**16/29** direct), plus agent queries over maps and snapshots. | Align comparison scope and query contracts, and verify caller attribution for writes (OM-03, OM-08). The audit gives no deployment credit for hosted or curated plans. [Tolmap audit][tolmap-audit] |
| Duhem | **not audited in `8e30bb24`.** The product README documents CLI execution and MCP action discovery and validation. | CI consumes the verdict and agents can read the resulting evidence. | People inspect release-gate evidence, and agents use the CLI or MCP tools. | Establish a scoped parity inventory before claiming coverage or callback completeness (OM-03, OM-04). [Duhem README][duhem-readme] |
| Agent Workbench | **24/24 · 0/24 · 0/24.** Duhem also lists **0/24** first-party UI outcomes. The lane's final UI scope is **0/0**. | Agents can inspect CLI status and lane output. | Operators use the CLI and work with agents in their harness. | Record scoped local-only exceptions and generate the supported CLI contracts from capability definitions (OM-03). [Agent Workbench audit][awb-audit] |

## 4. First three duplicates to remove

1. **Hayek's manual briefing and brief decision labels.** Thirty documents carried a pending-class label in the December 5 inventory, and the audited owner bundle had zero live decision bindings. A stale label can ask the owner to revisit a settled decision or hide a real follow-up. Reconcile each record and then render its current Ostrom state. [Hayek audit][hayek-audit]
2. **Hand-maintained routing in `peers.md` and agent memory.** Stale aliases can send a blocker to a parked thread while the responsible lane gets no message. Reconcile the live roster first, then make the registry the routing source and regenerate any local view that consumers still need.
3. **Parallel Semon and Ostrom telemetry paths.** The November 30 inventory found different event definitions and coverage for apparently comparable counts. The December 4 review found that a scheduled import could leave the dashboard on its last result after repeated failures. Read Semon directly, show age and coverage, and retire each duplicate after the existing reconciliation confirms comparable inputs.

## 5. Dependency layers and current violations

The owner adopted this model on 2026-12-06 (“Adopt as drawn”; owner decision in `699c10d9`, Coase `3cbc4675:2453`). Add every new cross-app connection to the approved connections list for Chief of Staff review; app layer changes require owner approval.

### Dependency layers

| Layer | Contents |
| --- | --- |
| 1 · Outside sources | T3, GitHub, Magpie, Alertmanager |
| 2 · Facts | Semon, Duhem, Tolmap, Kirzner |
| 3 · Control | Ostrom |
| 4 · What people read | Hayek, the Ostrom UI and digest, budget alerts, the AWB contact list |

### Current violations

| Violation | Rule(s) | Owner | Plan |
| --- | --- | --- | --- |
| Spend rollup (`ostrom-spend-rollup.timer` / `ostrom-spend-rollup`) | OM-11, OM-13 | Deming · Fleet / Semon / Ostrom | Phase 2 pause brought forward (`3cbc4675:2441`); replace with Ostrom live reads of Semon `/api/analytics/spend` v2 (`semon#890`), then remove the timer, drop-in, and legacy alerts. |
| Digest cost script (`digest_cost_readout.py`) | OM-11, OM-13 | Semon · Telemetry / Ostrom | Retire alongside the spend rollup once the Ostrom digest reads Semon’s live `/api/analytics/spend` v2 API with source age and coverage. |
| Old Ostrom collectors (`owner-interactions` / historical telemetry collectors) | OM-11, OM-13 | Ostrom · Control Plane / Semon | Keep live wait supervision; retire historical telemetry overlap after Semon/Ostrom reconciliation confirms matching coverage and windows. |
| Budget alerts on raw tables (`hosts/hp-code-2/budget-alerts`) | OM-11, OM-12 | Deming · Fleet / Semon | Migrate `budget-alerts` from direct `semon query sql` views/tables to Semon’s live `/api/analytics/spend` HTTP API once Phase 2 endpoints stabilize. |
| Hayek status labels (`briefings/**/*.md`, `briefs/*.md`, `README.md`) | OM-11, OM-12 | Hayek · Research | Reconcile against Ostrom decisions, bind decision-bearing reports by `decision_id`, and render live Ostrom status + age (keeping editorial metadata only for non-decision reports). |
| Kirzner import files (campaign manifests / standalone `campaign.md` runner) | OM-11, OM-12, OM-13 | Kirzner · Growth | Keep manifests as approved staging input only; read live schedule, holds, status, and receipts via Kirzner’s API and reconcile standalone runner receipts before retirement. |
| Ostrom’s local styles (`src/platform/dashboard-v2.html`) | OM-15 | Ostrom · Control Plane | Vendor pinned `brand/tokens.css` with CI SHA-256 verification and migrate local dashboard styles to shared token roles. |

[duhem-audit]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/docs/audits/2026-12-05-interface-parity.md#scope-and-scoring
[hayek-audit]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/docs/audits/2026-12-05-interface-parity.md#hayek-1
[ostrom-audit]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/docs/audits/2026-12-05-interface-parity.md#ostrom-contract-evidence
[semon-audit]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/docs/audits/2026-12-05-interface-parity.md#semon-contract-evidence
[kirzner-audit]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/docs/audits/2026-12-05-interface-parity.md#kirzner
[tolmap-audit]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/docs/audits/2026-12-05-interface-parity.md#tolmap
[awb-audit]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/docs/audits/2026-12-05-interface-parity.md#agent-workbench
[duhem-readme]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/README.md
[duhem-tokens]: https://github.com/onsager-ai/duhem/blob/8e30bb24c7e9b901910fb029e876807dc0685aee/crates/duhem-dashboard/web/src/main.tsx#L8
[ostrom-goals]: https://github.com/onsager-ai/ostrom/blob/93c2c6d0c1055d5248f2fa72fb670f5893d64c15/docs/platform.md#command-line
[kirzner-campaigns]: https://github.com/onsager-ai/kirzner/blob/a6fb14e43f1c52cac1c0c888a596a618c9b82621/README.md#campaign-tracking-and-phone-handoffs
[kirzner-storage]: https://github.com/onsager-ai/kirzner/blob/a6fb14e43f1c52cac1c0c888a596a618c9b82621/migrations/sqlite/0004_campaign_tracking.sql

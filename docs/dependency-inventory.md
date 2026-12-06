# Dependency inventory

Draft for review. This public subset records dependencies that can be verified from public source. Each row represents a unique combination of consumer, owner, operation, and access mechanism. Repeated calls and endpoints within a row provide additional evidence for that dependency. The findings establish what the pinned code can execute. Installed schedules and deployments can differ.

## Application data

| Consumer | Owner | Operation and mechanism | Evidence |
| --- | --- | --- | --- |
| Ostrom | Semon | Read analytics by HTTP and save snapshots in Ostrom. | The [sync timer and service][sync-timer] run [the client][semon-http], which also supports the [checkpoints timer][checkpoint-timer]. [The store][semon-store] persists returned payloads and parity samples. |
| Ostrom | Semon | Read warehouse data with the Semon SQL CLI and save spend observations in Ostrom. | [The spend client][semon-sql] queries warehouse views and tables. [The observer][semon-observer] periodically refreshes per-session snapshots when configured. [The pricing import][pricing-import] runs a separate report and feeds an [Ostrom write command][ostrom-writes]. |
| Ostrom | Kirzner | Read monitoring summaries by HTTP and save adoption snapshots in Ostrom. | [The adoption timer][adoption-timer] invokes [the collector][adoption-client]. Its configured read uses [Kirzner's summary endpoint][kirzner-api] and records returned profiles, posts, page views, and publication events. |

The first and third rows use owner APIs and persist foreign data on a schedule. The second also depends on the owner's warehouse schema. These distinctions matter when reviewing the paths against the [operating model](operating-model.md).

Kirzner's [manifest import][kirzner-import] reads caller-supplied staging input into Kirzner's campaign store. Its [standalone runner][kirzner-runner] reads and updates a campaign workspace. Those source paths establish two places to reconcile campaign state. A dependency on a separate app would require evidence of that app as the input owner.

## Verification tools

| Consumer | Owner | Operation and mechanism | Evidence |
| --- | --- | --- | --- |
| Ostrom | Duhem | Consume verification evidence through a pinned CLI in CI. | [Dashboard workflow][ostrom-duhem] |
| Kirzner | Duhem | Consume verification evidence through a pinned CLI in CI. | [Release gate][kirzner-duhem] |
| Semon | Duhem | Consume verification evidence through a pinned CLI in a candidate-verification script. | [Native-home verification][semon-duhem] |

These three tool dependencies belong to verification workflows. The application-data table contains three dependencies.

## Source coverage

Pinned Tolmap queries locate source files and their import adjacency. Executable callers establish the HTTP target or CLI command. Timer definitions establish the entry point and cadence, and the invoked code establishes the read and the durable write. An unresolved target needs call-site evidence before it can be assigned an owner.

[sync-timer]: https://github.com/onsager-ai/ostrom/tree/2db6f8cd941b41cea0cab9652219a664928e43d4/contrib/systemd
[semon-http]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/src/platform/semon-api.ts#L556
[checkpoint-timer]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/contrib/systemd/ostrom-semon-checkpoints.timer#L5
[semon-store]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/src/platform/store.ts#L4192
[semon-sql]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/src/platform/spend.ts#L165
[semon-observer]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/src/platform/cli.ts#L935
[pricing-import]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/contrib/systemd/ostrom-pricing-pilot-import.sh#L23
[ostrom-writes]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/src/platform/cli.ts#L783
[adoption-timer]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/contrib/systemd/ostrom-adoption-collect.timer#L5
[adoption-client]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/src/platform/adoption.ts#L364
[kirzner-api]: https://github.com/onsager-ai/kirzner/blob/a6fb14e43f1c52cac1c0c888a596a618c9b82621/src/http.rs#L247
[kirzner-import]: https://github.com/onsager-ai/kirzner/blob/a6fb14e43f1c52cac1c0c888a596a618c9b82621/src/campaigns_track/mod.rs#L250
[kirzner-runner]: https://github.com/onsager-ai/kirzner/blob/a6fb14e43f1c52cac1c0c888a596a618c9b82621/src/campaign/workspace.rs#L122
[ostrom-duhem]: https://github.com/onsager-ai/ostrom/blob/2db6f8cd941b41cea0cab9652219a664928e43d4/.github/workflows/ci.yml#L99
[kirzner-duhem]: https://github.com/onsager-ai/kirzner/blob/a6fb14e43f1c52cac1c0c888a596a618c9b82621/.github/workflows/checks.yml#L119
[semon-duhem]: https://github.com/onsager-ai/semon/blob/c6aae69b79bdeb3c0c4ce877056786afbffb518f/.duhem/native-homes/run.sh#L30

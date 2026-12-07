# Dependency inventory

This inventory cites the three application dependencies corroborated by the public source links below. The [operating model](operating-model.md#5-dependency-layers-and-current-violations) also records retirement plans; private operational evidence for those plans stays with its owners. Each row represents a unique combination of consumer, owner, operation, and access mechanism. Repeated calls and endpoints within a row provide additional evidence for that dependency. The findings establish what the pinned code can execute. Installed schedules and deployments can differ.

## Application data

| Consumer | Owner | Operation and mechanism | Evidence |
| --- | --- | --- | --- |
| Ostrom | Semon | Read analytics by HTTP and save snapshots in Ostrom. | The [sync timer and service][sync-timer] run [the client][semon-http], which also supports the [checkpoints timer][checkpoint-timer]. [The store][semon-store] persists returned payloads and parity samples. |
| Ostrom | Semon | Read warehouse data with the Semon SQL CLI and save spend observations in Ostrom. | [The spend client][semon-sql] queries warehouse views and tables. [The observer][semon-observer] periodically refreshes per-session snapshots when configured. [The pricing import][pricing-import] runs a separate report and feeds an [Ostrom write command][ostrom-writes]. |
| Ostrom | Kirzner | Read monitoring summaries by HTTP and save adoption snapshots in Ostrom. | [The adoption timer][adoption-timer] invokes [the collector][adoption-client]. Its configured read uses [Kirzner's summary endpoint][kirzner-api] and records returned profiles, posts, page views, and publication events. |

The first and third rows violate OM-13 by persisting owner API data on a schedule. The second also violates OM-12 by depending on the owner's warehouse schema.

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

## Checking an app checkout

The [approved connections](../approved-connections.json) list the reviewed target
paths by consumer, owner, operation, mechanism, and purpose. The target reads are
request-time reads, with the documented outside-source monitoring and ingest
paths. The Hayek deep-request entries remain conditional on a live owner bridge.
OM-13 exceptions use `exception: "OM-13"`, a public Onsager GitHub `migration_plan` URL, and a `target_date` in `YYYY-MM-DD` format; after that date they are reported as `overdue` without failing CI; see [OM-13](operating-model.md#om-13--no-timer-copies-between-apps).
The [layer diagram](approved-dependencies.md) is generated from this list.

Run the checker against an app's Git checkout with Python 3.10 or newer. For a
checkout containing several jobs, use `--scope` to select the tracked paths
belonging to the named consumer.

```sh
python3 checks/dependencies/check.py check --checkout ../ostrom --consumer Ostrom
```

App GitHub Actions workflows can run the same check after their checkout step.
Pin the action to the full Onsager commit SHA that the app has reviewed.

```yaml
- uses: onsager-ai/onsager/checks/dependencies@<reviewed-full-commit-sha>
  with:
    consumer: Ostrom
```

Report mode exits successfully when it finds violations. Once a retirement lands
in an app, add `--enforce <retirement-id>` (or the action's `enforce` input) to
reject a recurrence of that specific finding. The report includes retirement IDs
and source locations. Repeat `--enforce` or use space-separated action input
values to enable several retirements. Coverage warnings stay advisory.

The checker recognizes the source shapes in this inventory, including known
client wrappers, owner-bound store readers, and systemd unit pairs with traced
reads and writes. It considers tracked source in the supplied checkout and
reports unresolved targets for the supported call shapes. It skips test and
verification fixtures and never executes app code or follows installed units,
live configuration, remote shell invocations, or other repositories. A clean
report covers the recognized shapes only. Changes to wrappers, schedulers, and
storage access still need review under OM-11 through OM-16.

Onsager CI checks the diagram and the scanner regressions and runs the action in
report mode on the pinned public Ostrom checkout. App owners still need to add
the pinned action in their own repos and opt in to each retirement gate once
their replacement has landed.

Regenerate the diagram after changing the approved list.

```sh
python3 checks/dependencies/check.py diagram > docs/approved-dependencies.md
```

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

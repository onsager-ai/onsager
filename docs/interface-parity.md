# Interface parity

- **IP-01 — One capability registry.** Define each user-facing capability, schema, arguments, help text, and permissions once. Generate CLI commands, MCP tools, HTTP API routes, and UI actions where a UI exists from that registry.\
  **Why** — Agents and people can use the same capabilities through their available interface.
- **IP-02 — Uniform contracts.** Match capability names, parameter shapes, structured error codes, and authorization rules across CLI, MCP, HTTP API, and UI.\
  **Why** — The same call behaves predictably when someone switches interfaces.
- **IP-03 — Authenticated caller identity.** Derive the actor for every call from a verified caller credential or an authenticated registered session or thread. Reject caller identities supplied as arguments.\
  **Why** — Each action is attributed to the caller who actually performed it.
- **IP-04 — CI parity gate.** Fail CI when a capability exposed in CLI, MCP, or HTTP API is missing from one of the other interfaces, unless the registry explicitly records a scoped exception.\
  **Why** — CI catches drift before a missing interface leaves work dependent on shell access.
- **IP-05 — Structured results and write audit logs.** Return machine-readable results and errors that state what to fix in every interface. Audit-log every mutating call with its verified caller, capability, and interface.\
  **Why** — Agents and people can diagnose failures and trace writes.
- **IP-06 — Generated documentation.** Generate CLI `--help`, MCP tool descriptions, and API reference docs from the capability registry.\
  **Why** — Each interface documents the same current contract.

## Product audit rubric

- Count the registry capabilities in scope for each interface.
- Report coverage as `n/m` for CLI, MCP, HTTP API, and UI, where `n` is implemented and `m` is in scope.
- Mark intentionally absent or paused UIs explicitly and cite any scoped registry exceptions.
- List each gap and the plan to close it.

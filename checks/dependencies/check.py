#!/usr/bin/env python3
"""Report source-backed cross-app connections from one tracked checkout."""

import argparse
from dataclasses import dataclass
from datetime import date, datetime, timezone
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
FIELDS = ("consumer", "owner", "operation", "mechanism", "target")
RETIREMENTS = (
    "semon-sync", "semon-sql", "spend-observer", "spend-rollup", "digest-cost",
    "pricing-pilot", "kirzner-adoption", "awb-pilot", "awb-routing",
    "budget-sql", "t3-collector", "lane-attribution",
)
SOURCES = {".ts", ".tsx", ".js", ".mjs", ".py", ".rs", ".sh", ".service", ".timer"}
# Preserve offsets. Match at executable positions while still allowing a call's
# arguments to contain string literals. This is a lexical filter, not a parser.
LITERALS = re.compile(
    r"""//[^\n]*|/\*[\s\S]*?\*/|\#[^\n]*|"""
    r"""(?P<literal>'''[\s\S]*?'''|"{3}[\s\S]*?"{3}|"""
    r""""(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`)"""
)


@dataclass
class Source:
    path: str
    text: str

    def __post_init__(self):
        self.text = LITERALS.sub(
            lambda match: match[0] if match["literal"] else re.sub(r"[^\n]", " ", match[0]),
            self.text,
        )
        self.code = LITERALS.sub(lambda match: re.sub(r"[^\n]", " ", match[0]), self.text)

    def find(self, pattern):
        for match in re.finditer(pattern, self.text, re.MULTILINE):
            start = match.end() - len(match[0].lstrip())
            if self.code[start].strip():
                return match
            if (Path(self.path).suffix in {"", ".sh"} and pattern.startswith("^")
                    and self.code[start:match.end()].strip()):
                # Shell permits a quoted command word such as "$PYTHON_BIN".
                return match
        return None

    def location(self, match):
        return f"{self.path}:{self.text.count(chr(10), 0, match.start()) + 1}"


@dataclass(frozen=True)
class Edge:
    consumer: str
    owner: str
    operation: str
    mechanism: str
    target: str
    evidence: tuple
    retirement: str = ""


def sources(checkout, scope):
    files = subprocess.check_output(["git", "-C", str(checkout), "--literal-pathspecs", "ls-files", "-z", "--", scope])
    for name in files.decode().split("\0"):
        path = Path(name)
        if not name or any(part in {"test", "tests", "fixtures", "vendor", "node_modules", ".duhem"}
                           for part in path.parts):
            continue
        if re.search(r"(?:^test_|[_\-.](?:test|spec)(?:[._-]|$))", path.name):
            continue
        if path.suffix not in SOURCES and path.suffix:
            continue
        file = checkout / path
        if file.resolve() != file or not file.is_file():
            continue
        with file.open("rb") as stream:
            if not path.suffix and not stream.read(2) == b"#!":
                continue
            stream.seek(0)
            data = stream.read(1024 * 1024 + 1)
        if len(data) > 1024 * 1024:
            yield Source(name, ""), f"{name}: source exceeds 1 MiB"
        else:
            yield Source(name, data.decode("utf-8", errors="replace")), None


def scan(consumer, files):
    edges, warnings = [], set()

    def emit(owner, mechanism, target, *evidence, operation="read", retirement=""):
        edges.append(Edge(consumer, owner, operation, mechanism, target, evidence, retirement))

    def trace(*clauses):
        evidence = []
        for path, pattern in clauses:
            source = files.get(path)
            match = source.find(pattern) if source else None
            if not match:
                return ()
            evidence.append(source.location(match))
        return tuple(dict.fromkeys(evidence))

    def schedules(stem, command):
        """Follow installed command names in checked-in systemd unit pairs."""
        evidence = []
        for path in sorted(files):
            if not re.fullmatch(stem + r"\.timer", Path(path).name):
                continue
            service = Path(path).with_suffix(".service")
            resolved = trace((path, r"^On(?:Calendar|BootSec|UnitActiveSec|StartupSec|ActiveSec|UnitInactiveSec)\s*="),
                             (str(service), r"^ExecStart=.*" + command))
            unit = files[path].find(r"^Unit\s*=\s*(\S+)")
            if resolved and (unit is None or unit[1] == service.name):
                evidence.extend(resolved)
            else:
                warnings.add(f"{path}: schedule entry point could not be resolved")
        return tuple(evidence)

    if consumer == "Ostrom":
        api = "src/platform/api.ts"
        cli = "src/platform/cli.ts"
        semon = "src/platform/semon-api.ts"
        adoption = "src/platform/adoption.ts"
        spend = "src/platform/spend.ts"
        sql = trace((spend, r'exec\(bin, args,'), (spend, r'run\(bin, \["query", "sql",'))
        if sql:
            emit("Semon", "sql", "warehouse", *sql, retirement="semon-sql")
        observer = trace((cli, r'refreshSpendSnapshots\(store, spend, signal\)'),
                         (spend, r'store\.upsertSpendSnapshot\(lookup\.snapshot\)'))
        if sql and observer:
            emit("Semon", "scheduled sql copy", "spend snapshots", *sql, *observer,
                 retirement="spend-observer")

        sync = trace((cli, r'return new PlatformApiClient\([^\n]+\.request\("POST", "/v1/semon/sync"'),
                     (api, r'await syncSemonAnalytics\(store,'),
                     (semon, r'fetcher\(new URL\(endpointPaths\[endpoint\], url\)'),
                     (semon, r'spend:\s*"/api/analytics/spend"'),
                     (semon, r'store\.recordSemonAnalyticsSync\(snapshots, parity,'))
        schedule = schedules(r"ostrom-semon-(?:sync|checkpoints)", r"\bostrom(?:-platform)? semon sync\b")
        if sync and schedule:
            emit("Semon", "scheduled http copy", "analytics snapshots", *schedule, *sync,
                 retirement="semon-sync")
        elif schedule:
            warnings.add("Semon sync: scheduled HTTP read and persistence could not both be traced")

        collect = trace((cli, r'result = await collectAdoption\('),
                        (cli, r'return syncKirznerAdoption\(store,'),
                        (adoption, r'return read\(fetcher, new URL\("/api/monitoring/summary", config\.baseUrl\)'),
                        (adoption, r'await collectKirznerAdoption\('),
                        (adoption, r'store\.record(?:PageViewSnapshots|PublicationEvents)\('))
        schedule = schedules(r"ostrom-adoption-collect", r"\bostrom(?:-platform)? adoption collect\b")
        if collect and schedule:
            emit("Kirzner", "scheduled http copy", "monitoring summary", *schedule, *collect,
                 retirement="kirzner-adoption")
        elif schedule:
            warnings.add("Kirzner adoption: scheduled HTTP read and persistence could not both be traced")

        t3 = trace(("src/platform/owner-interactions.ts", r'join\([^\n]+"statev2\.sqlite"'),
                   ("src/platform/owner-interactions.ts", r'new DatabaseSync\(dbPath, \{ readOnly: true'),
                   (cli, r'store\.upsertOwnerInteractionRollup\(readNativeT3OwnerInteractions\('))
        if t3:
            emit("T3", "raw store", "telemetry", *t3, retirement="t3-collector")
        mcp = trace(("src/platform/t3-supervisor.ts", r'await client\.readEnvironment\('),
                    ("src/platform/t3-supervisor.ts", r'client\.(?:streamEvents|pollEvents)\('))
        if mcp:
            emit("T3", "mcp", "live supervision", *mcp)
        github = trace(("src/platform/github-observer.ts", r'args = \["api", "--hostname", "github\.com"'),
                       ("src/platform/github-observer.ts", r'await exec\("gh", args,'))
        if github:
            emit("GitHub", "owner cli", "repository monitoring", *github)
        rollup = schedules(r"ostrom-spend-rollup", r"\bostrom-spend-rollup\b")
        if rollup and not any(Path(path).name in {"ostrom-spend-rollup", "ostrom-spend-rollup.sh"}
                              for path in files):
            warnings.add("Ostrom spend rollup: invoked program is outside the checkout")

    if consumer == "Semon":
        materialize = "crates/semon-cli/src/materialize.rs"
        t3_ingest = trace((materialize, r'self\.materialize_received_t3\(path,'),
                          (materialize, r'\.materialize_t3\(&config, local, local_db\)'))
        if t3_ingest:
            emit("T3", "raw ingest", "telemetry", *t3_ingest)

    if consumer == "Hayek":
        portal = "scripts/portal_decisions.js"
        wrapper = trace((portal, r'apiBase = "/owner/api/hayek"'),
                        (portal, r'await fetch\(apiBase \+ path, options\)'))
        read = trace((portal, r'=> request\("/decisions/" \+ id\)'))
        confirm = trace((portal, r'await request\("/m4/confirmations", \{'),
                        (portal, r'await request\("/m4/decisions/" \+ id \+ "/resolve", \{'))
        if wrapper and read:
            emit("Ostrom", "http", "decisions", *wrapper, *read)
        if wrapper and confirm:
            emit("Ostrom", "owner-verified http", "decisions", *wrapper, *confirm, operation="write")

    for source in files.values():
        if source.path.endswith((".timer", ".service")):
            continue
        scan_calls(source, emit, warnings)
        scan_known_calls(consumer, source, emit, warnings, schedules)

    return sorted(set(edges), key=lambda edge: tuple(vars(edge).values())), sorted(warnings)


def scan_calls(source, emit, warnings):
    # Resolve known literal calls and owner-bound URL construction. For a
    # dynamic method, the call gives coverage evidence but no policy verdict.
    http = re.compile(
        r'\b(?P<call>fetch(?:er|Impl)?|getJson|requests\.(?:get|post|put|patch|delete))\('
        r'\s*(?:new URL\(\s*(?P<route>"[^"\n]*"|\x27[^\x27\n]*\x27)\s*,\s*'
        r'(?P<origin>[\w.]+)\s*\)|'
        r'(?P<arg>"[^"\n]*"|\x27[^\x27\n]*\x27|\x60[^\x60]*\x60|[\w.]+))'
    )
    for match in http.finditer(source.text):
        if not source.code[match.start()].strip():
            continue
        location = source.location(match)
        target = match["route"] or match["arg"]
        target = target[1:-1] if target[0] in "\x27\x22\x60" else target
        suffix = source.text[match.end():match.end() + 250].lstrip()
        options = re.match(r",\s*(\{[^{}]*\})", suffix)
        method = re.search(r"""\bmethod\s*:\s*["']([A-Z]+)["']""", options[1]) if options else None
        call = match["call"]
        if call.startswith("requests."):
            operation = "read" if call == "requests.get" else "write"
        elif call == "getJson" or suffix.startswith(")") or (
            options and not re.search(r"\bmethod\b|\.\.\.|\[", options[1])
        ):
            operation = "read"
        elif method:
            operation = "read" if method[1] in {"GET", "HEAD"} else "write"
        else:
            warnings.add(f"{location}: HTTP method or target is unresolved")
            continue

        origin = match["origin"] or ""
        if re.match(r"https://api\.github\.com(?:/|$)", target):
            emit("GitHub", "http", "repository monitoring", location, operation=operation)
        elif target == "/api/analytics/spend" and (
            re.fullmatch(r"(?:\w+\.)?semon(?:BaseUrl|Url|Origin)", origin)
        ):
            schema = source.find(r"""(?:schema\s*[!=]=?=?\s*|schema:\s*)["']semon-analytics-spend/v2["']""")
            if schema:
                emit("Semon", "http", "spend v2", location, source.location(schema), operation=operation)
            else:
                warnings.add(f"{location}: Semon spend contract version is unresolved")
        elif target == "/api/monitoring/summary" and (
            re.fullmatch(r"(?:\w+\.)?kirzner(?:BaseUrl|Url|Origin)", origin)
        ):
            emit("Kirzner", "http", "monitoring summary", location, operation=operation)
        elif not target.startswith(("https://", "http://")):
            warnings.add(f"{location}: HTTP target is unresolved")

    stores = (
        ("Ostrom", "platform.sqlite"), ("T3", "statev2.sqlite"),
        ("Kirzner", "kirzner.sqlite3"), ("Agent Workbench", "pilot-events.jsonl"),
    )
    for owner, basename in stores:
        match = source.find(
            r'''\b(?:DatabaseSync|sqlite3\.connect|readFile(?:Sync)?|read_to_string|File::open)'''
            r'''\(\s*["'][^"'\n]*\b''' + re.escape(basename) + r'''["']'''
        )
        if match:
            emit(owner, "raw store", "telemetry" if owner == "T3" else "owner store",
                 source.location(match))
    dsn = source.find(r'''\b(?:connect|PgPool::connect)\(\s*["']postgres(?:ql)?://[^"'\n]*/semon(?:[?"'])''')
    if dsn:
        emit("Semon", "raw store", "warehouse", source.location(dsn))
    dynamic_store = source.find(
        r'\b(?:DatabaseSync|sqlite3\.connect|PgPool::connect)\(\s*[a-zA-Z_]\w*\s*[,)]'
    )
    if dynamic_store:
        warnings.add(f"{source.location(dynamic_store)}: store owner is unresolved")


def scan_known_calls(consumer, source, emit, warnings, schedules):
    name = Path(source.path).name

    def evidence(*patterns):
        matches = [source.find(pattern) for pattern in patterns]
        return tuple(source.location(match) for match in matches) if all(matches) else ()

    if consumer == "Ostrom":
        if name == "adoption.ts":
            github = evidence(r'read\(fetcher, \x60https://api\.github\.com/repos/')
            if github:
                emit("GitHub", "http", "repository monitoring", *github)
        if name == "host-metrics.ts":
            for origin, target, route in (
                ("ALERTMANAGER", "alerts", r"alertmanager\}/api/v2/alerts"),
                ("PROMETHEUS", "Prometheus metrics", r"prometheus\}/api/v1/query"),
            ):
                monitoring = evidence(
                    rf'env\["OSTROM_{origin}_URL"\]', rf'getJson\(\x60\$\{{{route}',
                    r'await fetchImpl\(endpoint,',
                )
                if monitoring:
                    emit("Alertmanager", "http", target, *monitoring)

    if consumer == "Semon":
        for path, owner, mechanism, target, retirement, patterns in (
            ("analytics_pilot_attempts.rs", "Agent Workbench", "raw file", "pilot events", "awb-pilot",
             (r'\.join\("[^"\n]*pilot-events\.jsonl"\)', r'open_read_only_input\(path\)')),
            ("analytics_t3_snapshots.rs", "Agent Workbench", "raw file", "Chief routing", "awb-routing",
             (r'read_json\(&state\.join\("[^"\n]*workers\.json"\)',)),
            ("analytics_spend.rs", "roster file", "raw file", "lane attribution", "lane-attribution",
             (r'\.join\("[^"\n]*peers\.md"\)', r'read_regular_file\(&path,')),
            ("analytics_magpie.rs", "Magpie", "http", "billing and quotas", "",
             (r'\.http\s*\.get\(url\)\s*\.header\(', r'self\.get\(url\)')),
        ):
            if name == path:
                hits = evidence(*patterns)
                if hits:
                    emit(owner, mechanism, target, *hits, retirement=retirement)

    if consumer == "budget-alerts" and name == "budget-alerts":
        sql = evidence(r'subprocess\.run\(\s*\[str\([^\n]+/semon"\), "query", "sql",',
                       r'\bsql\(\s*"SELECT ')
        if sql:
            emit("Semon", "sql", "warehouse", *sql, retirement="budget-sql")
        roster = evidence(r'PEERS_FILE\s*=\s*[^\n]+peers\.md',
                          r'alert_recipients\(path=PEERS_FILE\)', r'path\.read_text\(')
        if roster:
            emit("roster file", "raw file", "lane attribution", *roster, retirement="lane-attribution")

    if consumer == "Ostrom" and name in {"ostrom-pricing-pilot-import.sh", "ostrom-spend-rollup",
                                         "ostrom-spend-rollup.sh"}:
        stem = name.removesuffix(".sh")
        schedule = schedules(re.escape(stem), rf'\b{re.escape(stem)}\b')
        if not schedule:
            return
        shell_ostrom = r'(?:[^\s"\x27]*/)?ostrom|"\$OSTROM_BIN"'
        remote = r'(?:ssh|"\$SSH_BIN")[ \t]+'
        # The rollup passes a JSON argument. Digest and pricing feed JSON to
        # stdin. Bound each match to the corresponding shell data flow.
        rollup = evidence(
            rf'^[ \t]*(\w+)=\$\((?:{shell_ostrom})[^\n]*\bspend query-semon\b[^\n]*\)'
            rf'(?:[^\n]*\n){{1,4}}[ \t]*{remote}[^\n]*'
            r'\bspend record-rollup\b[^\n]*--rollup[^\n]*\$\{?\1\b'
        )
        digest = evidence(
            r'^[ \t]*(?:python3?|"\$PYTHON_BIN")[^\n]*digest_cost_readout\.py[^\n]*\|\s*'
            rf'{remote}[^\n]*(?:\\\n[^\n]+)?\bspend record-digest-cost\b[^\n]*--stdin-json'
        )
        pricing = evidence(
            r'^SEMON_PRICING_SCRIPT=.*requested_route_pilot\.py',
            r'^[ \t]*"\$THERMAL_GATE_BIN"[^\n]+"\$PYTHON_BIN" "\$SEMON_PRICING_SCRIPT"'
            r'(?:[^\n]*\\\n)?[^\n]*>\s*"\$report_file"',
            rf'^[ \t]*{remote}[^\n]*(?:\\\n[^\n]+)?\bspend record-pricing-pilot\b'
            r'[^\n]*--stdin-json[^\n]*<\s*"\$report_file"',
        )
        for retirement, hits in (("spend-rollup", rollup), ("digest-cost", digest), ("pricing-pilot", pricing)):
            if hits:
                emit("Semon", "scheduled sql copy", retirement, *schedule, *hits, retirement=retirement)
        if not (rollup or digest or pricing):
            warnings.add(f"{source.path}: indirect CLI read and write could not both be traced")


def assess(edge, policy, layers, today=None):
    today = today or datetime.now(timezone.utc).date()
    rules = []
    source_layer = layers[edge.consumer]
    owner_layer = layers.get(edge.owner)
    if owner_layer is not None and source_layer <= owner_layer:
        rules.append("OM-11")
    if edge.mechanism in {"raw store", "raw file", "raw ingest", "sql", "scheduled sql copy"}:
        if not (edge.mechanism == "raw ingest" and source_layer == 2 and owner_layer == 1):
            rules.append("OM-12")
    if edge.mechanism.startswith("scheduled "):
        rules.append("OM-13")
    key = tuple(getattr(edge, field) for field in FIELDS)
    entry = policy.get(key)
    if isinstance(entry, dict) and entry.get("exception") == "OM-13":
        if date.fromisoformat(entry["target_date"]) < today:
            return "overdue", []
        return "exception", []
    if edge.operation == "write" and edge.mechanism != "owner-verified http" and not policy.get(key):
        rules.append("OM-14")
    if key not in policy:
        rules.append("OM-16")
    elif policy[key] and not rules:
        return "conditional", rules
    return ("violation" if rules else "approved"), rules


def diagram(data):
    lines = [
        "# Approved dependency layers", "",
        "Generated from [approved-connections.json](../approved-connections.json).",
        "Prometheus belongs to the Alertmanager monitoring stack in Layer 1.",
        "Dashed arrows require a live owner bridge.", "", "```mermaid", "flowchart TD",
    ]
    nodes = {}
    for level, apps in data["layers"].items():
        lines.append(f'    subgraph layer{level}["Layer {level}"]')
        for app in apps:
            node = f"n{len(nodes)}"
            nodes[app] = node
            lines.append(f'        {node}["{app}"]')
        lines.append("    end")
    for edge in data["connections"]:
        style = "-.->" if edge.get("condition") else "-->"
        label = f'{edge["operation"]} {edge["target"]} ({edge["mechanism"]})'
        if edge.get("exception") == "OM-13":
            label += f' (OM-13 exception, target {edge["target_date"]})'
        lines.append(f'    {nodes[edge["consumer"]]} {style}|"{label}"| {nodes[edge["owner"]]}')
    return "\n".join([*lines, "```", ""])


def validate_connections(data):
    """Validate OM-13 migration metadata in the approved connections list."""
    for index, row in enumerate(data["connections"], start=1):
        has_exception = "exception" in row
        has_migration_plan = "migration_plan" in row
        has_target_date = "target_date" in row
        if not has_exception:
            if has_migration_plan or has_target_date:
                raise ValueError(f"connection {index}: migration_plan and target_date require exception")
            if row.get("mechanism") == "sql":
                raise ValueError(f"connection {index}: sql mechanism requires OM-13 exception")
            continue
        if row["exception"] != "OM-13":
            raise ValueError(f"connection {index}: exception must be OM-13")
        if not has_migration_plan or not has_target_date:
            raise ValueError(f"connection {index}: OM-13 requires migration_plan and target_date")
        plan = row["migration_plan"]
        parsed = urlsplit(plan) if isinstance(plan, str) else None
        if (parsed is None or parsed.scheme != "https" or parsed.netloc != "github.com"
                or not re.fullmatch(r"/onsager-ai/[A-Za-z0-9_.-]+(?:/.*)?", parsed.path)):
            raise ValueError(f"connection {index}: migration_plan must be an https://github.com/onsager-ai/ URL")
        target_date = row["target_date"]
        try:
            if not isinstance(target_date, str) or date.fromisoformat(target_date).isoformat() != target_date:
                raise ValueError
        except ValueError:
            raise ValueError(f"connection {index}: target_date must be YYYY-MM-DD") from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("check")
    check.add_argument("--checkout", type=Path, required=True)
    check.add_argument("--consumer", required=True)
    check.add_argument("--scope", default=".", help="Git path within the supplied checkout")
    check.add_argument("--enforce", action="append", choices=RETIREMENTS, default=[])
    render = commands.add_parser("diagram")
    render.add_argument("--check", action="store_true")
    args = parser.parse_args()

    data = json.loads((ROOT / "approved-connections.json").read_text())
    try:
        validate_connections(data)
    except ValueError as error:
        parser.exit(1, f"approved-connections.json: {error}\n")
    layers = {app: int(level) for level, apps in data["layers"].items() for app in apps}
    if args.command == "diagram":
        generated = ROOT / "docs/approved-dependencies.md"
        expected = diagram(data)
        if not args.check:
            print(expected, end="")
            return 0
        if generated.read_text() != expected:
            parser.exit(1, "docs/approved-dependencies.md differs from approved-connections.json\n")
        return 0

    if args.consumer not in layers or layers[args.consumer] == 1:
        parser.error("consumer must be an app listed in approved-connections.json")
    checkout = args.checkout.resolve()
    policy = {tuple(row[field] for field in FIELDS): row.get("condition") for row in data["connections"]}
    policy.update({tuple(row[field] for field in FIELDS): row for row in data["connections"]
                   if row.get("exception")})
    files, limited = {}, []
    for source, warning in sources(checkout, args.scope):
        files[source.path] = source
        if warning:
            limited.append(warning)
    if not files:
        parser.error("no tracked source files in the selected checkout and scope")
    edges, warnings = scan(args.consumer, files)
    failed = False
    for warning in sorted(set(limited + warnings)):
        print(f"COVERAGE {warning}")
    for edge in edges:
        if edge.consumer == edge.owner:
            continue
        status, rules = assess(edge, policy, layers)
        retirement = f" [{edge.retirement}]" if edge.retirement else ""
        print(f"{status.upper()}{retirement} {edge.consumer} -> {edge.owner} "
              f"{edge.operation} {edge.target} via {edge.mechanism}"
              f'{" (OM-13 exception OVERDUE since " + policy[tuple(getattr(edge, field) for field in FIELDS)]["target_date"] + ")" if status == "overdue" else ""}'
              f"{' (' + ', '.join(rules) + ')' if rules else ''}")
        for location in edge.evidence:
            print(f"  {location}")
        failed |= status == "violation" and edge.retirement in args.enforce
    print(f"Mode: {'enforce ' + ', '.join(args.enforce) if args.enforce else 'report only'}")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())

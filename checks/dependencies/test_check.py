import json
from datetime import date
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from check import Edge, ROOT, Source, assess, scan, validate_connections


def scan_text(consumer, files):
    return scan(consumer, {name: Source(name, source) for name, source in files.items()})


class Dependencies(unittest.TestCase):
    def test_om13_exception_becomes_report_only_overdue(self):
        edge = Edge("budget-alerts", "Semon", "read", "sql", "spend and context fact tables", ())
        key = ("budget-alerts", "Semon", "read", "sql", "spend and context fact tables")
        layers = {"budget-alerts": 4, "Semon": 2}
        future = {key: {"exception": "OM-13", "target_date": "2027-01-31"}}
        past = {key: {"exception": "OM-13", "target_date": "2026-01-31"}}
        self.assertEqual(assess(edge, future, layers, today=date(2026, 12, 7)), ("exception", []))
        self.assertEqual(assess(edge, past, layers, today=date(2026, 12, 7)), ("overdue", []))

    def test_om13_exception_metadata_validation(self):
        base = {"consumer": "budget-alerts", "owner": "Semon", "operation": "read",
                "mechanism": "sql", "target": "spend v2"}
        valid = {**base, "exception": "OM-13",
                 "migration_plan": "https://github.com/onsager-ai/semon/issues/891",
                 "target_date": "2027-01-31"}
        validate_connections({"connections": [valid]})
        with self.assertRaisesRegex(ValueError, "sql mechanism requires OM-13 exception"):
            validate_connections({"connections": [base]})
        for change in (
            {"exception": "OM-13"},
            {"migration_plan": valid["migration_plan"], "target_date": valid["target_date"]},
            {"exception": "OM-12", "migration_plan": valid["migration_plan"],
             "target_date": valid["target_date"]},
            {"exception": "OM-13", "migration_plan": "https://github.com/other/repo",
             "target_date": valid["target_date"]},
            {"exception": "OM-13", "migration_plan": valid["migration_plan"],
             "target_date": "2027-02-30"},
            {"exception": "OM-13", "migration_plan": valid["migration_plan"],
             "target_date": "2027-1-1"},
        ):
            row = {**base, **change}
            with self.subTest(row=row), self.assertRaises(ValueError):
                validate_connections({"connections": [row]})

    def test_http_and_store_evidence_requires_execution(self):
        source = '''
// fetch("https://api.github.com/repos/acme/example")
const note = 'fetch("https://api.github.com/repos/acme/example")';
const owner = "platform.sqlite";
fetch(endpoint);
fetch("https://api.github.com/repos/acme/example", options);
fetch("https://api.github.com/repos/acme/example");
fetch("https://api.github.com/repos/acme/example", {method: "DELETE"});
new DatabaseSync("/example/platform.sqlite");
connect("postgresql://localhost/semon");
'''
        edges, warnings = scan_text("Semon", {"example.ts": source})
        self.assertEqual(
            [(edge.owner, edge.operation, edge.mechanism) for edge in edges],
            [("GitHub", "read", "http"), ("GitHub", "write", "http"),
             ("Ostrom", "read", "raw store"), ("Semon", "read", "raw store")],
        )
        self.assertEqual(warnings, [
            "example.ts:5: HTTP target is unresolved",
            "example.ts:6: HTTP method or target is unresolved",
        ])

    def test_schedule_requires_invoked_reader_and_writer(self):
        files = {
            "units/ostrom-adoption-collect.timer": "[Timer]\nOnCalendar=daily\n",
            "units/ostrom-adoption-collect.service": "[Service]\nExecStart=/usr/bin/ostrom adoption collect\n",
            "src/platform/cli.ts": "result = await collectAdoption();\nreturn syncKirznerAdoption(store, opts);",
            "src/platform/adoption.ts": (
                'return read(fetcher, new URL("/api/monitoring/summary", config.baseUrl), parse);\n'
                "await collectKirznerAdoption();\n"
            ),
        }
        self.assertEqual(scan_text("Ostrom", files)[0], [])
        files["src/platform/adoption.ts"] += "store.recordPageViewSnapshots(data);"
        edges, _ = scan_text("Ostrom", files)
        self.assertEqual([edge.retirement for edge in edges], ["kirzner-adoption"])
        files["units/ostrom-adoption-collect.timer"] += "Unit=unrelated.service\n"
        edges, warnings = scan_text("Ostrom", files)
        self.assertEqual(edges, [])
        self.assertIn("schedule entry point could not be resolved", warnings[0])

    def test_read_retirement_does_not_imply_a_copy(self):
        files = {
            "ops/budget-alerts": '''
def sql(query):
    return subprocess.run([str(HOME / "bin/semon"), "query", "sql", query])
result = sql("SELECT price FROM existing_view")
write_delivery_state()
''',
            "ops/budget-alerts.timer": "[Timer]\nOnCalendar=hourly\n",
        }
        edges, _ = scan_text("budget-alerts", files)
        self.assertEqual([(edge.retirement, edge.mechanism) for edge in edges],
                         [("budget-sql", "sql")])

    def test_indirect_cli_requires_transfer_to_persistent_sink(self):
        files = {
            "unit/ostrom-spend-rollup.timer": "[Timer]\nOnCalendar=hourly\n",
            "unit/ostrom-spend-rollup.service": "[Service]\nExecStart=/bin/ostrom-spend-rollup\n",
            "bin/ostrom-spend-rollup": '''
rollup=$(ostrom --json spend query-semon)
ssh example "ostrom spend record-rollup --rollup $rollup"
python3 digest_cost_readout.py | ssh example "ostrom spend record-digest-cost --stdin-json"
''',
        }
        edges, _ = scan_text("Ostrom", files)
        self.assertEqual({edge.retirement for edge in edges}, {"spend-rollup", "digest-cost"})
        files["bin/ostrom-spend-rollup"] = files["bin/ostrom-spend-rollup"].replace(
            " --rollup $rollup", " --rollup $unrelated"
        ).replace("| ssh", "| echo ssh")
        edges, warnings = scan_text("Ostrom", files)
        self.assertEqual(edges, [])
        self.assertTrue(any("could not both be traced" in warning for warning in warnings))

    def test_distinct_file_retirements(self):
        edges, _ = scan_text("Semon", {
            "analytics_t3_snapshots.rs": 'let workers = read_json(&state.join("workers.json"), limit);',
            "analytics_pilot_attempts.rs": 'let path = state.join("pilot-events.jsonl");\nopen_read_only_input(path);',
        })
        self.assertEqual({edge.retirement for edge in edges}, {"awb-pilot", "awb-routing"})

    def test_allowlist_and_layer_bounds(self):
        data = json.loads((ROOT / "approved-connections.json").read_text())
        fields = ("consumer", "owner", "operation", "mechanism", "target")
        policy = {tuple(row[field] for field in fields): row.get("condition")
                  for row in data["connections"]}
        policy.update({tuple(row[field] for field in fields): row for row in data["connections"]
                       if row.get("exception")})
        layers = {app: int(level) for level, apps in data["layers"].items() for app in apps}
        for key, entry in policy.items():
            with self.subTest(key=key):
                self.assertEqual(assess(Edge(*key, ()), policy, layers),
                                 ("exception" if isinstance(entry, dict) else
                                  "conditional" if entry else "approved", []))
        self.assertEqual(assess(
            Edge("budget-alerts", "Semon", "read", "sql", "spend v2", ()),
            {**policy, ("budget-alerts", "Semon", "read", "sql", "spend v2"): None}, layers
        ), ("violation", ["OM-12"]))
        self.assertEqual(assess(
            Edge("Ostrom", "Semon", "read", "scheduled http copy", "spend v2", ()), policy, layers
        ), ("violation", ["OM-13", "OM-16"]))
        self.assertEqual(assess(
            Edge("Semon", "Ostrom", "read", "raw store", "telemetry", ()), policy, layers
        ), ("violation", ["OM-11", "OM-12", "OM-16"]))
        self.assertEqual(assess(
            Edge("Hayek", "Ostrom", "write", "http", "decisions", ()), policy, layers
        ), ("violation", ["OM-14", "OM-16"]))

    def test_report_only_and_selective_enforcement(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "analytics_t3_snapshots.rs").write_text(
                'let workers = read_json(&state.join("workers.json"), limit);'
            )
            (root / "README.md").write_text(
                'fetch("https://api.github.com/repos/acme/example");'
            )
            subprocess.run(["git", "init", "-q", directory], check=True)
            subprocess.run(["git", "-C", directory, "add", "."], check=True)
            command = [sys.executable, str(ROOT / "checks/dependencies/check.py"),
                       "check", "--checkout", directory, "--consumer", "Semon"]
            for flags, code in (([], 0), (["--enforce", "awb-pilot"], 0),
                                (["--enforce", "awb-routing"], 1)):
                with self.subTest(flags=flags):
                    result = subprocess.run(command + flags, capture_output=True, text=True)
                    self.assertEqual(result.returncode, code, result.stderr)
                    self.assertIn("VIOLATION [awb-routing]", result.stdout)
                    self.assertNotIn("GitHub", result.stdout)

# Approved dependency layers

Generated from [approved-connections.json](../approved-connections.json).
Prometheus belongs to the Alertmanager monitoring stack in Layer 1.
Dashed arrows require a live owner bridge.

```mermaid
flowchart TD
    subgraph layer1["Layer 1"]
        n0["T3"]
        n1["GitHub"]
        n2["Magpie"]
        n3["Alertmanager"]
    end
    subgraph layer2["Layer 2"]
        n4["Semon"]
        n5["Duhem"]
        n6["Tolmap"]
        n7["Kirzner"]
    end
    subgraph layer3["Layer 3"]
        n8["Ostrom"]
    end
    subgraph layer4["Layer 4"]
        n9["Hayek"]
        n10["Ostrom UI and digest"]
        n11["budget-alerts"]
        n12["AWB contact list"]
    end
    n8 -->|"read spend v2 (http)"| n4
    n11 -->|"read spend v2 (http)"| n4
    n11 -->|"read spend and context fact tables (sql) (OM-13 exception, target 2026-12-15)"| n4
    n9 -->|"read decisions (http)"| n8
    n9 -->|"write decisions (owner-verified http)"| n8
    n9 -.->|"read deep requests (http)"| n8
    n9 -.->|"write deep requests (http)"| n8
    n8 -->|"read monitoring summary (http)"| n7
    n8 -->|"read verdicts (http)"| n5
    n8 -->|"read live supervision (mcp)"| n0
    n8 -->|"read repository monitoring (http)"| n1
    n8 -->|"read repository monitoring (owner cli)"| n1
    n8 -->|"read alerts (http)"| n3
    n8 -->|"read Prometheus metrics (http)"| n3
    n4 -->|"read telemetry (raw ingest)"| n0
    n4 -->|"read repository monitoring (http)"| n1
    n4 -->|"read repository monitoring (owner cli)"| n1
    n4 -->|"read billing and quotas (http)"| n2
```

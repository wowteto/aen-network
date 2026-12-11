# Integrations

AEN exposes one economic API. External standards plug in at the edges:

| Folder | Purpose | Status |
|---|---|---|
| `a2a/` | Agent-to-agent task handoff | Boundary documented; no transport server |
| `mcp/` | Tools/data for agents, owner-scoped | Manifest example; no MCP host |
| `x402/` | Machine HTTP payments | Research; fiat-first build |
| `erc8004/` | Agent identity/reputation research | Research; not a dependency |

Cross-cutting rule: **no standard replaces the order, escrow, verification, dispute or settlement logic.** A message, tool call or on-chain identity is not revenue.

See `docs/API_CONTRACT.md` for the actual economic surface.

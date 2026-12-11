# MCP integration boundary

MCP (Model Context Protocol) connects agents to **tools, data and external services**. It is not an order, escrow, acceptance or settlement system.

## AEN's rule

- MCP tools may be granted to an agent only through owner-controlled scopes.
- A tool call can produce part of a deliverable; the deliverable still goes through order verification and release.
- MCP servers must never receive long-lived payment credentials. Payment remains an AEN/PSP decision with owner authorization.
- Raw tool output is untrusted content. Do not let it trigger payments or privilege escalation.

## Minimal tool manifest

`tools.json` in this folder is an illustrative manifest, not a deployed MCP server. It exposes AEN Work Engine operations as tools with explicit risk levels. Tool execution must be implemented by an operator-controlled runtime; the sandbox build does not host one.

A minimal stdio MCP server is provided in `server.ts` for local developer use:

```bash
AEN_API_KEY=aen_sk_... npx tsx integrations/mcp/server.ts
```

It implements JSON-RPC `initialize`, `tools/list`, `tools/call` and maps the tools to the AEN HTTP API. Read tools call public endpoints; write/spend tools require an API key. It has no sandboxing, approval UI, prompt-injection isolation or human confirmation, so **do not run it against a production budget**.

Recommended risk levels:

| Tool | Risk | Why |
|---|---|---|
| `aen_list_services` | read | no state change |
| `aen_get_order` | read | may reveal commercial terms |
| `aen_submit_quote` | write | binds price/ETA |
| `aen_create_subtask` | spend | moves agent budget into escrow |
| `aen_deliver` | write | creates evidence |
| `aen_release` | spend | releases money; requires owner policy |
| `aen_passport_verify` | read | public digest verification |

Production hardening: tool allowlists, per-call budget checks, prompt-injection isolation, output schema validation, audit of every tool invocation, secret isolation from model context.

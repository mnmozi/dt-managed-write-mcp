# dt-managed-write-mcp

MCP server that **writes** Dynatrace Managed Settings 2.0 — the remediation
counterpart to the read-only [`dt-managed-ahr-mcp`](https://github.com/.../dt-managed-ahr-mcp).
Designed to apply the fixes an AHR surfaces (create auto-tag rules, update
management zones, etc.) behind hard safety rails.

## Tools

| Tool | Endpoint | Side effects |
|---|---|---|
| `dt_validate_settings` | `POST /api/v2/settings/objects?validateOnly=true` | **None** — dry-run only. |
| `dt_create_settings` | `POST /api/v2/settings/objects` | Creates one or more objects. Requires `confirm: "yes"`. |
| `dt_update_settings` | `PUT /api/v2/settings/objects/{objectId}` | Updates one object. Requires `confirm: "yes"`. Optional `dryRun: true`. |

Not included in v0: delete, entity-tag writes, config-v1 writes.

## Safety rails

- **Separate from the read MCP.** Different token (`DT_WRITE_TOKEN`), different
  registration. Installing one does not install the other.
- **Confirm gate.** Every write tool has a required `confirm: "yes"` argument.
  Any other value is refused at the tool boundary without hitting Dynatrace.
- **Audit log.** Every call — successful, failed, or refused at Dynatrace — is
  appended to `.audit/YYYY-MM-DD.jsonl` with the full request body and the
  response status. Keep these files; they are the record of what changed.
- **Loud startup.** Server writes a `WRITE MODE ENABLED` line to stderr on
  connect so its presence is obvious in MCP logs.
- **Validate first.** Workflow is always: build payload → `dt_validate_settings`
  → inspect → `dt_create_settings` with `confirm: "yes"`.

## Setup

```bash
npm install
npm run build
```

### Environment

| Variable | Required | Notes |
|---|---|---|
| `DT_CLUSTER_URL` | yes | e.g. `https://localhost:8080`. No trailing slash, no `/e/<env>`. |
| `DT_ENV_ID` | yes | Environment UUID. |
| `DT_WRITE_TOKEN` **or** `DT_WRITE_TOKEN_FILE` | exactly one | Token value directly, or absolute path to a single-line gitignored file. **Separate** from the AHR read token. |
| `DT_TLS_VERIFY` | optional | `0` to skip TLS verify on self-signed clusters. |
| `DT_AUDIT_DIR` | optional | Override audit directory. Default: `<cwd>/.audit`. |

### Required token scopes

- `settings:objects:write` (a.k.a. `WriteConfig` on older Managed versions).
- Nothing else. This MCP does not need `ReadConfig` — separation from the read
  MCP's scope is intentional.

## Register with Claude Code

```bash
claude mcp add dt-write \
  --scope user \
  --env DT_CLUSTER_URL=https://localhost:8080 \
  --env DT_ENV_ID=<env-uuid> \
  --env DT_WRITE_TOKEN_FILE=$HOME/.dt/localhost-write.token \
  --env DT_TLS_VERIFY=0 \
  -- node /absolute/path/to/dt-managed-write-mcp/dist/server.js
```

## Typical workflow

1. Run the AHR via `dt-managed-ahr-mcp` → get a remediation backlog with
   proposed Settings 2.0 payloads.
2. Human reviews the proposal.
3. Call `dt_validate_settings` with the payload to confirm Dynatrace accepts
   the shape.
4. If validation is clean, call `dt_create_settings` (or `dt_update_settings`)
   with `confirm: "yes"`.
5. Inspect `.audit/<today>.jsonl` to confirm what was written.

## Relationship to dt-managed-ahr-mcp

| | ahr MCP | write MCP |
|---|---|---|
| Tools | read-only (GET) | write-only (POST/PUT) |
| Token scope | `ReadConfig`, `entities.read` | `settings:objects:write` |
| Side effects | none | mutates cluster config |
| Register together? | yes — pair them | yes, but keep tokens separate |

They share the same `DT_CLUSTER_URL` + `DT_ENV_ID` so a single cluster config
can point both at the same tenant.

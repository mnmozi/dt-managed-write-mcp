#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig, ConfigError } from "./config.js";
import { DtWriteClient } from "./dt-client.js";
import { AuditLog } from "./audit.js";
import { registerValidateSettings } from "./tools/validate-settings.js";
import { registerCreateSettings } from "./tools/create-settings.js";
import { registerUpdateSettings } from "./tools/update-settings.js";

async function main(): Promise<void> {
  let cfg;
  try {
    cfg = loadConfig();
  } catch (err) {
    if (err instanceof ConfigError) {
      process.stderr.write(err.message + "\n");
      process.exit(2);
    }
    throw err;
  }

  // Loud startup notice — this MCP can mutate Dynatrace config.
  process.stderr.write(
    `[dt-write-mcp] WRITE MODE ENABLED for ${cfg.clusterUrl} env=${cfg.envId} — audit dir: ${cfg.auditDir}\n`
  );

  const client = new DtWriteClient(cfg);
  const audit = new AuditLog(cfg.auditDir);
  const server = new McpServer(
    { name: "dt-managed-write-mcp", version: "0.0.1" },
    { capabilities: { tools: {} } }
  );

  registerValidateSettings(server, client, audit);
  registerCreateSettings(server, client, audit);
  registerUpdateSettings(server, client, audit);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  const shutdown = async () => {
    await server.close();
    await client.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  process.stderr.write(
    `[dt-write-mcp fatal] ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`
  );
  process.exit(1);
});

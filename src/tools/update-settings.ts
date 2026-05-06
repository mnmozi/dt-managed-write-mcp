import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { DtApiError, type DtWriteClient } from "../dt-client.js";
import type { AuditLog } from "../audit.js";

/**
 * PUT /api/v2/settings/objects/{objectId} — updates an existing Settings 2.0 object.
 * Requires confirm="yes". Optional dryRun flag calls validateOnly=true first and returns early.
 */
export function registerUpdateSettings(
  server: McpServer,
  client: DtWriteClient,
  audit: AuditLog
): void {
  server.registerTool(
    "dt_update_settings",
    {
      description:
        "Update an existing Settings 2.0 object by objectId. REQUIRES confirm='yes'. Set dryRun=true to validate without applying. Every call is audited.",
      inputSchema: {
        objectId: z.string().min(1).describe("The objectId to update."),
        value: z
          .record(z.string(), z.unknown())
          .describe("The full replacement value for the object (not a patch)."),
        confirm: z
          .literal("yes")
          .describe("Must be 'yes' to apply the update. Guards against accidental writes."),
        dryRun: z
          .boolean()
          .optional()
          .describe("If true, passes validateOnly=true — Dynatrace validates but does not persist."),
      },
    },
    async ({ objectId, value, confirm, dryRun }) => {
      if (confirm !== "yes") {
        return {
          content: [{ type: "text", text: "refused: confirm must be 'yes'" }],
          isError: true,
        };
      }
      const encoded = encodeURIComponent(objectId);
      const query = dryRun ? { validateOnly: true } : undefined;
      try {
        const { status, path, data } = await client.put<unknown>(
          `/api/v2/settings/objects/${encoded}`,
          { value },
          query
        );
        audit.write({
          timestamp: new Date().toISOString(),
          tool: "dt_update_settings",
          method: "PUT",
          path,
          validateOnly: Boolean(dryRun),
          objectId,
          status,
          requestBody: { value },
          responseBody: data,
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                { updated: !dryRun, validated: Boolean(dryRun), status, response: data },
                null,
                2
              ),
            },
          ],
        };
      } catch (err) {
        if (err instanceof DtApiError) {
          audit.write({
            timestamp: new Date().toISOString(),
            tool: "dt_update_settings",
            method: "PUT",
            path: err.path,
            validateOnly: Boolean(dryRun),
            objectId,
            status: err.status,
            requestBody: { value },
            error: err.body,
          });
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { updated: false, status: err.status, error: err.body },
                  null,
                  2
                ),
              },
            ],
            isError: true,
          };
        }
        throw err;
      }
    }
  );
}

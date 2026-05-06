import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { DtApiError, type DtWriteClient } from "../dt-client.js";
import type { AuditLog } from "../audit.js";

/**
 * POST /api/v2/settings/objects — creates one or more Settings 2.0 objects.
 * Requires an explicit confirm="yes" argument to prevent accidental writes.
 */
export function registerCreateSettings(
  server: McpServer,
  client: DtWriteClient,
  audit: AuditLog
): void {
  server.registerTool(
    "dt_create_settings",
    {
      description:
        "Create one or more Settings 2.0 objects on the environment. REQUIRES confirm='yes' to actually write — without that the call is refused. Every call (successful or failed) is appended to the audit log. Run dt_validate_settings first to catch payload errors without side effects.",
      inputSchema: {
        objects: z
          .array(
            z.object({
              schemaId: z.string().min(1),
              scope: z.string().min(1),
              value: z.record(z.string(), z.unknown()),
            })
          )
          .min(1)
          .describe("Array of settings-object payloads to create."),
        confirm: z
          .literal("yes")
          .describe(
            "Must be the literal string 'yes'. Guards against accidental LLM-initiated writes."
          ),
      },
    },
    async ({ objects, confirm }) => {
      if (confirm !== "yes") {
        return {
          content: [{ type: "text", text: "refused: confirm must be 'yes'" }],
          isError: true,
        };
      }
      const body = objects.map((o) => ({ schemaId: o.schemaId, scope: o.scope, value: o.value }));
      try {
        const { status, path, data } = await client.post<unknown>(
          "/api/v2/settings/objects",
          body
        );
        audit.write({
          timestamp: new Date().toISOString(),
          tool: "dt_create_settings",
          method: "POST",
          path,
          validateOnly: false,
          status,
          requestBody: body,
          responseBody: data,
        });
        return {
          content: [{ type: "text", text: JSON.stringify({ created: true, status, response: data }, null, 2) }],
        };
      } catch (err) {
        if (err instanceof DtApiError) {
          audit.write({
            timestamp: new Date().toISOString(),
            tool: "dt_create_settings",
            method: "POST",
            path: err.path,
            validateOnly: false,
            status: err.status,
            requestBody: body,
            error: err.body,
          });
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { created: false, status: err.status, error: err.body },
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

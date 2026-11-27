import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AironikClient } from "./client.js";
import { createRequestSchema, listBotsSchema, requestStatusSchema } from "./schemas.js";

export function createServer(client: AironikClient): McpServer {
  const server = new McpServer({ name: "aironik-mcp", version: "0.1.0" });
  server.registerTool("aironik_create_connection_request", {
    title: "Request a bot connection",
    description: "Ask your clients to connect a bot by their AIRONIK email. Registered clients receive an email and must consent in AIRONIK. This does not grant consent or pay for a subscription. Repeating the same email and external_bot_id returns the existing request; repeat after registration for not_registered. Results include the request's webhook_secret: handle it confidentially.",
    inputSchema: createRequestSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, (input) => client.createRequest(input));

  server.registerTool("aironik_get_connection_request", {
    title: "Get connection request status",
    description: "Get your integrator's request by its id: not_registered, pending, accepted, rejected or disconnected. Reading status does not move not_registered to pending. Includes webhook_secret and, when a bot exists, reply_url.",
    inputSchema: requestStatusSchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, (input) => client.requestStatus(input));

  server.registerTool("aironik_list_connected_bots", {
    title: "List your clients' bots",
    description: "List bots belonging to your integrator's requests. Includes disconnected entries; check status=accepted for active connections. No pagination or filter parameters.",
    inputSchema: listBotsSchema,
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, (input) => client.listBots(input));

  return server;
}

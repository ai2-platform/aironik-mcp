#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AironikClient } from "./client.js";
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";
import { secureTransport } from "./security.js";

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    // loadConfig only produces fixed messages, never environment values.
    console.error(error instanceof Error ? error.message : "Invalid AIRONIK configuration.");
    process.exitCode = 1;
    return;
  }
  const server = createServer(new AironikClient(config));
  await server.connect(secureTransport(new StdioServerTransport(), config.integratorKey));
}

main().catch(() => {
  console.error("AIRONIK MCP server could not start.");
  process.exitCode = 1;
});

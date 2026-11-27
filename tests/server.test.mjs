import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AironikClient } from "../dist/client.js";
import { createServer } from "../dist/server.js";
import { secureTransport } from "../dist/security.js";

const key = "airi_" + "a".repeat(64);
const toolNames = ["aironik_create_connection_request", "aironik_get_connection_request", "aironik_list_connected_bots"];

test("official MCP client discovers exactly three tools and invokes them with mocked fetch", async (t) => {
  const calls = [];
  const api = new AironikClient({ integratorKey: key, apiBase: "https://ai2.ru/api" }, {
    fetch: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ success: true, message: "OK", data: { status: "pending", echoed_key: key } }));
    },
  });
  const server = createServer(api);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(async () => { await client.close(); await server.close(); });
  await server.connect(secureTransport(serverTransport, key));
  await client.connect(clientTransport);
  const tools = await client.listTools();
  assert.deepEqual(tools.tools.map((tool) => tool.name).sort(), [...toolNames].sort());
  for (const tool of tools.tools) assert.ok(!JSON.stringify(tool).includes(key));
  const args = [
    { email: "client@example.com", bot_name: "Support", external_bot_id: "client-001" },
    { request_id: "11111111-1111-4111-8111-111111111111" },
    {},
  ];
  for (let i = 0; i < toolNames.length; i++) {
    const result = await client.callTool({ name: toolNames[i], arguments: args[i] });
    assert.equal(result.isError, undefined);
    assert.ok(!JSON.stringify(result).includes(key));
    assert.ok(result.content[0].text.includes("pending"));
  }
  assert.equal(calls.length, 3);
  const extra = await client.callTool({ name: toolNames[2], arguments: { [key]: "echo" } });
  assert.equal(extra.isError, true);
  assert.ok(!JSON.stringify(extra).includes(key));
  const unknown = await client.callTool({ name: key, arguments: {} });
  assert.equal(unknown.isError, true);
  assert.ok(!JSON.stringify(unknown).includes(key));
  assert.equal(calls.length, 3);
  const invalid = await client.callTool({ name: toolNames[0], arguments: { email: key } });
  assert.equal(invalid.isError, true);
  assert.ok(!JSON.stringify(invalid).includes(key));
  assert.equal(calls.length, 3);
});

test("real stdio handshake and tool discovery write only MCP messages to stdout", async (t) => {
  const client = new Client({ name: "stdio-test", version: "1.0.0" });
  const transport = new StdioClientTransport({ command: process.execPath, args: ["dist/index.js"],
    env: { AIRONIK_INTEGRATOR_KEY: key, AIRONIK_REGION: "ru" }, stderr: "pipe" });
  let stderr = "";
  transport.stderr?.on("data", (chunk) => { stderr += chunk; });
  t.after(() => client.close());
  await client.connect(transport);
  assert.equal((await client.listTools()).tools.length, 3);
  const unknown = await client.callTool({ name: key, arguments: {} });
  assert.equal(unknown.isError, true);
  assert.ok(!JSON.stringify(unknown).includes(key));
  assert.equal(stderr, "");
});

test("missing or invalid configuration fails cleanly without stdout or key leakage", () => {
  for (const invalidKey of ["", key + "bad"]) {
    const result = spawnSync(process.execPath, ["dist/index.js"], { env: { AIRONIK_INTEGRATOR_KEY: invalidKey }, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.ok(result.stderr.includes("AIRONIK_INTEGRATOR_KEY is required"));
    assert.ok(!result.stderr.includes(key));
  }
});

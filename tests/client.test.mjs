import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AironikClient } from "../dist/client.js";
import { redact, signRequest } from "../dist/security.js";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/php-signatures.json", import.meta.url)));
const key = fixture.key;
const id = "11111111-1111-4111-8111-111111111111";
const base = "https://ai2.ru/api";
const input = JSON.parse(fixture.cases[0].raw_body);
const text = (result) => result.content[0].text;
const success = (data = {}) => new Response(JSON.stringify({ success: true, message: "OK", data }), { headers: { "Content-Type": "application/json" } });

function mockClient(responder = () => success()) {
  const calls = [];
  const client = new AironikClient({ integratorKey: key, apiBase: base }, {
    now: () => Number(fixture.timestamp) * 1000,
    fetch: async (url, options) => {
      calls.push({ url, options });
      return responder(url, options);
    },
  });
  return { client, calls };
}

test("HMAC matches PHP-generated fixtures for UTF-8 POST and empty GET", () => {
  for (const entry of fixture.cases) assert.equal(signRequest(key, fixture.timestamp, entry.raw_body), entry.signature);
  assert.notEqual(signRequest(key, fixture.timestamp, fixture.cases[0].raw_body + "\n"), fixture.cases[0].signature);
});

test("POST sends exactly the signed bytes, fields, headers and regional route", async () => {
  const data = { id, status: "pending", webhook_secret: "a-request-secret" };
  const { client, calls } = mockClient(() => success(data));
  const result = await client.createRequest(input);
  assert.deepEqual(JSON.parse(text(result)).data, data);
  assert.equal(result.isError, undefined);
  assert.equal(calls.length, 1);
  const { url, options } = calls[0];
  assert.equal(url, base + "/public/aironik/integrator/requests");
  assert.equal(options.method, "POST");
  assert.equal(options.body, fixture.cases[0].raw_body);
  assert.deepEqual(options.headers, {
    Authorization: `Bearer ${key}`, Accept: "application/json", "Content-Type": "application/json",
    "X-AI2-Timestamp": fixture.timestamp, "X-AI2-Signature": fixture.cases[0].signature,
  });
  assert.equal(options.redirect, "error");
  assert.ok(options.signal instanceof AbortSignal);
});

test("both GET routes sign an empty body and never send a fetch body", async () => {
  const { client, calls } = mockClient(() => success({ items: [] }));
  await client.requestStatus({ request_id: id });
  await client.listBots();
  assert.deepEqual(calls.map(({ url }) => url), [base + `/public/aironik/integrator/requests/${id}`, base + "/public/aironik/integrator/bots"]);
  for (const { options } of calls) {
    assert.equal(options.method, "GET");
    assert.equal(options.body, undefined);
    assert.equal(options.headers.Authorization, `Bearer ${key}`);
    assert.equal(options.headers["X-AI2-Signature"], fixture.cases[1].signature);
  }
});

test("optional description may be omitted, with no invented fields or nonce", async () => {
  const { client, calls } = mockClient();
  const { description, ...minimal } = input;
  await client.createRequest(minimal);
  assert.deepEqual(JSON.parse(calls[0].options.body), minimal);
});

test("preserves not_registered/null and disconnected API results", async () => {
  for (const data of [
    { id: null, status: "not_registered", webhook_secret: null },
    { id, status: "disconnected", bot_row_guid: id, reply_url: "https://example.com/reply" },
  ]) {
    const { client } = mockClient(() => success(data));
    assert.deepEqual(JSON.parse(text(await client.createRequest(input))).data, data);
  }
});

test("input validation rejects invalid fields and route injection without fetch", async () => {
  const { client, calls } = mockClient();
  for (const bad of [
    {}, { ...input, email: "invalid" }, { ...input, email: "x".repeat(250) + "@example.com" },
    { ...input, bot_name: " " }, { ...input, bot_name: "a".repeat(101) },
    { ...input, external_bot_id: "" }, { ...input, external_bot_id: "a".repeat(192) },
    { ...input, description: "я".repeat(4001) }, { ...input, unknown: key },
  ]) assert.equal((await client.createRequest(bad)).isError, true);
  assert.equal((await client.requestStatus({ request_id: "../bots?key=" + key })).isError, true);
  assert.equal((await client.listBots({ page: 1 })).isError, true);
  assert.equal(calls.length, 0);
});

test("Unicode field limits count code points like PHP mb_strlen", async () => {
  const { client, calls } = mockClient();
  const result = await client.createRequest({ ...input, bot_name: "🤖".repeat(100), description: "🤖".repeat(4000) });
  assert.equal(result.isError, undefined);
  assert.equal(calls.length, 1);
});

test("returns API codes and helpful text, including error_code fallback", async () => {
  for (const [status, payload, code, hint] of [
    [401, { code: "bad_signature" }, "bad_signature", "signature"],
    [404, { error_code: "not_found" }, "not_found", "not found"],
    [429, { code: "rate_limited" }, "rate_limited", "60 requests"],
    [422, { code: "protocol_guard_unavailable" }, "protocol_guard_unavailable", "storage"],
    [503, { code: "integrator_unavailable" }, "integrator_unavailable", "unavailable"],
    [422, { code: "future_code", message: "Future server explanation" }, "future_code", "Future server explanation"],
    [500, {}, "api_error", "could not complete"],
    [200, { code: "bad_settings" }, "bad_settings", "input fields"],
  ]) {
    const { client, calls } = mockClient(() => new Response(JSON.stringify({ success: false, ...payload }), { status }));
    const result = await client.listBots();
    assert.equal(result.isError, true);
    assert.ok(text(result).includes(`[${code}] (HTTP ${status})`));
    assert.ok(text(result).includes(hint));
    assert.equal(calls.length, 1, "must not retry automatically");
  }
});

test("bad HTTP/JSON responses are tool errors, not exceptions or raw HTML", async () => {
  for (const response of [new Response("<html>oops</html>", { status: 502 }), new Response("null"), new Response("[]"), new Response('{"hello":"world"}')]) {
    const { client } = mockClient(() => response);
    const result = await client.listBots();
    assert.equal(result.isError, true);
    assert.ok(text(result).includes("[invalid_response]"));
    assert.ok(!text(result).includes("<html>"));
  }
});

test("key is redacted in nested data, messages, codes and exception details", async () => {
  const anotherKey = "airi_" + "f".repeat(64);
  for (const responder of [
    () => success({ nested: { [key]: [key, anotherKey] }, webhook_secret: "keep-webhook-secret" }),
    () => new Response(JSON.stringify({ success: false, code: key, message: `Bearer ${key} ${anotherKey}` }), { status: 401 }),
    () => new Response(JSON.stringify({ success: false, error_code: key, message: key }), { status: 401 }),
    () => { throw new Error(`request Authorization: Bearer ${key}`); },
    () => new Response(`not JSON ${key}`, { status: 500 }),
    () => new Response(JSON.stringify({ success: true, data: { escaped: key } }).replaceAll("airi_", "\\u0061iri_")),
  ]) {
    const { client } = mockClient(responder);
    const result = await client.listBots();
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes(key));
    assert.ok(!serialized.includes(anotherKey));
  }
  assert.equal(redact(`Bearer ${key}`, key), "Bearer [REDACTED]");
});

test("fetch failures use a fixed network error without exception contents", async () => {
  const { client, calls } = mockClient(() => { throw new Error(key); });
  const result = await client.listBots();
  assert.equal(result.isError, true);
  assert.ok(text(result).includes("[network_error]"));
  assert.ok(!text(result).includes(key));
  assert.equal(calls.length, 1);
});

test("concurrent identical requests wait for fresh seconds; path scopes stay independent", async () => {
  let now = Number(fixture.timestamp) * 1000;
  const timestamps = [];
  const waits = [];
  const client = new AironikClient({ integratorKey: key, apiBase: base }, {
    now: () => now,
    sleep: async (ms) => { waits.push(ms); now += ms; },
    fetch: async (url, options) => { timestamps.push(options.headers["X-AI2-Timestamp"]); return success(); },
  });
  await Promise.all([client.listBots(), client.listBots(), client.listBots()]);
  assert.equal(new Set(timestamps).size, 3);
  assert.equal(waits.length, 2);
  assert.ok(waits.every((ms) => ms > 0 && ms <= 1000));
  await client.requestStatus({ request_id: id });
  assert.equal(timestamps[3], String(Math.floor(now / 1000)));
  assert.equal(waits.length, 2);
});

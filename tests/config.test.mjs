import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../dist/config.js";

const key = "airi_" + "a".repeat(64);

test("regional API bases match the stand config; ru is the documented default", () => {
  const expected = { ru: "https://ai2.ru/api", kz: "https://ai2dating.kz/api", intl: "https://ai2.dating/api" };
  assert.equal(loadConfig({ AIRONIK_INTEGRATOR_KEY: key }).apiBase, expected.ru);
  for (const [region, base] of Object.entries(expected)) {
    assert.deepEqual(loadConfig({ AIRONIK_INTEGRATOR_KEY: key, AIRONIK_REGION: region }), { integratorKey: key, apiBase: base });
  }
});

test("an explicit API base overrides the region without appending /api", () => {
  assert.equal(loadConfig({ AIRONIK_INTEGRATOR_KEY: key, AIRONIK_REGION: "intl", AIRONIK_API_BASE: "https://example.com/custom/api/" }).apiBase, "https://example.com/custom/api");
  assert.equal(loadConfig({ AIRONIK_INTEGRATOR_KEY: key, AIRONIK_API_BASE: "http://127.0.0.1:18843/api" }).apiBase, "http://127.0.0.1:18843/api");
});

test("invalid configuration errors do not echo environment values", () => {
  for (const env of [
    {}, { AIRONIK_INTEGRATOR_KEY: key + "secret" },
    { AIRONIK_INTEGRATOR_KEY: key, AIRONIK_REGION: key },
    ...["", key, "http://example.com/api", "ftp://example.com/api", `https://user:${key}@example.com/api`, `https://example.com/api?key=${key}`, `https://example.com/api#${key}`]
      .map((base) => ({ AIRONIK_INTEGRATOR_KEY: key, AIRONIK_API_BASE: base })),
  ]) {
    assert.throws(() => loadConfig(env), (error) => {
      assert.ok(!error.message.includes(key));
      return true;
    });
  }
});

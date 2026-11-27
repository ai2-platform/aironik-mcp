import { createHash } from "node:crypto";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { Config } from "./config.js";
import { createRequestSchema, listBotsSchema, requestStatusSchema } from "./schemas.js";
import { redact, signRequest } from "./security.js";

const ROOT = "/public/aironik/integrator";
const MAX_BYTES = 64000;
const ERROR_HELP: Record<string, string> = {
  invalid_credentials: "The integrator key is invalid or has been revoked. Check the key in your company's AIRONIK settings.",
  bad_signature: "AIRONIK rejected the request signature.",
  stale: "The request timestamp is outside the allowed 300 seconds. Check the system clock.",
  replay: "AIRONIK has already received this signature. Wait until the next second before retrying.",
  rate_limited: "The shared limit of 60 requests per integrator per server calendar minute has been reached. Wait before retrying.",
  integrator_unavailable: "Integrator access is unavailable in this AIRONIK region or installation.",
  integrator_disabled: "The integrator is disabled. Check your company's AIRONIK settings.",
  not_found: "The connection request was not found for this integrator.",
  forbidden: "AIRONIK denied access to this operation.",
  external_connection_unavailable: "External bot connections are unavailable.",
  payload_too_large: "The JSON body exceeds the 64000-byte limit.",
  bad_settings: "AIRONIK rejected the input fields. Check the email, bot name, external bot ID and description.",
  request_decided: "The requested decision conflicts with the current connection status.",
  encryption_unavailable: "AIRONIK could not create the request secret. Try again later.",
  email_unavailable: "AIRONIK could not queue the consent email. Try again later.",
  protocol_guard_unavailable: "AIRONIK request protection storage is unavailable. Try again later.",
};

interface Dependencies {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export class AironikClient {
  readonly #config: Config;
  readonly #fetch: typeof globalThis.fetch;
  readonly #now: () => number;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #timestamps = new Map<string, number>();

  constructor(config: Config, dependencies: Dependencies = {}) {
    this.#config = config;
    this.#fetch = dependencies.fetch ?? globalThis.fetch;
    this.#now = dependencies.now ?? Date.now;
    this.#sleep = dependencies.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  #result(text: string, isError = false): CallToolResult {
    return { content: [{ type: "text", text: redact(text, this.#config.integratorKey) }], ...(isError ? { isError: true } : {}) };
  }

  async createRequest(input: unknown): Promise<CallToolResult> {
    const parsed = createRequestSchema.safeParse(input);
    if (!parsed.success) return this.#result("AIRONIK error [invalid_input]: Supply email, bot_name and external_bot_id within their documented limits, and optionally description.", true);
    return this.#request("POST", `${ROOT}/requests`, JSON.stringify(parsed.data));
  }

  async requestStatus(input: unknown): Promise<CallToolResult> {
    const parsed = requestStatusSchema.safeParse(input);
    if (!parsed.success) return this.#result("AIRONIK error [invalid_input]: request_id must be the UUID returned by the create request tool.", true);
    return this.#request("GET", `${ROOT}/requests/${encodeURIComponent(parsed.data.request_id)}`, "");
  }

  async listBots(input: unknown = {}): Promise<CallToolResult> {
    if (!listBotsSchema.safeParse(input).success) return this.#result("AIRONIK error [invalid_input]: The bot list takes no arguments.", true);
    return this.#request("GET", `${ROOT}/bots`, "");
  }

  async #timestamp(method: string, path: string, raw: string): Promise<string> {
    // The server's replay scope includes method/path, but the HMAC does not.
    // Reserve timestamps synchronously so concurrent identical calls cannot collide.
    const fingerprint = createHash("sha256").update(JSON.stringify([method, path, raw])).digest("hex");
    for (;;) {
      const now = this.#now();
      const second = Math.floor(now / 1000);
      for (const [id, ts] of this.#timestamps) {
        if (ts < second - 600) this.#timestamps.delete(id);
      }
      const previous = this.#timestamps.get(fingerprint);
      if (previous === undefined || second > previous) {
        this.#timestamps.set(fingerprint, second);
        return String(second);
      }
      await this.#sleep(1000 - (now % 1000));
    }
  }

  async #request(method: "GET" | "POST", path: string, rawBody: string): Promise<CallToolResult> {
    if (Buffer.byteLength(rawBody, "utf8") > MAX_BYTES) {
      return this.#result(`AIRONIK error [payload_too_large]: ${ERROR_HELP.payload_too_large}`, true);
    }
    try {
      const timestamp = await this.#timestamp(method, path, rawBody);
      const response = await this.#fetch(this.#config.apiBase + path, {
        method,
        headers: {
          Authorization: `Bearer ${this.#config.integratorKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-AI2-Timestamp": timestamp,
          "X-AI2-Signature": signRequest(this.#config.integratorKey, timestamp, rawBody),
        },
        ...(method === "POST" ? { body: rawBody } : {}),
        // Never forward the Bearer key to a redirect destination.
        redirect: "error",
        signal: AbortSignal.timeout(18000),
      });
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return this.#result(`AIRONIK error [invalid_response] (HTTP ${response.status}): Expected a JSON API response. Check AIRONIK_API_BASE.`, true);
      }
      if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
        return this.#result(`AIRONIK error [invalid_response] (HTTP ${response.status}): Expected a JSON API object.`, true);
      }
      const envelope = payload as Record<string, unknown>;
      if (!response.ok || envelope.success === false) {
        const code = typeof envelope.code === "string" ? envelope.code
          : typeof envelope.error_code === "string" ? envelope.error_code : "api_error";
        const help = ERROR_HELP[code] ?? "AIRONIK could not complete the request.";
        const message = typeof envelope.message === "string" ? ` Server message: ${envelope.message}` : "";
        return this.#result(`AIRONIK error [${code}] (HTTP ${response.status}): ${help}${message}`, true);
      }
      if (envelope.success !== true || !("data" in envelope)) {
        return this.#result(`AIRONIK error [invalid_response] (HTTP ${response.status}): Missing success or data in the API response.`, true);
      }
      return this.#result(JSON.stringify(payload, null, 2));
    } catch {
      // Fetch exceptions may contain the request URL, headers or credentials.
      return this.#result("AIRONIK error [network_error]: Could not reach the API within 18 seconds, or the connection was refused, redirected or interrupted. Check the API base and connection before retrying.", true);
    }
  }
}

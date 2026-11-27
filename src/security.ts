import { createHmac } from "node:crypto";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

// AironikIntegratorGuard -> AironikProtocolGuard::signatureKey.
// Use the entire airi_ string as the key; do not hex-decode it.
export function signRequest(key: string, timestamp: string, rawBody: string): string {
  return "sha256=" + createHmac("sha256", key).update(timestamp + "\n" + rawBody, "utf8").digest("hex");
}

export function redact(text: string, key: string): string {
  return text.split(key).join("[REDACTED]").replace(/airi_[a-f0-9]{64}/gi, "[REDACTED]");
}

// Also cover SDK-generated errors (for example, an unknown tool name).
// JSON serialization normalizes escaped API strings before redaction.
export function secureTransport(transport: Transport, key: string): Transport {
  const send = transport.send.bind(transport);
  transport.send = (message, options) => send(JSON.parse(redact(JSON.stringify(message), key)), options);
  return transport;
}

export const API_BASES = {
  ru: "https://ai2.ru/api",
  kz: "https://ai2dating.kz/api",
  intl: "https://ai2.dating/api",
} as const;

export interface Config {
  integratorKey: string;
  apiBase: string;
}

// Never include environment values in errors: they may contain credentials.
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const integratorKey = env.AIRONIK_INTEGRATOR_KEY;
  if (!integratorKey || !/^airi_[a-f0-9]{64}$/.test(integratorKey)) {
    throw new Error("AIRONIK_INTEGRATOR_KEY is required: airi_ followed by 64 lowercase hexadecimal characters.");
  }
  const region = env.AIRONIK_REGION ?? "ru";
  if (region !== "ru" && region !== "kz" && region !== "intl") {
    throw new Error("AIRONIK_REGION must be ru, kz or intl.");
  }
  const apiBase = env.AIRONIK_API_BASE ?? API_BASES[region];
  try {
    const url = new URL(apiBase);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
        url.username || url.password || url.search || url.hash) {
      throw new Error();
    }
    return { integratorKey, apiBase: url.href.replace(/\/+$/, "") };
  } catch {
    throw new Error("AIRONIK_API_BASE must be an HTTPS API base URL, including /api where required, without credentials, query or fragment. HTTP is allowed only on loopback for local development.");
  }
}

import { aiHttpError, assertAiConfiguration } from "./operational-guards.ts";

export const AI_MODEL = "google/gemini-2.5-flash";
const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";

export function normalizeToken(raw?: string) {
  const token = raw?.trim().replace(/^Bearer(?:\s+|$)/i, "").trim();
  return token && !/\s/.test(token) ? token : undefined;
}

export function gatewayCredential(env: Record<string, string | undefined> = process.env) {
  // A rotated key takes precedence during cutover. Never replay rejected requests.
  for (const name of ["AI_GATEWAY_API_KEY_NEXT", "AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"]) {
    if (env[name]?.trim()) return normalizeToken(env[name]);
  }
  return undefined;
}

export function activeGateway(env: Record<string, string | undefined> = process.env) {
  const native = normalizeToken(env["LOVABLE_API_KEY"]);
  if (native && !env["AI_GATEWAY_API_KEY_NEXT"]?.trim() && env["MELANIA_GATEWAY"] !== "vercel")
    return { provider: "lovable" as const, key: native };
  return { provider: "vercel" as const, key: gatewayCredential(env) };
}

export async function completeWithGateway(system: string, user: string,
  env: Record<string,string | undefined> = process.env, fetcher: typeof fetch = fetch) {
  const { provider, key } = activeGateway(env);
  const endpoint = provider === "lovable"
    ? "https://ai.gateway.lovable.dev/v1/chat/completions" : GATEWAY;
  const result = await requestAiCompletion(system, user, key, (_, init) => fetcher(endpoint, init));
  return { ...result, provider };
}

export async function requestAiCompletion(
  system: string,
  user: string,
  credential: string | undefined,
  fetcher: typeof fetch = fetch,
) {
  credential = normalizeToken(credential);
  assertAiConfiguration(Boolean(credential));
  const started = Date.now();
  let response: Response;
  try {
    response = await fetcher(GATEWAY, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
      headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
  } catch {
    throw new Error(
      "BLOQUEO: IA sin respuesta dentro del plazo o error de conexión. Revisá el servicio antes de reintentar.",
    );
  }
  if (!response.ok) throw new Error(aiHttpError(response.status));
  const body = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { total_tokens?: number };
  };
  const text = body.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw new Error(
      "BLOQUEO: la IA no devolvió un resultado válido; la ejecución no se considera exitosa.",
    );
  }
  return {
    text,
    tokens: Number.isFinite(body.usage?.total_tokens) ? Math.max(0, body.usage!.total_tokens!) : 0,
    model: AI_MODEL,
    ms: Date.now() - started,
  };
}

import { aiHttpError, assertAiConfiguration } from "./operational-guards.ts";

function cloudStaging(env: Record<string, string | undefined>) {
  return env.MELANIA_STAGE === "staging" && !env.VERCEL_ENV &&
    env.SUPABASE_URL === "https://mayzhkqkhmsrmdaqhsyx.supabase.co" &&
    env.VITE_SUPABASE_URL === env.SUPABASE_URL;
}
export const AI_MODEL = cloudStaging(process.env) ? "@cf/meta/llama-3.1-8b-instruct" : "google/gemini-2.5-flash";
const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";

export function normalizeToken(raw?: string) {
  const token = raw?.trim().replace(/^Bearer(?:\s+|$)/i, "").trim();
  return token && !/\s/.test(token) ? token : undefined;
}

export function gatewayCredential(env: Record<string, string | undefined> = process.env) {
  if (env.MELANIA_STAGE === "staging") {
    if (!cloudStaging(env) || !/^[a-f0-9]{32}$/.test(env.CF_STAGING_ACCOUNT_ID || "")) return undefined;
    return normalizeToken(env.CF_STAGING_AI_TOKEN);
  }
  // A rotated key takes precedence during cutover. Never replay rejected requests.
  for (const name of ["AI_GATEWAY_API_KEY_NEXT", "AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"]) {
    if (env[name]?.trim()) return normalizeToken(env[name]);
  }
  return undefined;
}

// Fixed probe only. No prompts, metadata or organization records from callers.
export async function probeNativeGateway(env: Record<string,string | undefined> = process.env, fetcher: typeof fetch = fetch) {
  if (process.env.MELANIA_STAGE === "staging") throw new Error("Sondeo externo deshabilitado en staging");
  const result = await requestAiCompletion("Output the exact user text only.", "MELANIA_OK",
    env["LOVABLE_API_KEY"], (_, init) => fetcher("https://ai.gateway.lovable.dev/v1/chat/completions", init));
  return { ...result, provider: "lovable" };
}

export async function requestAiCompletion(
  system: string,
  user: string,
  credential: string | undefined,
  fetcher: typeof fetch = fetch,
) {
  credential = normalizeToken(credential);
  assertAiConfiguration(Boolean(credential));
  const cf = process.env.MELANIA_STAGE === "staging";
  if (cf && (!cloudStaging(process.env) || credential !== gatewayCredential() || !credential))
    throw new Error("Staging aislado sin configurar");
  const endpoint = cf ? "https://api.cloudflare.com/client/v4/accounts/" + process.env.CF_STAGING_ACCOUNT_ID + "/ai/v1/chat/completions" : GATEWAY;
  const started = Date.now();
  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: "POST",
      redirect: "manual",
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
  } catch (error) {
    const timeout = error instanceof Error && ["AbortError","TimeoutError"].includes(error.name);
    throw new Error(timeout ? "BLOQUEO: IA superó los 25 segundos." : "BLOQUEO: fallo de transporte antes de recibir HTTP.");
  }
  if (response.status >= 300 && response.status < 400)
    throw new Error("BLOQUEO: redirección HTTP " + response.status + " del proveedor de IA.");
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

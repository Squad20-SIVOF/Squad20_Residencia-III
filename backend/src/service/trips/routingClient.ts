import { setTimeout as delay } from "node:timers/promises";
import { DomainError } from "../../utils/serviceUtils";

export const publicGeocoder = "nominatim.openstreetmap.org";
export const publicRouter = "router.project-osrm.org";
const publicProviders = [
  publicGeocoder,
  publicRouter,
  "photon.komoot.io",
  "routing.openstreetmap.de",
];

export const routingSignal = (signal?: AbortSignal, timeout = 35_000) =>
  AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(timeout)]);

export const cancelledRoutingRequest = (signal: AbortSignal) =>
  new DomainError(
    signal.reason?.name === "TimeoutError" ? 504 : 499,
    signal.reason?.name === "TimeoutError"
      ? "O serviço de rotas demorou a responder. Tente novamente."
      : "Consulta cancelada",
  );

// Só reserva o próximo horário quando a chamada realmente começa. Consultas
// canceladas enquanto aguardam não atrasam as próximas buscas.
export function createProviderGate(intervalMs = 1100) {
  let tail = Promise.resolve();
  let nextRequestAt = 0;
  let pending = 0;
  return async (signal: AbortSignal) => {
    if (signal.aborted) throw cancelledRoutingRequest(signal);
    if (pending >= 12)
      throw new DomainError(
        503,
        "Há muitas consultas de endereço ou rota. Aguarde alguns segundos e tente novamente.",
      );
    pending += 1;
    const turn = tail.then(async () => {
      if (signal.aborted) throw cancelledRoutingRequest(signal);
      const remaining = nextRequestAt - Date.now();
      if (remaining > 0) await delay(remaining, undefined, { signal });
      if (signal.aborted) throw cancelledRoutingRequest(signal);
      nextRequestAt = Date.now() + intervalMs;
    });
    tail = turn.catch(() => undefined);
    try {
      await turn;
    } catch (error) {
      if (signal.aborted) throw cancelledRoutingRequest(signal);
      throw error;
    } finally {
      pending -= 1;
    }
  };
}

const gates = new Map(
  publicProviders.map((host) => [host, createProviderGate()]),
);

const timeoutMs = () => {
  const value = Number(process.env.ROUTING_TIMEOUT_MS ?? 8000);
  return Number.isInteger(value) && value >= 1000 && value <= 30000
    ? value
    : 8000;
};

const retryDelayMs = (response?: Response) => {
  const retryAfter = response?.headers.get("retry-after");
  if (!retryAfter) return 500;
  const seconds = Number(retryAfter);
  const retryAt = Number.isFinite(seconds)
    ? Date.now() + seconds * 1000
    : Date.parse(retryAfter);
  if (!Number.isFinite(retryAt)) return 500;
  const wait = Math.max(0, retryAt - Date.now());
  return wait <= 5000 ? wait : null;
};

export async function fetchRoutingJson<T>(
  url: URL,
  serviceName: string,
  signal: AbortSignal = routingSignal(),
): Promise<T> {
  const token = process.env.ROUTING_SERVICE_TOKEN?.trim();
  if (
    token &&
    (url.protocol !== "https:" || publicProviders.includes(url.hostname))
  )
    throw new DomainError(
      503,
      "Configure as URLs HTTPS da instância própria de rotas para usar o token",
    );

  const fallback: URL | null =
    url.protocol === "https:" &&
    url.hostname === publicRouter &&
    url.pathname.startsWith("/route/v1/driving/") &&
    !token
      ? new URL(
          `https://routing.openstreetmap.de/routed-car${url.pathname}${url.search}`,
        )
      : null;
  let useFallback = false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const requestUrl: URL = useFallback && fallback ? fallback : url;
    let response: Response | undefined;
    const startedAt = Date.now();
    try {
      await gates.get(requestUrl.hostname)?.(signal);
      if (signal.aborted) throw cancelledRoutingRequest(signal);
      response = await fetch(requestUrl, {
        headers: {
          Accept: "application/json",
          "User-Agent": process.env.ROUTING_USER_AGENT ?? "SIVOF/1.0",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        redirect: token ? "error" : "follow",
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs())]),
      });
      if (response.ok) return (await response.json()) as T;
      await response.body?.cancel();
      const transient = [429, 500, 502, 503, 504].includes(response.status);
      const wait = transient ? retryDelayMs(response) : null;
      if (attempt === 0 && wait !== null) {
        useFallback = Boolean(fallback && response.status !== 429);
        await delay(wait, undefined, { signal });
        continue;
      }
      throw new DomainError(
        502,
        `O serviço de ${serviceName} está indisponível. Tente novamente.`,
      );
    } catch (error) {
      if (signal.aborted) throw cancelledRoutingRequest(signal);
      const networkError =
        error instanceof TypeError ||
        (error instanceof Error && error.name === "TimeoutError");
      if (attempt === 0 && networkError) {
        useFallback = Boolean(fallback);
        try {
          await delay(500, undefined, { signal });
        } catch {
          throw cancelledRoutingRequest(signal);
        }
        continue;
      }
      console.warn("Falha na integração de rotas", {
        provider: requestUrl.hostname,
        status: response?.status,
        durationMs: Date.now() - startedAt,
        error: error instanceof Error ? error.name : "UnknownError",
        code:
          error instanceof Error &&
          "cause" in error &&
          typeof error.cause === "object" &&
          error.cause !== null &&
          "code" in error.cause
            ? error.cause.code
            : undefined,
      });
      if (error instanceof DomainError) throw error;
      throw new DomainError(
        502,
        `Não foi possível consultar o serviço de ${serviceName}. Tente novamente.`,
      );
    }
  }
  throw new DomainError(
    502,
    `Não foi possível consultar o serviço de ${serviceName}. Tente novamente.`,
  );
}

import { pool } from "../../db";
import { z } from "zod";
import { userIdSchema } from "../../auth/identity";
import profiles from "../../models/profileModel";
import { DomainError, execute, parse } from "../../utils/serviceUtils";
import { routePlanSchema } from "../../middleware/validations/schemas/routeSchema";
import { isInsideSergipe } from "../../domain/sergipeBoundary";

type GeocodingResult = { lat: string; lon: string; display_name: string };
type PhotonResponse = {
  features: Array<{
    properties: Record<string, string>;
    geometry: { coordinates: [number, number] };
  }>;
};
type OsrmResponse = {
  code: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: { type: "LineString"; coordinates: [number, number][] };
  }>;
};

const geocodingCache = new Map<
  string,
  { latitude: number; longitude: number; label: string }
>();
let nextGeocodingRequestAt = 0;
const addressSearchCache = new Map<string, string[]>();
let nextPublicRoutingRequestAt = 0;

const waitForPublicGeocoderSlot = async () => {
  const now = Date.now();
  const requestAt = Math.max(now, nextGeocodingRequestAt);
  nextGeocodingRequestAt = requestAt + 1100;
  if (requestAt > now)
    await new Promise((resolve) => setTimeout(resolve, requestAt - now));
};

const waitForPublicRoutingSlot = async () => {
  const now = Date.now();
  const requestAt = Math.max(now, nextPublicRoutingRequestAt);
  nextPublicRoutingRequestAt = requestAt + 1100;
  if (requestAt > now)
    await new Promise((resolve) => setTimeout(resolve, requestAt - now));
};

const timeoutMs = () => {
  const value = Number(process.env.ROUTING_TIMEOUT_MS ?? 8000);
  return Number.isInteger(value) && value >= 1000 && value <= 30000
    ? value
    : 8000;
};

const configuredUrl = (name: "GEOCODING_BASE_URL" | "ROUTING_ENGINE_URL") => {
  const value = process.env[name]?.trim();
  if (!value) throw new DomainError(503, "Serviço de rotas não configurado");
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:")
      throw new Error();
    return url;
  } catch {
    throw new DomainError(503, "Configuração do serviço de rotas inválida");
  }
};

const fetchJson = async <T>(url: URL, serviceName: string): Promise<T> => {
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": process.env.ROUTING_USER_AGENT ?? "SIVOF/1.0",
      },
      signal: AbortSignal.timeout(timeoutMs()),
    });
    if (!response.ok)
      throw new DomainError(
        502,
        `O serviço de ${serviceName} está indisponível`,
      );
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError(
      502,
      `Não foi possível consultar o serviço de ${serviceName}`,
    );
  }
};

const geocode = async (address: string) => {
  const cacheKey = address.trim().toLocaleLowerCase("pt-BR");
  const cached = geocodingCache.get(cacheKey);
  if (cached) return cached;

  if (process.env.GEOCODING_BASE_URL?.includes("nominatim.openstreetmap.org"))
    await waitForPublicGeocoderSlot();

  const url = new URL(
    "search",
    ensureTrailingSlash(configuredUrl("GEOCODING_BASE_URL")),
  );
  url.searchParams.set("q", address);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "br");
  url.searchParams.set("viewbox", "-38.2383,-9.515,-36.3959,-11.5624");
  url.searchParams.set("bounded", "1");
  url.searchParams.set("addressdetails", "1");
  const results = await fetchJson<GeocodingResult[]>(url, "geocodificação");
  const result = results[0];
  if (!result)
    throw new DomainError(422, `Endereço não localizado: ${address}`);
  const latitude = Number(result.lat);
  const longitude = Number(result.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
    throw new DomainError(
      502,
      "O serviço de geocodificação retornou coordenadas inválidas",
    );
  if (!isInsideSergipe(latitude, longitude))
    throw new DomainError(
      422,
      `Endereço fora de Sergipe: ${address}. Informe um endereço dentro do estado.`,
    );
  const location = {
    latitude,
    longitude,
    label: result.display_name,
  };
  geocodingCache.set(cacheKey, location);
  if (geocodingCache.size > 500)
    geocodingCache.delete(geocodingCache.keys().next().value!);
  return location;
};

function ensureTrailingSlash(url: URL) {
  return url.href.endsWith("/") ? url : new URL(`${url.href}/`);
}

const calculate = async (
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
) => {
  const base = ensureTrailingSlash(configuredUrl("ROUTING_ENGINE_URL"));
  const coordinates = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
  const url = new URL(`route/v1/driving/${coordinates}`, base);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("steps", "false");
  if (base.hostname === "router.project-osrm.org")
    await waitForPublicRoutingSlot();
  const response = await fetchJson<OsrmResponse>(url, "cálculo de rotas");
  const route = response.routes?.[0];
  if (response.code !== "Ok" || !route || route.geometry.coordinates.length < 2)
    throw new DomainError(
      422,
      "Não foi possível traçar uma rota entre os endereços informados",
    );
  if (
    !Number.isFinite(route.distance) ||
    !Number.isFinite(route.duration) ||
    route.distance <= 0 ||
    route.duration <= 0
  )
    throw new DomainError(502, "O serviço de rotas retornou medidas inválidas");
  if (
    route.geometry.coordinates.some(
      ([longitude, latitude]) => !isInsideSergipe(latitude, longitude),
    )
  )
    throw new DomainError(
      422,
      "A rota calculada sai dos limites de Sergipe. Informe origem e destino dentro do estado.",
    );
  return route;
};

const plan = (body: unknown, userId?: string) =>
  execute(async () => {
    const parsedUserId = zodUserId(userId);
    const permissions = await profiles.permissions(parsedUserId);
    if (permissions === null)
      throw new DomainError(401, "Usuário inativo ou inexistente");
    if (
      !permissions.includes("solicitacoes:criar") &&
      !permissions.includes("viagens:gerenciar")
    )
      throw new DomainError(403, "Sem permissão para planejar rotas");

    const input = parse(routePlanSchema, body);
    const origin = await geocode(input.origem);
    const destination = await geocode(input.destino);
    const route = await calculate(origin, destination);
    await pool.query(
      `DELETE FROM solicitacao_rotas
     WHERE solicitante_id = $1 AND solicitacao_id IS NULL AND expira_em <= NOW()`,
      [parsedUserId],
    );
    const { rows } = await pool.query(
      `INSERT INTO solicitacao_rotas
      (solicitante_id, origem, destino, origem_resolvida, destino_resolvido,
       origem_latitude, origem_longitude, destino_latitude, destino_longitude,
       geometria, distancia_m, duracao_s, provedor)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,'OSRM')
     RETURNING id, expira_em`,
      [
        parsedUserId,
        input.origem,
        input.destino,
        origin.label,
        destination.label,
        origin.latitude,
        origin.longitude,
        destination.latitude,
        destination.longitude,
        JSON.stringify(route.geometry),
        Math.round(route.distance),
        Math.round(route.duration),
      ],
    );

    return {
      id: rows[0].id as string,
      expiresAt: rows[0].expira_em as Date,
      origin: {
        address: origin.label,
        latitude: origin.latitude,
        longitude: origin.longitude,
      },
      destination: {
        address: destination.label,
        latitude: destination.latitude,
        longitude: destination.longitude,
      },
      geometry: route.geometry,
      distanceMeters: Math.round(route.distance),
      durationSeconds: Math.round(route.duration),
      provider: "OSRM",
    };
  });

const zodUserId = (userId?: string) => {
  const parsed = userIdSchema.safeParse(userId);
  if (!parsed.success) throw new DomainError(401, "Autenticação necessária");
  return parsed.data;
};

const searchAddresses = (body: unknown, userId?: string) =>
  execute(async () => {
    const permissions = await profiles.permissions(zodUserId(userId));
    if (
      !permissions?.some((p) =>
        ["solicitacoes:criar", "viagens:gerenciar"].includes(p),
      )
    )
      throw new DomainError(403, "Sem permissão para buscar endereços");
    const input = parse(
      z.object({ query: z.string().trim().min(3).max(300) }).strict(),
      body,
    );
    const cacheKey = `${configuredUrl("GEOCODING_BASE_URL").href}:${input.query.toLocaleLowerCase("pt-BR")}`;
    const cached = addressSearchCache.get(cacheKey);
    if (cached) return cached;
    await waitForPublicGeocoderSlot();
    const url = new URL("https://photon.komoot.io/api/");
    url.searchParams.set("q", `${input.query}, Sergipe, Brasil`);
    url.searchParams.set("limit", "8");
    url.searchParams.set("lang", "default");
    url.searchParams.set("bbox", "-38.2383,-11.5624,-36.3959,-9.515");
    const results = await fetchJson<PhotonResponse>(
      url,
      "sugestões de endereço",
    );
    const matches = results.features.filter((feature) => {
      const [longitude, latitude] = feature.geometry.coordinates;
      return isInsideSergipe(latitude, longitude);
    });
    const addresses = [
      ...new Set(
        matches.map((feature) => {
          const properties = feature.properties;
          return [
            properties.name,
            properties.housenumber,
            properties.street,
            properties.suburb,
            properties.city,
            properties.state,
          ]
            .filter(Boolean)
            .join(", ");
        }),
      ),
    ];
    for (let i = 0; i < matches.length; i++) {
      const [longitude, latitude] = matches[i]!.geometry.coordinates;
      const label = addresses[i]!;
      geocodingCache.set(label.toLocaleLowerCase("pt-BR"), {
        latitude,
        longitude,
        label,
      });
    }
    while (geocodingCache.size > 500)
      geocodingCache.delete(geocodingCache.keys().next().value!);
    addressSearchCache.set(cacheKey, addresses);
    if (addressSearchCache.size > 500)
      addressSearchCache.delete(addressSearchCache.keys().next().value!);
    return addresses;
  });

export default { plan, searchAddresses };

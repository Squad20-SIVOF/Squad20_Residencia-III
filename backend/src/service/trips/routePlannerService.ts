import { pool } from "../../db";
import { z } from "zod";
import { userIdSchema } from "../../auth/identity";
import profiles from "../../models/profileModel";
import { DomainError, execute, parse } from "../../utils/serviceUtils";
import { routePlanSchema } from "../../middleware/validations/schemas/routeSchema";
import { isInsideSergipe } from "../../domain/sergipeBoundary";

type GeocodingResult = { lat: string; lon: string; display_name: string };
type GeocodedAddress = { latitude: number; longitude: number; label: string };
type AddressSuggestion = GeocodedAddress & { provider?: "Geoapify" };
type RouteCoordinate = { latitude: number; longitude: number };
type RoutingProvider = "OSRM" | "Geoapify";
type Route = {
  distance: number;
  duration: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
};
type PhotonResponse = {
  features: Array<{
    properties: Record<string, string>;
    geometry: { coordinates: [number, number] };
  }>;
};
type OsrmResponse = {
  code: string;
  routes?: Route[];
};

const geoapifyBase = new URL("https://api.geoapify.com/v1/");
const geoapifyAddressesSchema = z.object({
  results: z.array(
    z.object({ formatted: z.string(), lat: z.number(), lon: z.number() }),
  ),
});
const geoapifyRoutesSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({
        type: z.literal("MultiLineString"),
        coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))),
      }),
      properties: z.object({ distance: z.number(), time: z.number() }),
    }),
  ),
});

const publicGeocoder = "nominatim.openstreetmap.org";
const publicRouter = "router.project-osrm.org";
const geocodingCache = new Map<string, GeocodedAddress>();
let nextGeocodingRequestAt = 0;
const addressSearchCache = new Map<string, AddressSuggestion[]>();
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

const retryDelayMs = (response?: Response) => {
  const retryAfter = response?.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const retryAt = Number.isFinite(seconds)
      ? Date.now() + seconds * 1000
      : Date.parse(retryAfter);
    if (Number.isFinite(retryAt)) {
      const delay = Math.max(0, retryAt - Date.now());
      return delay <= 5000 ? delay : null;
    }
  }
  return 500;
};

const waitForRetrySlot = async (url: URL) => {
  if ([publicGeocoder, "photon.komoot.io"].includes(url.hostname))
    await waitForPublicGeocoderSlot();
  if (url.hostname === publicRouter) await waitForPublicRoutingSlot();
};

const configuredUrl = (name: "GEOCODING_BASE_URL" | "ROUTING_ENGINE_URL") => {
  const value = process.env[name]?.trim();
  if (!value) throw new DomainError(503, "Serviço de rotas não configurado");
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error();
    return url;
  } catch {
    throw new DomainError(503, "Configuração do serviço de rotas inválida");
  }
};

const routingProvider = (): RoutingProvider => {
  const value = process.env.ROUTING_PROVIDER?.trim();
  if (!value || value === "gateway") return "OSRM";
  if (value === "geoapify") return "Geoapify";
  throw new DomainError(503, "Provedor de rotas inválido");
};

const geoapifyUrl = (
  path: "geocode/autocomplete" | "geocode/search" | "routing",
) => {
  const key = process.env.GEOAPIFY_API_KEY?.trim();
  if (!key) throw new DomainError(503, "Serviço Geoapify não configurado");
  const url = new URL(path, geoapifyBase);
  url.searchParams.set("apiKey", key);
  return url;
};

const fetchJson = async <T>(url: URL, serviceName: string): Promise<T> => {
  const isGeoapify = url.origin === geoapifyBase.origin;
  const token = isGeoapify
    ? undefined
    : process.env.ROUTING_SERVICE_TOKEN?.trim();
  if (
    token &&
    (url.protocol !== "https:" ||
      [publicGeocoder, publicRouter, "photon.komoot.io"].includes(url.hostname))
  )
    throw new DomainError(
      503,
      "Configure as URLs HTTPS da instância própria de rotas para usar o token",
    );
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response | undefined;
    try {
      response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": process.env.ROUTING_USER_AGENT ?? "SIVOF/1.0",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        redirect: token || isGeoapify ? "error" : "follow",
        signal: AbortSignal.timeout(timeoutMs()),
      });
      if (!response.ok) {
        const transientStatus = [429, 500, 502, 503, 504].includes(
          response.status,
        );
        const delay = transientStatus ? retryDelayMs(response) : null;
        if (attempt === 0 && delay !== null) {
          if (delay > 0)
            await new Promise((resolve) => setTimeout(resolve, delay));
          await waitForRetrySlot(url);
          continue;
        }
        throw new DomainError(
          502,
          `O serviço de ${serviceName} está indisponível`,
        );
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof DomainError) throw error;
      const transientNetworkError =
        error instanceof TypeError ||
        (error instanceof Error && error.name === "TimeoutError");
      if (attempt === 0 && transientNetworkError) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        await waitForRetrySlot(url);
        continue;
      }
      throw new DomainError(
        502,
        `Não foi possível consultar o serviço de ${serviceName}`,
      );
    }
  }
  throw new DomainError(
    502,
    `Não foi possível consultar o serviço de ${serviceName}`,
  );
};

const addressKey = (base: URL, address: string) =>
  `${base.href}:${address.trim().toLocaleLowerCase("pt-BR")}`;

const searchNominatim = async (base: URL, address: string, limit: number) => {
  if (base.hostname === publicGeocoder) await waitForPublicGeocoderSlot();
  const url = new URL("search", base);
  url.searchParams.set("q", address);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("countrycodes", "br");
  url.searchParams.set("viewbox", "-38.2383,-9.515,-36.3959,-11.5624");
  url.searchParams.set("bounded", "1");
  url.searchParams.set("addressdetails", "1");
  return fetchJson<GeocodingResult[]>(url, "geocodificação");
};

const geocodingBase = (provider: RoutingProvider) =>
  provider === "Geoapify"
    ? geoapifyBase
    : ensureTrailingSlash(configuredUrl("GEOCODING_BASE_URL"));

const searchGeoapify = async (
  address: string,
  limit: number,
  autocomplete: boolean,
): Promise<AddressSuggestion[]> => {
  const url = geoapifyUrl(
    autocomplete ? "geocode/autocomplete" : "geocode/search",
  );
  url.searchParams.set("text", address);
  url.searchParams.set(
    "filter",
    "countrycode:br|rect:-38.2383,-11.5624,-36.3959,-9.515",
  );
  url.searchParams.set("lang", "pt");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(limit));
  const result = geoapifyAddressesSchema.safeParse(
    await fetchJson<unknown>(url, "geocodificação"),
  );
  if (!result.success)
    throw new DomainError(502, "O Geoapify retornou endereços inválidos");
  return result.data.results.map(({ formatted, lat, lon }) => ({
    latitude: lat,
    longitude: lon,
    label: formatted,
    provider: "Geoapify",
  }));
};

const geocode = async (
  address: string,
  provider: RoutingProvider,
  selectedCoordinate?: RouteCoordinate,
) => {
  if (selectedCoordinate) {
    if (
      !Number.isFinite(selectedCoordinate.latitude) ||
      !Number.isFinite(selectedCoordinate.longitude) ||
      !isInsideSergipe(
        selectedCoordinate.latitude,
        selectedCoordinate.longitude,
      )
    )
      throw new DomainError(
        422,
        "O endereço selecionado precisa estar em Sergipe",
      );
    return { ...selectedCoordinate, label: address };
  }

  const base = geocodingBase(provider);
  const cacheKey = addressKey(base, address);
  const cached = geocodingCache.get(cacheKey);
  if (cached) return cached;

  const [result] =
    provider === "Geoapify"
      ? (await searchGeoapify(address, 8, false)).filter(
          ({ latitude, longitude }) => isInsideSergipe(latitude, longitude),
        )
      : (await searchNominatim(base, address, 1)).map(
          ({ lat, lon, display_name }) => ({
            latitude: Number(lat),
            longitude: Number(lon),
            label: display_name,
          }),
        );
  if (!result)
    throw new DomainError(422, `Endereço não localizado: ${address}`);
  const { latitude, longitude, label } = result;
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
    label,
  };
  geocodingCache.set(cacheKey, location);
  if (geocodingCache.size > 500)
    geocodingCache.delete(geocodingCache.keys().next().value!);
  return location;
};

function ensureTrailingSlash(url: URL) {
  return url.href.endsWith("/") ? url : new URL(`${url.href}/`);
}

const calculateGeoapify = async (
  stops: RouteCoordinate[],
): Promise<Route | undefined> => {
  const url = geoapifyUrl("routing");
  url.searchParams.set(
    "waypoints",
    stops
      .map(({ latitude, longitude }) => `${latitude},${longitude}`)
      .join("|"),
  );
  url.searchParams.set("mode", "drive");
  url.searchParams.set("units", "metric");
  const result = geoapifyRoutesSchema.safeParse(
    await fetchJson<unknown>(url, "cálculo de rotas"),
  );
  if (!result.success)
    throw new DomainError(502, "O Geoapify retornou uma rota inválida");
  const route = result.data.features[0];
  if (!route) return undefined;
  const coordinates = route.geometry.coordinates
    .flat()
    .filter(([lon, lat], i, points) => {
      const previous = points[i - 1];
      return !previous || previous[0] !== lon || previous[1] !== lat;
    });
  return {
    distance: route.properties.distance,
    duration: route.properties.time,
    geometry: { type: "LineString", coordinates },
  };
};

const calculateOsrm = async (stops: RouteCoordinate[]) => {
  const base = ensureTrailingSlash(configuredUrl("ROUTING_ENGINE_URL"));
  const coordinates = stops
    .map(({ latitude, longitude }) => `${longitude},${latitude}`)
    .join(";");
  const url = new URL(`route/v1/driving/${coordinates}`, base);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("steps", "false");
  if (base.hostname === publicRouter) await waitForPublicRoutingSlot();
  const response = await fetchJson<OsrmResponse>(url, "cálculo de rotas");
  return response.code === "Ok" ? response.routes?.[0] : undefined;
};

const calculate = async (
  stops: RouteCoordinate[],
  provider: RoutingProvider,
  shared = false,
) => {
  const route =
    provider === "Geoapify"
      ? await calculateGeoapify(stops)
      : await calculateOsrm(stops);
  if (!route || route.geometry.coordinates.length < 2)
    throw new DomainError(
      422,
      shared
        ? "Não foi possível calcular a rota compartilhada"
        : "Não foi possível traçar uma rota entre os endereços informados",
    );
  if (
    !Number.isFinite(route.distance) ||
    !Number.isFinite(route.duration) ||
    route.distance <= 0 ||
    route.duration <= 0
  )
    throw new DomainError(
      502,
      shared
        ? "O roteador retornou medidas inválidas para a rota compartilhada"
        : "O serviço de rotas retornou medidas inválidas",
    );
  if (
    route.geometry.coordinates.some(
      ([longitude, latitude]) => !isInsideSergipe(latitude, longitude),
    )
  )
    throw new DomainError(
      422,
      shared
        ? "A rota compartilhada sai dos limites de Sergipe"
        : "A rota calculada sai dos limites de Sergipe. Informe origem e destino dentro do estado.",
    );
  return { ...route, provider };
};

export const calculateSharedRoute = async (stops: RouteCoordinate[]) => {
  if (stops.length < 2 || stops.length > 12)
    throw new DomainError(
      400,
      "A rota compartilhada precisa ter de 2 a 12 paradas",
    );
  if (
    stops.some(
      ({ latitude, longitude }) =>
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !isInsideSergipe(latitude, longitude),
    )
  )
    throw new DomainError(422, "Todas as paradas precisam estar em Sergipe");
  return calculate(stops, routingProvider(), true);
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
    const provider = routingProvider();
    const [origin, destination] = await Promise.all([
      geocode(input.origem, provider, input.origemCoordenada),
      geocode(input.destino, provider, input.destinoCoordenada),
    ]);
    const route = await calculate([origin, destination], provider);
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
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13)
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
        route.provider,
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
      provider: route.provider,
    };
  });

const zodUserId = (userId?: string) => {
  const parsed = userIdSchema.safeParse(userId);
  if (!parsed.success) throw new DomainError(401, "Autenticação necessária");
  return parsed.data;
};

const searchDemoAddresses = async (
  query: string,
): Promise<GeocodedAddress[]> => {
  await waitForPublicGeocoderSlot();
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", `${query}, Sergipe, Brasil`);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "default");
  url.searchParams.set("bbox", "-38.2383,-11.5624,-36.3959,-9.515");
  const { features } = await fetchJson<PhotonResponse>(
    url,
    "sugestões de endereço",
  );
  return features.map(({ geometry, properties }) => {
    const [longitude, latitude] = geometry.coordinates;
    return {
      longitude,
      latitude,
      label: [
        properties.name,
        properties.housenumber,
        properties.street,
        properties.suburb,
        properties.city,
        properties.state,
      ]
        .filter(Boolean)
        .join(", "),
    };
  });
};

const searchAddresses = (body: unknown, userId?: string) =>
  execute(async () => {
    const permissions = await profiles.permissions(zodUserId(userId));
    if (
      !permissions?.some((p) =>
        ["solicitacoes:criar", "viagens:gerenciar", "svo:registrar"].includes(
          p,
        ),
      )
    )
      throw new DomainError(403, "Sem permissão para buscar endereços");
    const input = parse(
      z.object({ query: z.string().trim().min(3).max(300) }).strict(),
      body,
    );
    const provider = routingProvider();
    const base = geocodingBase(provider);
    const cacheKey = addressKey(base, input.query);
    const cached = addressSearchCache.get(cacheKey);
    if (cached) return cached;
    const matches: AddressSuggestion[] =
      provider === "Geoapify"
        ? await searchGeoapify(input.query, 8, true)
        : base.hostname === publicGeocoder
          ? await searchDemoAddresses(input.query)
          : (await searchNominatim(base, input.query, 8)).map((result) => ({
              longitude: Number(result.lon),
              latitude: Number(result.lat),
              label: result.display_name,
            }));
    const addresses = new Map<string, AddressSuggestion>();
    for (const match of matches) {
      if (
        !match.label ||
        addresses.has(match.label) ||
        !Number.isFinite(match.latitude) ||
        !Number.isFinite(match.longitude) ||
        !isInsideSergipe(match.latitude, match.longitude)
      )
        continue;
      addresses.set(match.label, match);
      geocodingCache.set(addressKey(base, match.label), match);
    }
    while (geocodingCache.size > 500)
      geocodingCache.delete(geocodingCache.keys().next().value!);
    const suggestions = [...addresses.values()];
    addressSearchCache.set(cacheKey, suggestions);
    if (addressSearchCache.size > 500)
      addressSearchCache.delete(addressSearchCache.keys().next().value!);
    return suggestions;
  });

export default { plan, searchAddresses };

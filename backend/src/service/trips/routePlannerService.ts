import { pool } from "../../db";
import { z } from "zod";
import { userIdSchema } from "../../auth/identity";
import profiles from "../../models/profileModel";
import { DomainError, execute, parse } from "../../utils/serviceUtils";
import { routePlanSchema } from "../../middleware/validations/schemas/routeSchema";
import { isInsideSergipe } from "../../domain/sergipeBoundary";
import {
  fetchRoutingJson as fetchJson,
  publicGeocoder,
  routingSignal,
  cancelledRoutingRequest,
} from "./routingClient";

type GeocodingResult = { lat: string; lon: string; display_name: string };
type GeocodedAddress = { latitude: number; longitude: number; label: string };
type AddressSuggestion = GeocodedAddress;
type RouteCoordinate = { latitude: number; longitude: number };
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

const geocodingCache = new Map<string, GeocodedAddress>();
const addressSearchCache = new Map<
  string,
  { results: AddressSuggestion[]; expiresAt: number }
>();
const SEARCH_CACHE_TTL_MS = 10 * 60_000;
const routeCache = new Map<
  string,
  {
    route: NonNullable<OsrmResponse["routes"]>[number];
    expiresAt: number;
  }
>();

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

const addressKey = (base: URL, address: string) =>
  `${base.href}:${address.trim().toLocaleLowerCase("pt-BR")}`;

const searchNominatim = async (
  base: URL,
  address: string,
  limit: number,
  signal: AbortSignal,
) => {
  const url = new URL("search", base);
  url.searchParams.set("q", address);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("countrycodes", "br");
  url.searchParams.set("viewbox", "-38.2383,-9.515,-36.3959,-11.5624");
  url.searchParams.set("bounded", "1");
  url.searchParams.set("addressdetails", "1");
  return fetchJson<GeocodingResult[]>(url, "geocodificação", signal);
};

const geocode = async (
  address: string,
  selectedCoordinate?: RouteCoordinate,
  signal: AbortSignal = routingSignal(),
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

  const base = ensureTrailingSlash(configuredUrl("GEOCODING_BASE_URL"));
  const cacheKey = addressKey(base, address);
  const cached = geocodingCache.get(cacheKey);
  if (cached) return cached;

  const [result] = await searchNominatim(base, address, 1, signal);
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
  signal: AbortSignal,
) => {
  const base = ensureTrailingSlash(configuredUrl("ROUTING_ENGINE_URL"));
  const coordinates = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
  const cacheKey = `${base.href}:${coordinates}`;
  const cached = routeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.route;
  routeCache.delete(cacheKey);
  const url = new URL(`route/v1/driving/${coordinates}`, base);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("steps", "false");
  const response = await fetchJson<OsrmResponse>(
    url,
    "cálculo de rotas",
    signal,
  );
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
  routeCache.set(cacheKey, {
    route,
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
  });
  if (routeCache.size > 100) routeCache.delete(routeCache.keys().next().value!);
  return route;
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
  const base = ensureTrailingSlash(configuredUrl("ROUTING_ENGINE_URL"));
  const coordinates = stops
    .map(({ latitude, longitude }) => `${longitude},${latitude}`)
    .join(";");
  const url = new URL(`route/v1/driving/${coordinates}`, base);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("steps", "false");
  const response = await fetchJson<OsrmResponse>(
    url,
    "cálculo de rota compartilhada",
  );
  const route = response.routes?.[0];
  if (response.code !== "Ok" || !route || route.geometry.coordinates.length < 2)
    throw new DomainError(
      422,
      "Não foi possível calcular a rota compartilhada",
    );
  if (
    !Number.isFinite(route.distance) ||
    !Number.isFinite(route.duration) ||
    route.distance <= 0 ||
    route.duration <= 0
  )
    throw new DomainError(
      502,
      "O roteador retornou medidas inválidas para a rota compartilhada",
    );
  if (
    route.geometry.coordinates.some(
      ([longitude, latitude]) => !isInsideSergipe(latitude, longitude),
    )
  )
    throw new DomainError(
      422,
      "A rota compartilhada sai dos limites de Sergipe",
    );
  return route;
};

const plan = (body: unknown, userId?: string, requestSignal?: AbortSignal) =>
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

    const signal = routingSignal(requestSignal);
    const input = parse(routePlanSchema, body);
    const [origin, destination] = await Promise.all([
      geocode(input.origem, input.origemCoordenada, signal),
      geocode(input.destino, input.destinoCoordenada, signal),
    ]);
    const route = await calculate(origin, destination, signal);
    if (signal.aborted) throw cancelledRoutingRequest(signal);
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

const searchDemoAddresses = async (
  query: string,
  signal: AbortSignal,
): Promise<GeocodedAddress[]> => {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", `${query}, Sergipe, Brasil`);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "default");
  url.searchParams.set("bbox", "-38.2383,-11.5624,-36.3959,-9.515");
  const { features } = await fetchJson<PhotonResponse>(
    url,
    "sugestões de endereço",
    signal,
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

const searchAddresses = (
  body: unknown,
  userId?: string,
  requestSignal?: AbortSignal,
) =>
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
    const signal = routingSignal(requestSignal, 20_000);
    const base = ensureTrailingSlash(configuredUrl("GEOCODING_BASE_URL"));
    const cacheKey = addressKey(base, input.query);
    const cached = addressSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.results;
    addressSearchCache.delete(cacheKey);
    const matches: AddressSuggestion[] =
      base.hostname === publicGeocoder
        ? await searchDemoAddresses(input.query, signal)
        : (await searchNominatim(base, input.query, 8, signal)).map(
            (result) => ({
              longitude: Number(result.lon),
              latitude: Number(result.lat),
              label: result.display_name,
            }),
          );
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
    if (suggestions.length)
      addressSearchCache.set(cacheKey, {
        results: suggestions,
        expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
      });
    if (addressSearchCache.size > 500)
      addressSearchCache.delete(addressSearchCache.keys().next().value!);
    return suggestions;
  });

export default { plan, searchAddresses };

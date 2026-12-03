import routePlanner, { calculateSharedRoute } from "./routePlannerService";
import profiles from "../../models/profileModel";
import { pool } from "../../db";

jest.mock("../../models/profileModel", () => ({
  __esModule: true,
  default: { permissions: jest.fn() },
}));
jest.mock("../../db", () => ({ pool: { query: jest.fn() } }));

const userId = "11111111-1111-4111-8111-111111111111";

afterEach(() => jest.restoreAllMocks());

test("consulta sugestões de Sergipe no gateway autenticado por HTTPS", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_PROVIDER: "gateway",
    GEOCODING_BASE_URL: "https://rotas.example/geocoding",
    ROUTING_SERVICE_TOKEN: "token-ficticio",
  });
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  const fetcher = jest.spyOn(global, "fetch").mockResolvedValue(
    Response.json([
      { lat: "-10.9430", lon: "-37.0595", display_name: "Jardins, Aracaju" },
      { lat: "-12.9174", lon: "-38.3295", display_name: "Aeroporto, Salvador" },
    ]),
  );

  await expect(
    routePlanner.searchAddresses({ query: "Jardins" }, userId),
  ).resolves.toEqual({
    status: 200,
    message: [
      {
        label: "Jardins, Aracaju",
        latitude: -10.943,
        longitude: -37.0595,
      },
    ],
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [request, options] = fetcher.mock.calls[0];
  expect(String(request)).toMatch(
    /^https:\/\/rotas\.example\/geocoding\/search\?/,
  );
  expect(new Headers(options?.headers).get("Authorization")).toBe(
    "Bearer token-ficticio",
  );
  expect(options?.redirect).toBe("error");
});

test("provê erro de configuração sem trafegar o token por HTTP", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_PROVIDER: "gateway",
    GEOCODING_BASE_URL: "http://rotas.example/geocoding",
    ROUTING_SERVICE_TOKEN: "token-ficticio",
  });
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  const fetcher = jest.spyOn(global, "fetch");

  await expect(
    routePlanner.searchAddresses({ query: "Aeroporto" }, userId),
  ).resolves.toMatchObject({ status: 503 });
  expect(fetcher).not.toHaveBeenCalled();
});

test("usa o Geoapify para sugerir endereços em Sergipe sem enviar o token do gateway", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_PROVIDER: "geoapify",
    GEOAPIFY_API_KEY: "chave-ficticia",
    ROUTING_SERVICE_TOKEN: "token-do-gateway",
  });
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  const fetcher = jest.spyOn(global, "fetch").mockResolvedValue(
    Response.json({
      results: [
        { formatted: "Jardins, Aracaju", lat: -10.943, lon: -37.0595 },
        { formatted: "Salvador", lat: -12.9174, lon: -38.3295 },
      ],
    }),
  );
  await expect(
    routePlanner.searchAddresses({ query: "Jardins Geoapify" }, userId),
  ).resolves.toEqual({
    status: 200,
    message: [
      {
        label: "Jardins, Aracaju",
        latitude: -10.943,
        longitude: -37.0595,
        provider: "Geoapify",
      },
    ],
  });
  const [request, options] = fetcher.mock.calls[0];
  const url = new URL(String(request));
  expect(url.origin + url.pathname).toBe(
    "https://api.geoapify.com/v1/geocode/autocomplete",
  );
  expect(url.searchParams.get("apiKey")).toBe("chave-ficticia");
  expect(new Headers(options?.headers).has("Authorization")).toBe(false);
  expect(options?.redirect).toBe("error");
});

test("planeja e persiste a rota Geoapify no formato usado pelo mapa", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_PROVIDER: "geoapify",
    GEOAPIFY_API_KEY: "chave-ficticia",
  });
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  jest
    .mocked(pool.query)
    .mockResolvedValue({
      rows: [{ id: "rota-de-teste", expira_em: new Date() }],
    } as never);
  const origin = [-37.0595, -10.943];
  const middle = [-37.054, -10.94];
  const destination = [-37.0478, -10.9454];
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockImplementation(async (request) => {
      const url = new URL(String(request));
      if (url.pathname.endsWith("/search")) {
        const [lon, lat] =
          url.searchParams.get("text") === "Shopping Jardins"
            ? origin
            : destination;
        return Response.json({
          results: [{ formatted: url.searchParams.get("text"), lat, lon }],
        });
      }
      return Response.json({
        features: [
          {
            properties: { distance: 2500, time: 300 },
            geometry: {
              type: "MultiLineString",
              coordinates: [
                [origin, middle],
                [middle, destination],
              ],
            },
          },
        ],
      });
    });
  const geometry = {
    type: "LineString",
    coordinates: [origin, middle, destination],
  };
  await expect(
    routePlanner.plan(
      { origem: "Shopping Jardins", destino: "Shopping RioMar" },
      userId,
    ),
  ).resolves.toMatchObject({
    status: 200,
    message: {
      provider: "Geoapify",
      geometry,
      distanceMeters: 2500,
      durationSeconds: 300,
    },
  });
  expect(fetcher).toHaveBeenCalledTimes(3);
  const [request] = fetcher.mock.calls[2];
  expect(new URL(String(request)).searchParams.get("waypoints")).toBe(
    "-10.943,-37.0595|-10.9454,-37.0478",
  );
  expect(pool.query).toHaveBeenCalledWith(
    expect.stringContaining("INSERT INTO solicitacao_rotas"),
    expect.arrayContaining([JSON.stringify(geometry), "Geoapify"]),
  );
});

test("o gateway continua calculando rotas com paradas pelo OSRM", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_PROVIDER: "gateway",
    ROUTING_ENGINE_URL: "https://rotas.example/routing",
    ROUTING_SERVICE_TOKEN: "token-ficticio",
  });
  const coordinates = [
    [-37.0595, -10.943],
    [-37.054, -10.94],
    [-37.0478, -10.9454],
  ];
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(
      Response.json({
        code: "Ok",
        routes: [
          {
            distance: 2600,
            duration: 300,
            geometry: { type: "LineString", coordinates },
          },
        ],
      }),
    );
  await expect(
    calculateSharedRoute(
      coordinates.map(([longitude, latitude]) => ({ longitude, latitude })),
    ),
  ).resolves.toMatchObject({ provider: "OSRM", distance: 2600 });
  const [request, options] = fetcher.mock.calls[0];
  expect(new URL(String(request)).pathname).toContain(
    "/routing/route/v1/driving/-37.0595,-10.943;-37.054,-10.94;-37.0478,-10.9454",
  );
  expect(new Headers(options?.headers).get("Authorization")).toBe(
    "Bearer token-ficticio",
  );
});

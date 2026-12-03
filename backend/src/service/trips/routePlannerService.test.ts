import routePlanner from "./routePlannerService";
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

test("uma busca vazia não impede consultar novamente o mesmo endereço", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    GEOCODING_BASE_URL: "https://retry.example/geocoding",
    ROUTING_SERVICE_TOKEN: "",
  });
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(
      Response.json([
        { lat: "-10.9430", lon: "-37.0595", display_name: "Jardins, Aracaju" },
      ]),
    );
  await expect(
    routePlanner.searchAddresses({ query: "Jardins retry" }, userId),
  ).resolves.toMatchObject({ status: 200, message: [] });
  await expect(
    routePlanner.searchAddresses({ query: "Jardins retry" }, userId),
  ).resolves.toMatchObject({
    status: 200,
    message: [{ label: "Jardins, Aracaju" }],
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

test("expira o cache das sugestões para permitir atualização dos resultados", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    GEOCODING_BASE_URL: "https://ttl.example/geocoding",
    ROUTING_SERVICE_TOKEN: "",
  });
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockImplementation(async () =>
      Response.json([
        { lat: "-10.9430", lon: "-37.0595", display_name: "Jardins, Aracaju" },
      ]),
    );
  const clock = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
  await routePlanner.searchAddresses({ query: "Jardins ttl" }, userId);
  await routePlanner.searchAddresses({ query: "Jardins ttl" }, userId);
  expect(fetcher).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(1_000_000 + 10 * 60_000 + 1);
  await routePlanner.searchAddresses({ query: "Jardins ttl" }, userId);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

test("reutiliza apenas a geometria validada e cria um plano novo para cada solicitação", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_ENGINE_URL: "https://cached-routing.example/",
    ROUTING_SERVICE_TOKEN: "",
  });
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  (pool.query as jest.Mock).mockResolvedValue({
    rows: [{ id: userId, expira_em: new Date() }],
  });
  const fetcher = jest.spyOn(global, "fetch").mockImplementation(async () =>
    Response.json({
      code: "Ok",
      routes: [
        {
          distance: 1200,
          duration: 180,
          geometry: {
            type: "LineString",
            coordinates: [
              [-37.0628, -10.9091],
              [-37.0545, -10.9111],
            ],
          },
        },
      ],
    }),
  );
  const input = {
    origem: "Origem no mapa",
    destino: "Destino no mapa",
    origemCoordenada: { latitude: -10.9091, longitude: -37.0628 },
    destinoCoordenada: { latitude: -10.9111, longitude: -37.0545 },
  };
  const before = jest.mocked(pool.query).mock.calls.length;
  await expect(routePlanner.plan(input, userId)).resolves.toMatchObject({
    status: 200,
  });
  await expect(routePlanner.plan(input, userId)).resolves.toMatchObject({
    status: 200,
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(jest.mocked(pool.query).mock.calls.length - before).toBe(4);
});

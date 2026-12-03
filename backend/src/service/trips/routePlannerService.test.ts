import routePlanner from "./routePlannerService";
import profiles from "../../models/profileModel";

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

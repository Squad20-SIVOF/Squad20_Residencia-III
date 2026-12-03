import model from "./driverTripModel";
import { pool } from "../db";

jest.mock("../db", () => ({ pool: { query: jest.fn() } }));

const userId = "11111111-1111-4111-8111-111111111111";
const tripId = "22222222-2222-4222-8222-222222222222";
const geometry = {
  type: "LineString",
  coordinates: [
    [-37.05936, -10.94291],
    [-37.071666, -10.98712],
  ],
};

beforeEach(() => jest.resetAllMocks());

test("retorna para o motorista a geometria e estimativas da rota salva", async () => {
  const trip = {
    id: tripId,
    geometria: geometry,
    distancia_m: 7934,
    duracao_s: 674,
  };
  jest.mocked(pool.query).mockResolvedValueOnce({ rows: [trip] } as never);

  await expect(model.get(userId, tripId)).resolves.toMatchObject(trip);

  const [query] = jest.mocked(pool.query).mock.calls[0] ?? [];
  expect(query).toContain(
    "LEFT JOIN solicitacao_rotas r ON r.solicitacao_id=s.id",
  );
  expect(query).toContain("COALESCE(vr.geometria,r.geometria) AS geometria");
  expect(query).toContain(
    "COALESCE(vr.distancia_m,r.distancia_m) AS distancia_m",
  );
  expect(query).toContain("COALESCE(vr.duracao_s,r.duracao_s) AS duracao_s");
});

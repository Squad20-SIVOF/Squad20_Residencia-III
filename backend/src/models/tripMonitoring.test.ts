import type { PoolClient } from "pg";
import { transaction } from "../utils/transaction";
import profiles from "./profileModel";
import model from "./tripModel";

jest.mock("../utils/transaction");
jest.mock("./profileModel");

const userId = "11111111-1111-4111-8111-111111111111";
const query = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(transaction)
    .mockImplementation((operation) =>
      operation({ query } as unknown as PoolClient),
    );
});

test("consulta todas as viagens para o gestor de frota ou administrador autorizado", async () => {
  jest.mocked(profiles.permissions).mockResolvedValue(["viagens:gerenciar"]);
  query.mockResolvedValueOnce({ rows: [{ permitido: true }] });
  query.mockResolvedValueOnce({ rows: [{ id: "viagem" }] });

  await expect(model.listMonitoring(userId)).resolves.toEqual([
    { id: "viagem" },
  ]);
  expect(query).toHaveBeenNthCalledWith(
    1,
    expect.stringContaining("p.codigo IN ('gestor_frota', 'administrador')"),
    [userId],
  );
  expect(query).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining("FROM viagens v"),
    [true],
  );
});

test("mantém o Gestor SVO no recorte SVO mesmo com a permissão de gerenciar viagens", async () => {
  jest
    .mocked(profiles.permissions)
    .mockResolvedValue(["viagens:gerenciar", "svo:ler"]);
  query.mockResolvedValueOnce({ rows: [{ permitido: false }] });
  query.mockResolvedValueOnce({ rows: [] });

  await expect(model.listMonitoring(userId)).resolves.toEqual([]);
  expect(query).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining("OR v.atendimento_svo_id IS NOT NULL"),
    [false],
  );
});

test("usa o recorte SVO para o atendente com permissão de acompanhamento", async () => {
  jest
    .mocked(profiles.permissions)
    .mockResolvedValue(["viagens:acompanhar-svo"]);
  query.mockResolvedValueOnce({ rows: [] });

  await expect(model.listMonitoring(userId)).resolves.toEqual([]);
  expect(query).toHaveBeenCalledTimes(1);
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("FROM viagens v"),
    [false],
  );
});

test("permite que contas fora desses perfis consultem somente pelos fluxos próprios", async () => {
  jest
    .mocked(profiles.permissions)
    .mockResolvedValue(["viagens:gerenciar", "viagens:ler-proprias"]);
  query.mockResolvedValueOnce({ rows: [{ permitido: false }] });

  await expect(model.listMonitoring(userId)).rejects.toMatchObject({
    status: 403,
  });
  expect(query).toHaveBeenCalledTimes(1);
});

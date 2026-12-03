import type { PoolClient } from "pg";
import { transaction } from "../utils/transaction";
import profiles from "./profileModel";
import model from "./requestModel";

jest.mock("../utils/transaction");
jest.mock("./profileModel");

const userId = "11111111-1111-4111-8111-111111111111";
const ownerId = "22222222-2222-4222-8222-222222222222";
const requestId = "33333333-3333-4333-8333-333333333333";
const input = {
  categoria: "administrativa" as const,
  flag_urgencia: true,
  data_necessidade: "2099-12-31T12:00:00Z",
};
const query = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(transaction)
    .mockImplementation((operation) =>
      operation({ query } as unknown as PoolClient),
    );
  query.mockImplementation(async (sql: string) => {
    if (sql.includes("FOR UPDATE OF s"))
      return { rows: [{ solicitante_id: ownerId, status: "Pendente" }] };
    if (sql.includes("categorias_solicitacao")) return { rows: [{}] };
    return { rows: [{ id: requestId }] };
  });
});

test("gestor autorizado edita solicitação pendente de outra pessoa", async () => {
  jest
    .mocked(profiles.permissions)
    .mockResolvedValue(["solicitacoes:gerenciar", "viagens:gerenciar"]);

  await expect(
    model.update(requestId, input, { userId, manager: true }),
  ).resolves.toEqual({
    id: requestId,
  });
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("UPDATE solicitacoes"),
    [requestId, input.categoria, input.flag_urgencia, input.data_necessidade],
  );
});

test("a leitura do setor não permite alterar a solicitação de outra pessoa", async () => {
  await expect(
    model.update(requestId, input, {
      userId,
      manager: false,
      sectorId: requestId,
    }),
  ).rejects.toMatchObject({ status: 403 });
  expect(query).not.toHaveBeenCalledWith(
    expect.stringContaining("UPDATE solicitacoes"),
    expect.any(Array),
  );
});

test("a edição revalida as permissões do gestor dentro da transação", async () => {
  jest.mocked(profiles.permissions).mockResolvedValue([]);

  await expect(
    model.update(requestId, input, { userId, manager: true }),
  ).rejects.toMatchObject({ status: 403 });
  expect(query).toHaveBeenCalledTimes(1);
});

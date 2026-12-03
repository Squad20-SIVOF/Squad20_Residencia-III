import model, { hashPublicToken } from "./svoPublicLinkModel";
import { pool } from "../db";
import profiles from "./profileModel";
import { createInTransaction } from "./svoModel";

jest.mock("../db", () => ({ pool: { query: jest.fn() } }));
jest.mock("./profileModel", () => ({
  __esModule: true,
  default: { permissions: jest.fn() },
}));
jest.mock("./svoModel", () => ({ createInTransaction: jest.fn() }));
jest.mock("../utils/transaction", () => ({
  transaction: (operation: (client: typeof pool) => Promise<unknown>) =>
    operation(pool),
}));

const userId = "11111111-1111-4111-8111-111111111111";
const token = "a".repeat(64);
const link = {
  id: userId,
  criado_por: userId,
  expiresAt: "2026-12-04T12:00:00Z",
};
const query = jest.mocked(pool.query);

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(profiles.permissions).mockResolvedValue(["viagens:gerenciar"]);
});

test("gera token aleatório e armazena apenas seu hash", async () => {
  query.mockResolvedValue({
    rows: [{ id: userId, expiresAt: link.expiresAt }],
  } as never);
  const result = await model.create(userId);
  expect(result.token).toMatch(/^[a-f0-9]{64}$/);
  expect(result).toMatchObject({ id: userId, expiresAt: link.expiresAt });
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("INSERT INTO svo_public_links"),
    [hashPublicToken(result.token), userId],
  );
  expect(query.mock.calls[0]?.[1]).not.toContain(result.token);
});

test("não permite gerar link sem permissão operacional", async () => {
  jest.mocked(profiles.permissions).mockResolvedValue(["solicitacoes:criar"]);
  await expect(model.create(userId)).rejects.toMatchObject({ status: 403 });
  expect(query).not.toHaveBeenCalled();
});

test("consulta pública fornece somente validade, sem identidade ou atendimento", async () => {
  query.mockResolvedValue({ rows: [link] } as never);
  await expect(model.get(token)).resolves.toEqual({
    expiresAt: link.expiresAt,
  });
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("utilizado_em IS NULL"),
    [hashPublicToken(token)],
  );
});

test("link expirado, utilizado ou revogado não permite consulta", async () => {
  query.mockResolvedValue({ rows: [] } as never);
  await expect(model.get(token)).rejects.toMatchObject({ status: 410 });
  expect(createInTransaction).not.toHaveBeenCalled();
});

test("submissão bloqueia o link e registra origem externa antes de consumir", async () => {
  query
    .mockResolvedValueOnce({ rows: [link] } as never)
    .mockResolvedValue({ rows: [] } as never);
  jest
    .mocked(createInTransaction)
    .mockResolvedValue({ id: userId, status: "Registrada" });
  const input = {
    falecido_nome: null,
    solicitante_nome: "Pessoa de demonstração",
    solicitante_telefone: "79999999999",
    endereco_ocorrencia: "Endereço de demonstração",
    prioridade: "Normal" as const,
  };
  await expect(model.submit(token, input)).resolves.toEqual({
    id: userId,
    status: "Registrada",
  });
  expect(query.mock.calls[0]?.[0]).toContain("FOR UPDATE OF l");
  expect(createInTransaction).toHaveBeenCalledWith(pool, input, userId, []);
  expect(query).toHaveBeenCalledWith(
    "UPDATE atendimentos_svo SET origem='Externo' WHERE id=$1",
    [userId],
  );
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("SET utilizado_em=NOW()"),
    [userId, userId],
  );
});

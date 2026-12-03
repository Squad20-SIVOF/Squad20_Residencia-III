import model from "./svoModel";
import { pool } from "../db";
import profiles from "./profileModel";

jest.mock("../db", () => ({ pool: { query: jest.fn() } }));
jest.mock("./profileModel", () => ({
  __esModule: true,
  default: { permissions: jest.fn() },
}));
jest.mock("../utils/transaction", () => ({
  transaction: (operation: (client: typeof pool) => Promise<unknown>) =>
    operation(pool),
}));
const userId = "11111111-1111-4111-8111-111111111111";
const input = {
  falecido_nome: null,
  solicitante_nome: "Solicitante de demonstração",
  solicitante_telefone: "79999999999",
  endereco_ocorrencia: "Rua de demonstração",
  prioridade: "Normal" as const,
  encaminhar_automaticamente: true,
};
const query = jest.mocked(pool.query);
beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(profiles.permissions)
    .mockResolvedValue([
      "svo:gerenciar",
      "viagens:ler-proprias",
      "viagens:atualizar-proprias",
    ]);
});

test("sem par disponível falha antes de criar atendimento ou viagem", async () => {
  query.mockResolvedValue({ rows: [] } as never);
  await expect(model.create(input, userId)).rejects.toMatchObject({
    status: 409,
  });
  expect(query.mock.calls[0]?.[0]).toBe(
    "SELECT pg_advisory_xact_lock(2034, 30)",
  );
  expect(
    query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO")),
  ).toBe(false);
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("OR c.exclusivo_svo"),
    [true],
  );
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("m.frota='SVO' OR m.motorista_coringa"),
  );
});

test("aceite automático externo sem par disponível preserva o atendimento registrado", async () => {
  query.mockResolvedValue({ rows: [] } as never);
  await expect(
    model.approveAutomatic("attendance", userId),
  ).rejects.toMatchObject({ status: 409 });
  expect(query.mock.calls[0]?.[0]).toBe(
    "SELECT pg_advisory_xact_lock(2034, 30)",
  );
  expect(
    query.mock.calls.some(([sql]) =>
      /INSERT INTO|UPDATE atendimentos_svo/.test(String(sql)),
    ),
  ).toBe(false);
});

test("motorista sem acesso ao aplicativo não recebe despacho automático", async () => {
  jest
    .mocked(profiles.permissions)
    .mockImplementation(async (id) => (id === userId ? ["svo:gerenciar"] : []));
  query.mockImplementation(async (sql) => {
    if (String(sql).includes("FROM veiculos c"))
      return { rows: [{ id: "vehicle", capacidade_maxima: 2 }] } as never;
    if (String(sql).includes("FROM motoristas m JOIN usuarios"))
      return {
        rows: [{ id: "driver", categoria: "B", conta_id: "other" }],
      } as never;
    return { rows: [] } as never;
  });
  await expect(model.create(input, userId)).rejects.toMatchObject({
    status: 409,
  });
  expect(
    query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO")),
  ).toBe(false);
});

test("ordena os candidatos de modo determinístico e verifica CNH para veículo de passageiros", async () => {
  query.mockImplementation(async (sql) => {
    if (String(sql).includes("FROM veiculos c"))
      return { rows: [{ id: "van", capacidade_maxima: 14 }] } as never;
    if (String(sql).includes("FROM motoristas m JOIN usuarios"))
      return {
        rows: [{ id: "driver", categoria: "B", conta_id: userId }],
      } as never;
    return { rows: [] } as never;
  });
  await expect(model.create(input, userId)).rejects.toMatchObject({
    status: 409,
  });
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("ORDER BY m.nome,m.id"),
  );
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("ORDER BY c.modelo,c.id"),
    [true],
  );
  expect(
    query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO")),
  ).toBe(false);
});

test("criação interna aprova o primeiro par elegível e gera viagem na mesma operação", async () => {
  query.mockImplementation(async (sql) => {
    const text = String(sql);
    if (text.includes("FROM veiculos c"))
      return { rows: [{ id: "vehicle", capacidade_maxima: 2 }] } as never;
    if (text.includes("FROM motoristas m JOIN usuarios"))
      return {
        rows: [{ id: "driver", categoria: "B", conta_id: userId }],
      } as never;
    if (text.includes("WITH attendance AS"))
      return { rows: [{ id: "attendance", status: "Registrada" }] } as never;
    if (text.includes("SELECT status FROM atendimentos_svo"))
      return { rows: [{ status: "Registrada" }] } as never;
    if (text.includes("FROM motoristas WHERE"))
      return {
        rows: [
          {
            id: "driver",
            frota: "SVO",
            motorista_coringa: false,
            cnh_valida: true,
            status: "ativo",
          },
        ],
      } as never;
    if (text.includes("SELECT id FROM usuarios WHERE motorista_id"))
      return { rows: [{ id: userId }] } as never;
    if (text.includes("SELECT id FROM veiculos WHERE"))
      return { rows: [{ id: "vehicle" }] } as never;
    if (text.includes("INSERT INTO viagens ("))
      return { rows: [{ id: "trip", status: "Agendada" }] } as never;
    return { rows: [] } as never;
  });
  await expect(model.create(input, userId)).resolves.toMatchObject({
    id: "attendance",
    status: "Agendada",
  });
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("INSERT INTO viagens (atendimento_svo_id"),
    ["attendance", "vehicle", "driver"],
  );
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("INSERT INTO outbox_events"),
    ["Viagem", "trip", "ViagemSVOAgendada", expect.any(String)],
  );
  query.mockClear();
  await expect(
    model.approveAutomatic("external-attendance", userId),
  ).resolves.toMatchObject({ id: "trip", status: "Agendada" });
  expect(query.mock.calls[0]?.[0]).toBe(
    "SELECT pg_advisory_xact_lock(2034, 30)",
  );
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("INSERT INTO viagens (atendimento_svo_id"),
    ["external-attendance", "vehicle", "driver"],
  );
  expect(
    query.mock.calls.some(([sql]) =>
      String(sql).includes("WITH attendance AS"),
    ),
  ).toBe(false);
});

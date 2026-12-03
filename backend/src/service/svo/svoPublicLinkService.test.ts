import service from "./svoPublicLinkService";
import model, { activePublicLink } from "../../models/svoPublicLinkModel";
import { create } from "./svoService";

jest.mock("../../models/svoPublicLinkModel", () => ({
  __esModule: true,
  default: {
    create: jest.fn(),
    get: jest.fn(),
    remove: jest.fn(),
    submit: jest.fn(),
  },
  activePublicLink: jest.fn(),
}));
jest.mock("./svoService", () => ({ create: jest.fn() }));
jest.mock("../trips/routePlannerService", () => ({
  __esModule: true,
  default: { searchAddresses: jest.fn() },
}));
const token = "b".repeat(64);
const userId = "11111111-1111-4111-8111-111111111111";
const input = {
  falecido_nome: null,
  solicitante_nome: "Teste",
  solicitante_telefone: "79999999999",
  endereco_ocorrencia: "Rua de teste, Aracaju",
};

beforeEach(() => jest.resetAllMocks());

test("público não pode atribuir recursos ou forçar aprovação", async () => {
  const result = await service.submit(token, {
    ...input,
    atribuicao: { veiculo_id: userId, motorista_id: userId },
  });
  expect(result.status).toBe(400);
  expect(activePublicLink).not.toHaveBeenCalled();
  expect(model.submit).not.toHaveBeenCalled();
  expect(
    (
      await service.submit(token, {
        ...input,
        encaminhar_automaticamente: true,
      })
    ).status,
  ).toBe(400);
});

test("preserva erros de documentos sem registrar atendimento", async () => {
  jest.mocked(activePublicLink).mockResolvedValue({
    id: userId,
    criado_por: userId,
    expiresAt: "2026-12-04",
  });
  jest
    .mocked(create)
    .mockResolvedValue({ status: 400, message: "Documento inválido" });
  await expect(service.submit(token, input)).resolves.toMatchObject({
    status: 400,
    message: "Documento inválido",
  });
  expect(model.submit).not.toHaveBeenCalled();
});

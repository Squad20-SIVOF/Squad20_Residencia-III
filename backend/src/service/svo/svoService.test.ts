import service from "./svoService";
import model from "../../models/svoModel";

jest.mock("../../models/svoModel", () => ({
  __esModule: true,
  default: {
    create: jest.fn(),
    approve: jest.fn(),
    approveAutomatic: jest.fn(),
    reject: jest.fn(),
    cancel: jest.fn(),
    list: jest.fn(),
    get: jest.fn(),
    getDocument: jest.fn(),
  },
}));
const userId = "11111111-1111-4111-8111-111111111111";
const input = {
  falecido_nome: "Pessoa de Teste",
  solicitante_nome: "Contato de Teste",
  solicitante_telefone: "(79) 99999-1234",
  endereco_ocorrencia: "Rua de Teste, 100, Centro, Aracaju",
};
describe("registro e triagem SVO", () => {
  beforeEach(() => jest.resetAllMocks());
  it("exige identidade válida antes de gravar", async () => {
    expect((await service.create(input)).status).toBe(401);
    expect(model.create).not.toHaveBeenCalled();
  });
  it("normaliza os dados e usa prioridade Normal por padrão", async () => {
    jest
      .mocked(model.create)
      .mockResolvedValue({ id: userId, status: "Registrada" });
    const result = await service.create(
      { ...input, solicitante_nome: "  Contato de Teste  " },
      userId,
    );
    expect(result.status).toBe(201);
    expect(model.create).toHaveBeenCalledWith(
      {
        ...input,
        solicitante_telefone: "79999991234",
        prioridade: "Normal",
      },
      userId,
    );
  });
  it("permite falecido ainda não identificado sem inventar um nome", async () => {
    expect(
      (await service.create({ ...input, falecido_nome: null }, userId)).status,
    ).toBe(201);
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({ falecido_nome: null }),
      userId,
    );
  });
  it("encaminha as respostas do formulário para gravação e rejeita campos extras", async () => {
    const respostas_formulario = {
      campos: {
        vinculo: "Filha",
        dataObito: "2026-06-10",
        horaObito: "08:30",
        circunstancias: "Resposta de teste",
        logradouro: "Rua de Teste",
        cidade: "Aracaju",
        uf: "SE",
      },
      localizacao: { lat: -10.9, lng: -37.07 },
      documentos: [{ tipo: "Guia de encaminhamento ao SVO", nome: "guia.pdf" }],
    };
    expect(
      (await service.create({ ...input, respostas_formulario }, userId)).status,
    ).toBe(201);
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({ respostas_formulario }),
      userId,
    );
    expect(
      (
        await service.create(
          {
            ...input,
            respostas_formulario: {
              ...respostas_formulario,
              campos: { ...respostas_formulario.campos, status: "Aprovada" },
            },
          },
          userId,
        )
      ).status,
    ).toBe(400);
    expect(model.create).toHaveBeenCalledTimes(1);
    const arquivo = {
      tipo: "Guia de encaminhamento ao SVO",
      conteudo: Buffer.from("%PDF-1.7\n").toString("base64"),
    };
    expect(
      (
        await service.create(
          { ...input, respostas_formulario, arquivos: [arquivo] },
          userId,
        )
      ).status,
    ).toBe(201);
    expect(model.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ respostas_formulario }),
      userId,
      [{ ...arquivo, mime: "application/pdf" }],
    );
    const arquivoInvalido = {
      ...arquivo,
      conteudo: Buffer.from("texto").toString("base64"),
    };
    expect(
      (
        await service.create(
          { ...input, respostas_formulario, arquivos: [arquivoInvalido] },
          userId,
        )
      ).status,
    ).toBe(400);
    expect(model.create).toHaveBeenCalledTimes(2);
  });
  it.each([
    { falecido_nome: "" },
    { solicitante_nome: " " },
    { solicitante_telefone: "999991234" },
    { solicitante_telefone: "abc79999991234" },
    { endereco_ocorrencia: "" },
    { prioridade: "Crítica" },
    { observacoes: "x".repeat(2001) },
    { registrado_por: userId },
    { viagem_id: userId },
    { status: "Concluída" },
    { categoria: "Administrativa" },
  ])("rejeita campos inválidos ou fora do escopo: %j", async (change) => {
    expect((await service.create({ ...input, ...change }, userId)).status).toBe(
      400,
    );
    expect(model.create).not.toHaveBeenCalled();
  });
  it("não aceita omitir os dados obrigatórios", async () => {
    expect((await service.create({}, userId)).status).toBe(400);
    expect(model.create).not.toHaveBeenCalled();
  });
  it("valida paginação e filtro antes de consultar", async () => {
    for (const query of [
      { pagina: 0 },
      { limite: 101 },
      { prioridade: "Inválida" },
      { status: "Inválido" },
      { busca: "nome" },
    ]) {
      expect((await service.list(query)).status).toBe(400);
    }
    expect(model.list).not.toHaveBeenCalled();
  });
  it("aplica os limites padrão e preserva filtro de prioridade", async () => {
    expect((await service.list({ prioridade: "Urgente" })).status).toBe(200);
    expect(model.list).toHaveBeenCalledWith({
      pagina: 1,
      limite: 20,
      prioridade: "Urgente",
      status: "Registrada",
    });
  });
  it("rejeita ID inválido sem consulta", async () => {
    expect((await service.get("inválido")).status).toBe(400);
    expect(model.get).not.toHaveBeenCalled();
  });
  it("retorna 404 para atendimento inexistente", async () => {
    jest.mocked(model.get).mockResolvedValue(undefined);
    expect((await service.get(userId)).status).toBe(404);
  });
  it("valida e persiste a aprovação com veículo e motorista", async () => {
    jest
      .mocked(model.approve)
      .mockResolvedValue({ id: userId, status: "Agendada" });
    const result = await service.approve(
      userId,
      { veiculo_id: userId, motorista_id: userId },
      userId,
    );
    expect(result.status).toBe(200);
    expect(model.approve).toHaveBeenCalledWith(
      userId,
      { veiculo_id: userId, motorista_id: userId },
      userId,
    );
    expect(
      (await service.approve(userId, { veiculo_id: "inválido" }, userId))
        .status,
    ).toBe(400);
  });
  it("exige motivo para recusar ou cancelar e encaminha a decisão", async () => {
    expect((await service.reject(userId, { motivo: "x" }, userId)).status).toBe(
      400,
    );
    expect((await service.cancel(userId, {}, userId)).status).toBe(400);
    await service.reject(userId, { motivo: "Sem recurso disponível" }, userId);
    await service.cancel(userId, { motivo: "Solicitação cancelada" }, userId);
    expect(model.reject).toHaveBeenCalledWith(
      userId,
      "Sem recurso disponível",
      userId,
    );
    expect(model.cancel).toHaveBeenCalledWith(
      userId,
      "Solicitação cancelada",
      userId,
    );
  });
  it("devolve o detalhe encontrado", async () => {
    jest.mocked(model.get).mockResolvedValue({ id: userId, ...input });
    expect((await service.get(userId)).message).toEqual({
      id: userId,
      ...input,
    });
  });
});

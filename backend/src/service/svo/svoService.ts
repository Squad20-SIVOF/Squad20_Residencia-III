import model from "../../models/svoModel";
import {
  svoAttendanceSchema,
  svoApprovalSchema,
  svoDecisionSchema,
  svoDocumentTypeSchema,
  svoIdSchema,
  svoMaxDocumentBytes,
  svoQuerySchema,
} from "../../middleware/validations/schemas/svoSchema";
import { execute } from "../../utils/serviceUtils";

const fileFormats = [
  {
    extension: /\.pdf$/i,
    mime: "application/pdf",
    signature: Buffer.from("%PDF-"),
  },
  {
    extension: /\.jpe?g$/i,
    mime: "image/jpeg",
    signature: Buffer.from("ffd8ff", "hex"),
  },
  {
    extension: /\.png$/i,
    mime: "image/png",
    signature: Buffer.from("89504e470d0a1a0a", "hex"),
  },
];

export const create = async (
  body: unknown,
  userId?: string,
  save: typeof model.create = model.create,
) => {
  const identity = svoIdSchema.safeParse(userId);
  if (!identity.success)
    return { status: 401, message: "Autenticação necessária" };
  const parsed = svoAttendanceSchema.safeParse(body);
  if (!parsed.success)
    return {
      status: 400,
      message: parsed.error.issues.map((issue) => issue.message).join("; "),
    };
  if (parsed.data.encaminhar_automaticamente && parsed.data.atribuicao)
    return {
      status: 400,
      message: "Escolha encaminhamento automático ou atribuição manual.",
    };
  const { arquivos, ...input } = parsed.data;
  if (!arquivos?.length) return execute(() => save(input, identity.data), 201);

  const filenames = new Map(
    input.respostas_formulario?.documentos?.map(({ tipo, nome }) => [
      tipo,
      nome,
    ]),
  );
  const stored: { tipo: string; conteudo: string; mime: string }[] = [];
  const documentTypes = new Set<string>();
  for (const file of arquivos) {
    const name = filenames.get(file.tipo);
    const content = Buffer.from(file.conteudo, "base64");
    const format = fileFormats.find(
      ({ extension, signature }) =>
        name &&
        extension.test(name) &&
        content.subarray(0, signature.length).equals(signature),
    );
    if (
      !format ||
      content.length > svoMaxDocumentBytes ||
      documentTypes.has(file.tipo)
    )
      return {
        status: 400,
        message:
          "Envie um PDF, JPG ou PNG válido de até 5 MB por tipo de documento.",
      };
    documentTypes.add(file.tipo);
    stored.push({ ...file, mime: format.mime });
  }
  return execute(() => save(input, identity.data, stored), 201);
};
const list = async (query: unknown) => {
  const parsed = svoQuerySchema.safeParse(query);
  if (!parsed.success)
    return {
      status: 400,
      message: parsed.error.issues.map((issue) => issue.message).join("; "),
    };
  return { status: 200, message: await model.list(parsed.data) };
};
const resources = async (userId?: string) => {
  const identity = svoIdSchema.safeParse(userId);
  if (!identity.success)
    return { status: 401, message: "Autenticação necessária" };
  return execute(() => model.resources(identity.data));
};
const get = async (id: string) => {
  const parsed = svoIdSchema.safeParse(id);
  if (!parsed.success) return { status: 400, message: "ID inválido" };
  const attendance = await model.get(parsed.data);
  return attendance
    ? { status: 200, message: attendance }
    : { status: 404, message: "Atendimento SVO não encontrado" };
};
const approve = async (id: string, body: unknown, userId?: string) => {
  const attendance = svoIdSchema.safeParse(id);
  const identity = svoIdSchema.safeParse(userId);
  const input = svoApprovalSchema.safeParse(body);
  if (!identity.success)
    return { status: 401, message: "Autenticação necessária" };
  if (!attendance.success || !input.success)
    return {
      status: 400,
      message: "Informe um atendimento, veículo e motorista válidos",
    };
  return execute(() =>
    model.approve(attendance.data, input.data, identity.data),
  );
};
const approveAutomatic = async (id: string, userId?: string) => {
  const attendance = svoIdSchema.safeParse(id);
  const identity = svoIdSchema.safeParse(userId);
  if (!identity.success)
    return { status: 401, message: "Autenticação necessária" };
  if (!attendance.success)
    return { status: 400, message: "Informe um atendimento válido" };
  return execute(() => model.approveAutomatic(attendance.data, identity.data));
};
const reject = async (id: string, body: unknown, userId?: string) => {
  const attendance = svoIdSchema.safeParse(id);
  const identity = svoIdSchema.safeParse(userId);
  const input = svoDecisionSchema.safeParse(body);
  if (!identity.success)
    return { status: 401, message: "Autenticação necessária" };
  if (!attendance.success || !input.success)
    return { status: 400, message: "Informe um motivo válido para recusar" };
  return execute(() =>
    model.reject(attendance.data, input.data.motivo, identity.data),
  );
};
const cancel = async (id: string, body: unknown, userId?: string) => {
  const attendance = svoIdSchema.safeParse(id);
  const identity = svoIdSchema.safeParse(userId);
  const input = svoDecisionSchema.safeParse(body);
  if (!identity.success)
    return { status: 401, message: "Autenticação necessária" };
  if (!attendance.success || !input.success)
    return { status: 400, message: "Informe um motivo válido para cancelar" };
  return execute(() =>
    model.cancel(attendance.data, input.data.motivo, identity.data),
  );
};
const getDocument = async (id: string, tipo: string) => {
  const attendance = svoIdSchema.safeParse(id);
  const documentType = svoDocumentTypeSchema.safeParse(tipo);
  if (!attendance.success || !documentType.success)
    return {
      status: 400,
      message: "Atendimento ou tipo de documento inválido",
    };
  const document = await model.getDocument(attendance.data, documentType.data);
  return document
    ? { status: 200, message: document }
    : { status: 404, message: "Arquivo não encontrado neste atendimento" };
};
export default {
  create,
  approve,
  approveAutomatic,
  reject,
  cancel,
  list,
  get,
  getDocument,
  resources,
};

import model from "../../models/svoModel";
import {
  svoAttendanceSchema,
  svoDocumentTypeSchema,
  svoIdSchema,
  svoMaxDocumentBytes,
  svoQuerySchema,
} from "../../middleware/validations/schemas/svoSchema";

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

const create = async (body: unknown, userId?: string) => {
  const identity = svoIdSchema.safeParse(userId);
  if (!identity.success)
    return { status: 401, message: "Autenticação necessária" };
  const parsed = svoAttendanceSchema.safeParse(body);
  if (!parsed.success)
    return {
      status: 400,
      message: parsed.error.issues.map((issue) => issue.message).join("; "),
    };
  const { arquivos, ...input } = parsed.data;
  if (!arquivos?.length)
    return { status: 201, message: await model.create(input, identity.data) };

  const filenames = new Map(
    input.respostas_formulario?.documentos?.map(({ tipo, nome }) => [
      tipo,
      nome,
    ]),
  );
  const stored = [];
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
  return {
    status: 201,
    message: await model.create(input, identity.data, stored),
  };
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
const get = async (id: string) => {
  const parsed = svoIdSchema.safeParse(id);
  if (!parsed.success) return { status: 400, message: "ID inválido" };
  const attendance = await model.get(parsed.data);
  return attendance
    ? { status: 200, message: attendance }
    : { status: 404, message: "Atendimento SVO não encontrado" };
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
export default { create, list, get, getDocument };

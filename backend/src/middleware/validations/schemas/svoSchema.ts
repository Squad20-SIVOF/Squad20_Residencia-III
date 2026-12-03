import { z } from "zod";

export const svoIdSchema = z.string().uuid("ID inválido");
export const svoPrioritySchema = z.enum(["Normal", "Alta", "Urgente"]);
export const svoDocumentTypeSchema = z.enum([
  "Documento de identificação do falecido",
  "Documento de identificação do solicitante",
  "Guia de encaminhamento ao SVO",
  "Relatório médico",
]);
export const svoMaxDocumentBytes = 5 * 1024 * 1024;
const phoneSchema = z
  .string()
  .trim()
  .regex(
    /^(\d{10,11}|\(\d{2}\) ?\d{4,5}-\d{4})$/,
    "Telefone inválido: informe DDD e número",
  )
  .transform((value) => value.replace(/\D/g, ""));

const optionalField = z.string().trim().min(1).max(150).optional();
const formResponsesSchema = z.strictObject({
  campos: z.strictObject({
    cpfSolicitante: optionalField,
    vinculo: z.string().trim().min(1).max(150),
    instituicao: optionalField,
    documentoFalecido: optionalField,
    nascimento: z.iso.date().optional(),
    idade: z
      .string()
      .regex(/^(?:\d{1,2}|1[0-2]\d|130)$/)
      .optional(),
    sexo: optionalField,
    nomeMae: optionalField,
    dataObito: z.iso.date(),
    horaObito: z.iso.time({ precision: -1 }),
    localObito: optionalField,
    assistencia: optionalField,
    historico: z.string().trim().min(1).max(2000).optional(),
    circunstancias: z.string().trim().min(1).max(2000),
    cep: optionalField,
    uf: z.string().regex(/^[A-Z]{2}$/),
    cidade: z.string().trim().min(1).max(150),
    bairro: optionalField,
    logradouro: z.string().trim().min(1).max(150),
    numero: optionalField,
    complemento: optionalField,
    referencia: optionalField,
  }),
  localizacao: z
    .strictObject({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
  documentos: z
    .array(
      z.strictObject({
        tipo: svoDocumentTypeSchema,
        nome: z
          .string()
          .trim()
          .min(1)
          .max(255)
          .regex(/\.(pdf|jpe?g|png)$/i),
      }),
    )
    .max(4)
    .optional(),
});

export const svoAttendanceSchema = z
  .object({
    encaminhar_automaticamente: z.boolean().optional(),
    atribuicao: z
      .strictObject({ veiculo_id: z.uuid(), motorista_id: z.uuid() })
      .optional(),
    // null permite registrar rapidamente uma pessoa ainda não identificada.
    falecido_nome: z.string().trim().min(2).max(150).nullable(),
    solicitante_nome: z.string().trim().min(2).max(150),
    solicitante_telefone: phoneSchema,
    endereco_ocorrencia: z.string().trim().min(5).max(500),
    prioridade: svoPrioritySchema.default("Normal"),
    observacoes: z.string().trim().max(2000).nullable().optional(),
    respostas_formulario: formResponsesSchema.optional(),
    arquivos: z
      .array(
        z.strictObject({
          tipo: svoDocumentTypeSchema,
          conteudo: z
            .string()
            .min(4)
            .max(4 * Math.ceil(svoMaxDocumentBytes / 3))
            .pipe(z.base64()),
        }),
      )
      .max(4)
      .optional(),
  })
  .strict();

export const svoQuerySchema = z
  .object({
    pagina: z.coerce.number().int().min(1).max(1000000).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(20),
    prioridade: svoPrioritySchema.optional(),
    status: z
      .enum([
        "Registrada",
        "Agendada",
        "Em deslocamento",
        "Em andamento",
        "Finalizada",
        "Cancelada",
        "Recusada",
        "todas",
      ])
      .default("Registrada"),
  })
  .strict();

export const svoApprovalSchema = z
  .object({
    veiculo_id: z.uuid(),
    motorista_id: z.uuid(),
  })
  .strict();

export const svoDecisionSchema = z
  .object({ motivo: z.string().trim().min(3).max(500) })
  .strict();

export type SvoAttendanceInput = z.infer<typeof svoAttendanceSchema>;
export type SvoQuery = z.infer<typeof svoQuerySchema>;
export type SvoApproval = z.infer<typeof svoApprovalSchema>;

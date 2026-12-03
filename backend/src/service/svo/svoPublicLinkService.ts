import model, { activePublicLink } from "../../models/svoPublicLinkModel";
import { create as createAttendance } from "./svoService";
import {
  svoAttendanceSchema,
  svoIdSchema,
} from "../../middleware/validations/schemas/svoSchema";
import routes from "../trips/routePlannerService";
import { DomainError, execute, parse } from "../../utils/serviceUtils";

const create = (userId?: string) =>
  execute(() => model.create(parse(svoIdSchema, userId)), 201);
const get = (token: string) => execute(() => model.get(token));
const remove = (id: string, userId?: string) =>
  execute(() =>
    model.remove(parse(svoIdSchema, id), parse(svoIdSchema, userId)),
  );
const submit = async (token: string, body: unknown) => {
  // Atribuição e qualquer outro campo fora do formulário público são rejeitados.
  const parsed = svoAttendanceSchema
    .omit({ atribuicao: true, encaminhar_automaticamente: true })
    .safeParse(body);
  if (!parsed.success)
    return { status: 400, message: "Confira os campos do formulário SVO." };
  return execute(async () => {
    const link = await activePublicLink(token);
    const result = await createAttendance(
      parsed.data,
      link.criado_por,
      (input, _userId, documents) => model.submit(token, input, documents),
    );
    if (result.status !== 201)
      throw new DomainError(result.status, String(result.message));
    return result.message;
  }, 201);
};
const searchAddresses = async (token: string, body: unknown) => {
  const access = await execute(() => activePublicLink(token));
  if (access.status !== 200) return access;
  const link = access.message as { criado_por: string };
  return routes.searchAddresses(body, link.criado_por);
};
export default { create, get, remove, submit, searchAddresses };

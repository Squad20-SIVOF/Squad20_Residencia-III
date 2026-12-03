import { execute, parse } from "../../utils/serviceUtils";
import model, {
  RequestError,
  type RequestScope,
} from "../../models/requestModel";
import profileModel from "../../models/profileModel";
import {
  requestIdSchema,
  requestQuerySchema,
  requestUpdateSchema,
  requestCancelSchema,
} from "../../middleware/validations/schemas/requestSchema";

const scopeFor = async (userId?: string): Promise<RequestScope> => {
  if (!userId || !requestIdSchema.safeParse(userId).success)
    throw new RequestError(401, "Autenticação necessária");
  const permissions = await profileModel.permissions(userId);
  if (permissions === null)
    throw new RequestError(401, "Usuário inativo ou inexistente");
  const manager = await model.isManager(userId);
  const canReadOwn = permissions.includes("solicitacoes:ler-proprias");
  const canReadSector = permissions.includes("solicitacoes:ler-setor");
  if (!manager && !canReadOwn && !canReadSector)
    throw new RequestError(403, "Sem permissão para acessar solicitações");
  const sectorId =
    !manager && canReadSector ? await model.sectorIdFor(userId) : null;
  if (!manager && canReadSector && !sectorId)
    throw new RequestError(409, "Vincule um setor à conta responsável");
  return {
    userId,
    manager,
    sectorId,
    hideSvo: !permissions.includes("svo:ler"),
  };
};
const list = (query: unknown, userId?: string) =>
  execute(async () => {
    const scope = await scopeFor(userId);
    return model.list(scope, parse(requestQuerySchema, query));
  });
const get = (id: string, userId?: string) =>
  execute(async () => {
    const scope = await scopeFor(userId);
    return model.get(parse(requestIdSchema, id), scope);
  });
const options = (userId?: string) =>
  execute(async () => {
    if (!userId || !requestIdSchema.safeParse(userId).success)
      throw new RequestError(401, "Autenticação necessária");
    const permissions = await profileModel.permissions(userId);
    if (permissions === null)
      throw new RequestError(401, "Usuário inativo ou inexistente");
    const manager = await model.isManager(userId);
    if (
      !permissions.some((permission) =>
        [
          "solicitacoes:criar",
          "solicitacoes:ler-proprias",
          "solicitacoes:ler-setor",
        ].includes(permission),
      ) &&
      !manager
    )
      throw new RequestError(403, "Sem permissão para consultar opções");
    return model.options(permissions.includes("svo:ler"));
  });
const update = (id: string, body: unknown, userId?: string) =>
  execute(async () => {
    const scope = await scopeFor(userId);
    return model.update(
      parse(requestIdSchema, id),
      parse(requestUpdateSchema, body),
      scope,
    );
  });
const cancel = (id: string, body: unknown, userId?: string) =>
  execute(async () => {
    const scope = await scopeFor(userId);
    if (!scope.manager)
      throw new RequestError(
        403,
        "Sem permissão para cancelar solicitações institucionais",
      );
    return model.cancel(
      parse(requestIdSchema, id),
      parse(requestCancelSchema, body).motivo,
      scope,
    );
  });
export default { list, get, options, update, cancel };

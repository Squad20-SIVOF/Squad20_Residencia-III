import type { AuthenticatedRequest } from "../auth/session";
import service from "../service/svo/svoService";
import links from "../service/svo/svoPublicLinkService";
import { createHandler, idFrom } from "../utils/controllerUtils";

// Erros do PostgreSQL podem conter dados pessoais nos detalhes.
// Mantém o contrato dos controllers sem registrar o erro bruto.
const handle = createHandler(
  "Não foi possível concluir a operação de atendimento SVO",
  {
    noStore: true,
    logError: false,
  },
);

export default {
  createLink: handle((req: AuthenticatedRequest) => links.create(req.user?.id)),
  revokeLink: handle((req: AuthenticatedRequest) =>
    links.remove(idFrom(req), req.user?.id),
  ),
  create: handle((req: AuthenticatedRequest) =>
    service.create(req.body, req.user?.id),
  ),
  approve: handle((req: AuthenticatedRequest) =>
    service.approve(idFrom(req), req.body, req.user?.id),
  ),
  approveAutomatic: handle((req: AuthenticatedRequest) =>
    service.approveAutomatic(idFrom(req), req.user?.id),
  ),
  reject: handle((req: AuthenticatedRequest) =>
    service.reject(idFrom(req), req.body, req.user?.id),
  ),
  cancel: handle((req: AuthenticatedRequest) =>
    service.cancel(idFrom(req), req.body, req.user?.id),
  ),
  list: handle((req) => service.list(req.query)),
  resources: handle((req: AuthenticatedRequest) =>
    service.resources(req.user?.id),
  ),
  get: handle((req) => service.get(idFrom(req))),
  getDocument: handle((req) =>
    service.getDocument(idFrom(req), idFrom(req, "tipo")),
  ),
};

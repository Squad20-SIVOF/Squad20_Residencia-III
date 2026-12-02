import type { AuthenticatedRequest } from "../auth/session";
import service from "../service/fleetSettingsService";
import { createHandler } from "../utils/controllerUtils";

const handle = createHandler(
  "Não foi possível carregar as configurações da frota",
  {
    noStore: true,
  },
);

export default {
  get: handle(async () => ({ message: await service.get(), status: 200 })),
  update: handle(async (req: AuthenticatedRequest) => ({
    message: await service.update(req.body, req.user?.id),
    status: 200,
  })),
};

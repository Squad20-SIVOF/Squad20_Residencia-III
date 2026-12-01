import type { AuthenticatedRequest } from "../auth/session";
import service from "../service/trips/tripStatusService";
import { createHandler, idFrom } from "../utils/controllerUtils";
import routePlanner from "../service/trips/routePlannerService";

const handle = createHandler("Não foi possível alterar o status da viagem", {
  noStore: true,
  logError: false,
});
const handleRoutePlan = createHandler("Não foi possível planejar a rota", {
  noStore: true,
});
export default {
  searchAddresses: handleRoutePlan((req: AuthenticatedRequest) =>
    routePlanner.searchAddresses(req.body, req.user?.id),
  ),
  transition: handle((req: AuthenticatedRequest) =>
    service.transition(idFrom(req), req.body, req.user?.id),
  ),
  planRoute: handleRoutePlan((req: AuthenticatedRequest) =>
    routePlanner.plan(req.body, req.user?.id),
  ),
};

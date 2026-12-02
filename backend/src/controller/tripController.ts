import type { AuthenticatedRequest } from "../auth/session";
import service from "../service/trips/tripStatusService";
import { createHandler, idFrom } from "../utils/controllerUtils";
import routePlanner from "../service/trips/routePlannerService";
import monitoring from "../service/trips/tripMonitoringService";
import sharedTripSuggestions from "../service/trips/sharedTripSuggestionService";

const handle = createHandler("Não foi possível alterar o status da viagem", {
  noStore: true,
  logError: false,
});
const handleRoutePlan = createHandler("Não foi possível planejar a rota", {
  noStore: true,
});
const handleMonitoring = createHandler(
  "Não foi possível carregar os dados de viagens",
  {
    noStore: true,
  },
);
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
  listMonitoring: handleMonitoring((req: AuthenticatedRequest) =>
    monitoring.listMonitoring(req.user?.id),
  ),
  weeklyHistory: handleMonitoring((req: AuthenticatedRequest) =>
    monitoring.weeklyHistory(req.user?.id, req.query.dias),
  ),
  sharedTripSuggestions: handleMonitoring(() =>
    sharedTripSuggestions.getSuggestions(),
  ),
  createSharedTrip: handleMonitoring((req: AuthenticatedRequest) =>
    sharedTripSuggestions.createSharedTrip(req.body, req.user?.id),
  ),
};

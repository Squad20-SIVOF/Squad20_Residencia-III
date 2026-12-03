import type { Response } from "express";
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
const cancellableRouteHandler =
  (
    operation: (
      req: AuthenticatedRequest,
      signal: AbortSignal,
    ) => Promise<{ message: unknown; status: number }>,
  ) =>
  async (req: AuthenticatedRequest, res: Response) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    res.once("close", abort);
    try {
      await handleRoutePlan(() => operation(req, controller.signal))(req, res);
    } finally {
      res.off("close", abort);
    }
  };

const handleMonitoring = createHandler(
  "Não foi possível carregar os dados de viagens",
  {
    noStore: true,
  },
);
export default {
  searchAddresses: cancellableRouteHandler((req, signal) =>
    routePlanner.searchAddresses(req.body, req.user?.id, signal),
  ),
  transition: handle((req: AuthenticatedRequest) =>
    service.transition(idFrom(req), req.body, req.user?.id),
  ),
  planRoute: cancellableRouteHandler((req, signal) =>
    routePlanner.plan(req.body, req.user?.id, signal),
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

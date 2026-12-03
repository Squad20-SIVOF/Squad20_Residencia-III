import notifService from "../service/notification/notifService";
import { createHandler, idFrom } from "../utils/controllerUtils";
import type { AuthenticatedRequest } from "../auth/session";

const handle = createHandler(
  "Não foi possível concluir a operação de notificações",
);

export default {
  getAllNotif: handle((req: AuthenticatedRequest) =>
    notifService.getAllNotif(req.user?.id),
  ),
  getTripDecisions: handle((req: AuthenticatedRequest) =>
    notifService.getAllNotif(req.user?.id, { tripDecisionsOnly: true }),
  ),
  getNotifById: handle((req: AuthenticatedRequest) =>
    notifService.getNotifById(idFrom(req), req.user?.id),
  ),
  createNotif: handle((req) => notifService.createNotif(req.body)),
  updateNotif: handle((req) => notifService.updateNotif(idFrom(req), req.body)),
  deleteNotif: handle((req) => notifService.deleteNotif(idFrom(req))),
};

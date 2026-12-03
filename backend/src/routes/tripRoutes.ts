import { Router } from "express";
import controller from "../controller/tripController";
import { authorize } from "../middleware/authorization";

const router = Router();
router.post("/rotas/enderecos", controller.searchAddresses);
// O serviço valida permissão e escopo próprio; o app exige autenticação.
router.post("/rotas/planejar", controller.planRoute);
router.get("/acompanhamento", controller.listMonitoring);
router.get("/historico", controller.weeklyHistory);
router.get(
  "/compartilhamento/sugestoes",
  authorize("viagens:gerenciar"),
  controller.sharedTripSuggestions,
);
router.post(
  "/compartilhamento/agendar",
  authorize("viagens:gerenciar"),
  controller.createSharedTrip,
);
router.patch("/:id/status", controller.transition);
export default router;

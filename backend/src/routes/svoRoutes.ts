import { Router } from "express";
import { authorize } from "../middleware/authorization";
import controller from "../controller/svoController";

const router = Router();
// O serviço confere a concessão de gestor de viagens ou de atendimentos SVO.
router.post("/links", controller.createLink);
router.delete("/links/:id", controller.revokeLink);
router.post("/atendimentos", authorize("svo:registrar"), controller.create);
router.get("/atendimentos", authorize("svo:ler"), controller.list);
router.get("/recursos", authorize("svo:gerenciar"), controller.resources);
router.patch(
  "/atendimentos/:id/aprovar-automaticamente",
  authorize("svo:gerenciar"),
  controller.approveAutomatic,
);
router.patch(
  "/atendimentos/:id/aprovar",
  authorize("svo:gerenciar"),
  controller.approve,
);
router.patch(
  "/atendimentos/:id/recusar",
  authorize("svo:gerenciar"),
  controller.reject,
);
router.patch(
  "/atendimentos/:id/cancelar",
  authorize("svo:gerenciar"),
  controller.cancel,
);
router.get("/atendimentos/:id", authorize("svo:ler"), controller.get);
router.get(
  "/atendimentos/:id/documentos/:tipo",
  authorize("svo:ler"),
  controller.getDocument,
);
export default router;

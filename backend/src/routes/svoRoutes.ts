import { Router } from "express";
import { authorize } from "../middleware/authorization";
import controller from "../controller/svoController";

const router = Router();
router.post("/atendimentos", authorize("svo:registrar"), controller.create);
router.get("/atendimentos", authorize("svo:ler"), controller.list);
router.get("/recursos", authorize("viagens:gerenciar"), controller.resources);
router.patch(
  "/atendimentos/:id/aprovar",
  authorize("viagens:gerenciar"),
  controller.approve,
);
router.patch(
  "/atendimentos/:id/recusar",
  authorize("viagens:gerenciar"),
  controller.reject,
);
router.patch(
  "/atendimentos/:id/cancelar",
  authorize("viagens:gerenciar"),
  controller.cancel,
);
router.get("/atendimentos/:id", authorize("svo:ler"), controller.get);
router.get(
  "/atendimentos/:id/documentos/:tipo",
  authorize("svo:ler"),
  controller.getDocument,
);
export default router;

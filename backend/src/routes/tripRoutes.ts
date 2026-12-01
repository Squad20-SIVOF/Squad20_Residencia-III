import { Router } from "express";
import controller from "../controller/tripController";

const router = Router();
router.post("/rotas/enderecos", controller.searchAddresses);
// O serviço valida permissão e escopo próprio; o app exige autenticação.
router.post("/rotas/planejar", controller.planRoute);
router.get("/acompanhamento", controller.listMonitoring);
router.get("/historico", controller.weeklyHistory);
router.patch("/:id/status", controller.transition);
export default router;

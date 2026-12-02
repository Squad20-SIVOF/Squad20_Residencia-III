import { Router } from "express";
import { authorize } from "../middleware/authorization";
import controller from "../controller/reportController";

const router = Router();
router.get("/viagens", authorize("viagens:gerenciar"), controller.trips);
router.get(
  "/manutencoes",
  authorize("manutencoes:ler"),
  controller.maintenance,
);
router.get("/combustivel", authorize("abastecimentos:ler"), controller.fuel);
router.get("/motoristas", authorize("motoristas:ler"), controller.drivers);
router.get(
  "/vistorias",
  authorize("veiculos:gerenciar"),
  controller.inspections,
);
export default router;

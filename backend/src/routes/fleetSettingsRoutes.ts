import { Router } from "express";
import { authorize } from "../middleware/authorization";
import controller from "../controller/fleetSettingsController";

const router = Router();
router.get("/", authorize("viagens:gerenciar"), controller.get);
router.put("/", authorize("viagens:gerenciar"), controller.update);
export default router;

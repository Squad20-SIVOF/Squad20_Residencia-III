import "./config/env";
import express from "express";
import authRoutes from "./auth/routes";
import usersRoutes from "./auth/users";
import { authenticate } from "./auth/session";
import cors from "cors";
import { createCorsOptions } from "./config/cors";
import { vehicleRoutes } from "./routes/vehicleRoutes";
import { driverRoutes } from "./routes/driverRoutes";
import maintanceRoutes from "./routes/maintanceRoutes";
import notifRoutes from "./routes/notifRoutes";
import profileRoutes from "./routes/profileRoutes";
import userProfileRoutes from "./routes/userProfileRoutes";
import alertRoutes from "./routes/alertRoutes";
import driverInspectionRoutes from "./routes/driverInspectionRoutes";
import fuelRoutes from "./routes/fuelRoutes";
import fuelCardRoutes from "./routes/fuelCardRoutes";
import driverFuelRoutes from "./routes/driverFuelRoutes";
import requestRoutes from "./routes/requestRoutes";
import svoRoutes from "./routes/svoRoutes";
import svoPublicRoutes from "./routes/svoPublicRoutes";
import deathRoutes from "./routes/deathRoutes";
import driverTripRoutes from "./routes/driverTripRoutes";
import tripRoutes from "./routes/tripRoutes";
import deathController from "./controller/deathController";
import { authorize } from "./middleware/authorization";
import fornecedorRoutes from "./routes/fornecedorRoutes";
import multaRoutes from "./routes/multaRoutes";
import reportRoutes from "./routes/reportRoutes";
import fleetSettingsRoutes from "./routes/fleetSettingsRoutes";

export const app = express();

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(cors(createCorsOptions()));

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/auth", authRoutes);
app.use("/public/svo", svoPublicRoutes);

app.use("/vehicles", authenticate, vehicleRoutes);
app.use("/fornecedores", authenticate, fornecedorRoutes);
app.use("/multas", authenticate, multaRoutes);
app.use("/relatorios", authenticate, reportRoutes);
app.use("/configuracoes/frota", authenticate, fleetSettingsRoutes);
app.use("/drivers", authenticate, driverRoutes);
app.use("/maintance", authenticate, maintanceRoutes);
app.use("/notification", authenticate, notifRoutes);
app.use("/perfis", authenticate, profileRoutes);
app.use("/usuarios", authenticate, usersRoutes, userProfileRoutes);
app.use("/alerts", authenticate, alertRoutes);
app.use("/motorista", authenticate, driverTripRoutes);
app.use("/motorista/vistorias", authenticate, driverInspectionRoutes);
app.use("/motorista/abastecimentos", authenticate, driverFuelRoutes);
app.use("/abastecimentos/cartoes", authenticate, fuelCardRoutes);
app.use("/abastecimentos", authenticate, fuelRoutes);
app.use("/solicitacoes", authenticate, requestRoutes);
app.use("/svo", authenticate, svoRoutes);
app.use("/obitos", authenticate, deathRoutes);
app.use("/viagens", authenticate, tripRoutes);
app.get(
  "/viagens/:id/obitos",
  authenticate,
  authorize("obitos:ler"),
  deathController.listByTrip,
);

export default app;

// npm cache clean --force

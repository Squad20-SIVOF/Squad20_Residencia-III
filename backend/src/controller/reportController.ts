import type { AuthenticatedRequest } from "../auth/session";
import service from "../service/reportService";
import { createHandler } from "../utils/controllerUtils";
import type { ReportKind } from "../models/reportModel";

const handleReport = createHandler("Não foi possível gerar o relatório", {
  noStore: true,
});
const forKind = (kind: ReportKind) =>
  handleReport((req: AuthenticatedRequest) => service.list(kind, req.query));
export default {
  trips: forKind("viagens"),
  maintenance: forKind("manutencoes"),
  fuel: forKind("combustivel"),
  drivers: forKind("motoristas"),
  inspections: forKind("vistorias"),
};

import vehicleModel from "../../models/vehicleModel";
import driverSessionVehicleModel from "../../models/driverSessionVehicleModel";
import vehicleSchema, {
  vehicleAvailabilityQuerySchema,
  vehicleIdSchema,
} from "../../middleware/validations/schemas/vehicleSchema";
import { checkVehicleAvailability } from "./vehicleAvailability";

const success = (message: unknown, status = 200) => ({
  type: "success",
  message,
  status,
});
const error = (message: string, status: number) => ({
  type: "error",
  message,
  status,
});
const invalidId = (id: string) => !vehicleIdSchema.safeParse(id).success;
const notFound = () => error("Vehicle not found", 404);

const handleDuplicateKeyError = (cause: unknown) => {
  const dbError = cause as { code?: string; constraint?: string };
  if (
    dbError?.code === "23503" &&
    dbError.constraint === "veiculos_fornecedor_id_fkey"
  )
    return error("Fornecedor inexistente", 409);
  if (
    dbError?.code === "23514" &&
    ["motoristas_veiculos_frota", "veiculos_exclusivo_svo_frota"].includes(
      dbError.constraint ?? "",
    )
  )
    return error(
      "Frota incompatível com a exclusividade SVO ou com motoristas vinculados. Revise os vínculos antes de alterar.",
      409,
    );
  if (dbError?.code !== "23505") throw cause;
  if (dbError.constraint === "veiculos_placa_key")
    return error("Placa já cadastrada", 409);
  throw cause;
};

const getAllVehicles = async () =>
  success(
    (await vehicleModel.getAllVehicles()).map((vehicle) =>
      checkVehicleAvailability(vehicle),
    ),
  );

const getActiveQrLinks = async () =>
  success(await driverSessionVehicleModel.listActive());

const getAvailableForPeriod = async (query: unknown) => {
  const validation = vehicleAvailabilityQuerySchema.safeParse(query);
  if (!validation.success)
    return error(
      validation.error.issues[0]?.message ?? "Período inválido",
      400,
    );
  if (new Date(validation.data.saida).getTime() <= Date.now())
    return error(
      "A saída deve estar no futuro para consultar disponibilidade",
      400,
    );
  return success(
    (
      await vehicleModel.getAvailableForPeriod(
        validation.data.saida,
        validation.data.retorno,
        validation.data.passageiros,
      )
    ).map(checkVehicleAvailability),
  );
};

const getVehicleById = async (id: string) => {
  if (invalidId(id)) return error("Invalid vehicle ID", 400);
  const vehicle = await vehicleModel.getVehicleById(id, true);
  return vehicle ? success(checkVehicleAvailability(vehicle)) : notFound();
};

const getVehicleTrips = async (id: string) => {
  if (invalidId(id)) return error("ID de veículo inválido", 400);
  if (!(await vehicleModel.getVehicleById(id))) return notFound();
  return success(await vehicleModel.getVehicleTrips(id));
};

const getLastNotifKM = async (id: string) => {
  if (invalidId(id)) return error("Invalid vehicle ID", 400);
  const vehicle = await vehicleModel.getVehicleById(id);
  return vehicle ? success(checkVehicleAvailability(vehicle)) : notFound();
};

const createVehicle = async (body: unknown) => {
  const validation = vehicleSchema.safeParse(body);
  if (!validation.success) return error(validation.error.message, 400);
  try {
    const createdVehicle = await vehicleModel.createVehicle(validation.data);
    return success(checkVehicleAvailability(createdVehicle), 201);
  } catch (cause) {
    return handleDuplicateKeyError(cause);
  }
};

const updateVehicle = async (id: string, body: unknown) => {
  if (invalidId(id)) return error("Invalid vehicle ID", 400);
  const validation = vehicleSchema.safeParse(body);
  if (validation.error) return error(validation.error.message, 400);
  try {
    const vehicle = await vehicleModel.updateVehicle(id, validation.data);
    return vehicle ? success(checkVehicleAvailability(vehicle)) : notFound();
  } catch (cause) {
    return handleDuplicateKeyError(cause);
  }
};

const deleteVehicle = async (id: string) => {
  if (invalidId(id)) return error("Invalid vehicle ID", 400);
  return (await vehicleModel.deleteVehicle(id))
    ? success("Vehicle deleted successfully")
    : notFound();
};

export = {
  getAllVehicles,
  getActiveQrLinks,
  getAvailableForPeriod,
  getVehicleTrips,
  getVehicleById,
  getLastNotifKM,
  createVehicle,
  updateVehicle,
  deleteVehicle,
};

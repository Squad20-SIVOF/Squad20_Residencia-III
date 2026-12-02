import { fleetSettingsSchema } from "../middleware/validations/schemas/fleetSettingsSchema";
import settingsModel from "../models/fleetSettingsModel";
import { DomainError } from "../utils/serviceUtils";

const get = () => settingsModel.get();

const update = async (body: unknown, userId?: string) => {
  if (!userId) throw new DomainError(401, "Autenticação necessária");
  const validation = fleetSettingsSchema.safeParse(body);
  if (!validation.success)
    throw new DomainError(
      400,
      validation.error.issues[0]?.message ?? "Configurações inválidas",
    );
  return settingsModel.update(validation.data, userId);
};

export default { get, update };

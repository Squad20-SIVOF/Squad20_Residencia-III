import { userIdSchema } from "../../auth/identity";
import model from "../../models/tripModel";
import { DomainError, execute } from "../../utils/serviceUtils";

const identity = (userId?: string) => {
  if (!userIdSchema.safeParse(userId).success)
    throw new DomainError(401, "Autenticação necessária");
  return userId as string;
};

const listMonitoring = (userId?: string) =>
  execute(() => model.listMonitoring(identity(userId)));

const weeklyHistory = (userId?: string, rawDays?: unknown) =>
  execute(() => {
    const days = Number(rawDays ?? 7);
    if (!Number.isInteger(days) || days < 1 || days > 31)
      throw new DomainError(400, "O período deve estar entre 1 e 31 dias");
    return model.weeklyHistory(identity(userId), days);
  });

export default { listMonitoring, weeklyHistory };

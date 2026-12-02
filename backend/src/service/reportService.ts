import { z } from "zod";
import model, { type ReportKind } from "../models/reportModel";
import { DomainError, execute, parse } from "../utils/serviceUtils";

const dateSchema = z.iso.date();
const filterSchema = z.object({
  data_inicio: dateSchema,
  data_fim: dateSchema,
  veiculo_id: z.string().uuid().optional(),
});
const list = (kind: ReportKind, query: unknown) =>
  execute(async () => {
    const filters = parse(filterSchema, query);
    if (filters.data_inicio > filters.data_fim)
      throw new DomainError(
        400,
        "A data inicial deve ser anterior à data final",
      );
    return model.list(kind, filters);
  });
export default { list };

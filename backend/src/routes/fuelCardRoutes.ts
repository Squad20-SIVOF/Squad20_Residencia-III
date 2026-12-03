import { Router } from "express";
import { z } from "zod";
import { authorize } from "../middleware/authorization";
import { createHandler, idFrom } from "../utils/controllerUtils";
import { execute, parse } from "../utils/serviceUtils";
import model from "../models/fuelCardModel";

const input = z.strictObject({
  numero_cartao: z.string().trim().min(1).max(50),
  limite_mensal: z.number().positive().max(9999999999.99).multipleOf(0.01),
  veiculo_ids: z
    .array(z.uuid().transform((id) => id.toLowerCase()))
    .min(1)
    .transform((ids) => [...new Set(ids)]),
});
const router = Router();
const handle = createHandler(
  "Não foi possível concluir a operação do cartão de abastecimento",
);
router.use(authorize("abastecimentos:gerenciar"));
router.get(
  "/",
  handle(() => execute(model.list)),
);
router.post(
  "/",
  handle((req) => execute(() => model.save(parse(input, req.body)), 201)),
);
router.put(
  "/:id",
  handle((req) =>
    execute(() =>
      model.save(parse(input, req.body), parse(z.uuid(), idFrom(req))),
    ),
  ),
);
export default router;

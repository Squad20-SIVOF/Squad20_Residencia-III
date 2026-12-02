import { z } from "zod";

export const routePlanSchema = z
  .object({
    origem: z.string().trim().min(3).max(300),
    destino: z.string().trim().min(3).max(300),
  })
  .strict();

export type RoutePlanInput = z.infer<typeof routePlanSchema>;

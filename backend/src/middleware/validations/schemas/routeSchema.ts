import { z } from "zod";

export const routePlanSchema = z
  .object({
    origem: z.string().trim().min(3).max(300),
    destino: z.string().trim().min(3).max(300),
    origemCoordenada: z
      .object({
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
      })
      .strict()
      .optional(),
    destinoCoordenada: z
      .object({
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
      })
      .strict()
      .optional(),
  })
  .strict();

export type RoutePlanInput = z.infer<typeof routePlanSchema>;

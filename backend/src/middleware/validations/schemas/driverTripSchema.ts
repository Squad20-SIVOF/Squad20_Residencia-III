import { z } from "zod";
import { verifiedPhotoSchema } from "./contactSchema";

export const driverTripQuerySchema = z
  .object({
    pagina: z.coerce.number().int().min(1).max(1000000).default(1),
    limite: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
const realCaptureSchema = z
  .object({
    km: z.number().int().min(0).max(2147483647),
    foto: verifiedPhotoSchema,
  })
  .strict();
export const driverTripCaptureSchema = z.union([
  realCaptureSchema,
  z
    .object({
      km: z.number().int().min(0).max(2147483647),
      sem_foto: z.literal(true),
    })
    .strict(),
  z
    .object({
      km: z.number().int().min(0).max(2147483647),
      simulada: z.literal(true),
    })
    .strict(),
]);
export const driverTripLocationSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    precisao_m: z.number().min(0).max(10000),
    medido_em: z.iso.datetime({ offset: true }),
  })
  .strict();
export type DriverTripQuery = z.infer<typeof driverTripQuerySchema>;
export type DriverTripCapture = z.infer<typeof driverTripCaptureSchema>;
export type DriverTripLocation = z.infer<typeof driverTripLocationSchema>;

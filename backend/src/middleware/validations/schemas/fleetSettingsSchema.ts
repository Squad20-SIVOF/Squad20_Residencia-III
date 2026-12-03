import { z } from "zod";

const maintenanceSchema = z
  .object({
    intervalKm: z.number().int().min(1).max(100000),
    warningKm: z.number().int().min(0).max(99999),
  })
  .strict()
  .refine((value) => value.warningKm < value.intervalKm, {
    message: "O aviso deve ocorrer antes do intervalo de manutenção",
    path: ["warningKm"],
  });

const routeSharingSchema = z
  .object({
    enabled: z.boolean(),
    manualValidation: z.boolean(),
    maxPickupDistanceKm: z.number().int().min(1).max(100),
    maxDepartureGapMinutes: z.number().int().min(0).max(240),
    maxDetourPercent: z.number().int().min(0).max(100),
    maxExtraMinutes: z.number().int().min(0).max(240),
    minSavingsPercent: z.number().int().min(0).max(80),
  })
  .strict();

export const fleetSettingsSchema = z
  .object({
    maintenance: maintenanceSchema,
    routeSharing: routeSharingSchema,
  })
  .strict();

export type FleetSettings = z.infer<typeof fleetSettingsSchema>;

import { pool } from "../db";
import { alertIntervals } from "../config/emailAlerts";
import {
  fleetSettingsSchema,
  type FleetSettings,
} from "../middleware/validations/schemas/fleetSettingsSchema";

const defaultSettings = (): FleetSettings => {
  const { interval, warning } = alertIntervals();
  return {
    maintenance: { intervalKm: interval, warningKm: warning },
    routeSharing: {
      enabled: true,
      manualValidation: false,
      maxPickupDistanceKm: 5,
      maxDepartureGapMinutes: 30,
      maxDetourPercent: 25,
      maxExtraMinutes: 30,
      minSavingsPercent: 5,
    },
  };
};

const get = async (): Promise<FleetSettings> => {
  const { rows } = await pool.query(
    "SELECT configuracoes FROM configuracoes_frota WHERE id=1",
  );
  const fallback = defaultSettings();
  if (!rows[0]?.configuracoes) return fallback;
  const result = fleetSettingsSchema.safeParse({
    ...fallback,
    ...rows[0].configuracoes,
    maintenance: {
      ...fallback.maintenance,
      ...rows[0].configuracoes.maintenance,
    },
    routeSharing: {
      ...fallback.routeSharing,
      ...rows[0].configuracoes.routeSharing,
    },
  });
  return result.success ? result.data : fallback;
};

const update = async (
  settings: FleetSettings,
  userId: string,
): Promise<FleetSettings> => {
  const { rows } = await pool.query(
    `INSERT INTO configuracoes_frota(id,configuracoes,atualizado_por,atualizado_em)
     VALUES(1,$1::jsonb,$2,NOW())
     ON CONFLICT(id) DO UPDATE SET configuracoes=EXCLUDED.configuracoes,
       atualizado_por=EXCLUDED.atualizado_por, atualizado_em=NOW()
     RETURNING configuracoes`,
    [JSON.stringify(settings), userId],
  );
  return fleetSettingsSchema.parse(rows[0].configuracoes);
};

export default { get, update, defaultSettings };

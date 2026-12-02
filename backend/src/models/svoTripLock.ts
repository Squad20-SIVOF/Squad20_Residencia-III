import type { PoolClient } from "pg";

export const lockSvoAttendance = (client: PoolClient, id: string) =>
  client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 8194))", [
    id,
  ]);

export const lockSvoAttendanceForTrip = async (
  client: PoolClient,
  tripId: string,
) => {
  // O cancelamento pelo atendimento e o motorista devem bloquear o SVO
  // antes de bloquear a viagem, inclusive na captura do painel.
  const { rows } = await client.query<{ atendimento_svo_id: string | null }>(
    "SELECT atendimento_svo_id FROM viagens WHERE id=$1",
    [tripId],
  );
  if (rows[0]?.atendimento_svo_id)
    await lockSvoAttendance(client, rows[0].atendimento_svo_id);
};

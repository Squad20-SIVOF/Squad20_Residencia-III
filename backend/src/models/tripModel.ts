import type { PoolClient } from "pg";
import { TRIP_EVENTS, validateTransition } from "../domain/tripStatus";
import type { TripTransition } from "../middleware/validations/schemas/tripSchema";
import { DomainError } from "../utils/serviceUtils";
import { transaction } from "../utils/transaction";
import { authorizeTripActor } from "./tripAuthorization";
import { appendEvent } from "./outboxModel";
import { lockSvoAttendanceForTrip } from "./svoTripLock";
import profiles from "./profileModel";

export type TripScope = { userId: string; manager: boolean; ownOnly?: boolean };
type TripRow = {
  id: string;
  atendimento_svo_id: string | null;
  status: string;
  data_inicio: Date | null;
  data_fim: Date | null;
  atualizado_em: Date;
};

// Também é usada pelo cancelamento de solicitação, dentro da transação dele.
export const transitionInTransaction = async (
  client: PoolClient,
  id: string,
  input: TripTransition,
  scope: TripScope,
  options: { allowSvoCancellation?: boolean } = {},
) => {
  // O escopo calculado antes de BEGIN não autoriza a gravação.
  const actor = await authorizeTripActor(
    client,
    scope.userId,
    scope.ownOnly,
    options.allowSvoCancellation,
  );
  await lockSvoAttendanceForTrip(client, id);
  const trip = (
    await client.query<TripRow>(
      `SELECT v.id, v.atendimento_svo_id, v.status, v.data_inicio, v.data_fim, v.atualizado_em
       FROM viagens v
       WHERE v.id = $1 AND ($2::boolean OR ($4::boolean AND v.atendimento_svo_id IS NOT NULL) OR EXISTS (
         SELECT 1 FROM usuarios u JOIN motoristas m ON m.id = u.motorista_id
         WHERE u.id = $3 AND u.ativo AND u.deletado_em IS NULL
         AND m.ativo AND m.deletado_em IS NULL AND m.id = v.motorista_id
       )) FOR UPDATE OF v`,
      [id, actor.manager, actor.userId, actor.svoManager],
    )
  ).rows[0];
  if (!trip) throw new DomainError(404, "Viagem não encontrada");
  if (actor.svoManager && !actor.manager && input.status !== "Cancelada")
    throw new DomainError(403, "Atendente SVO só pode cancelar viagens SVO");
  if (
    !actor.manager &&
    !(actor.svoManager && trip.atendimento_svo_id) &&
    input.status === "Cancelada"
  )
    throw new DomainError(403, "Somente um gestor pode cancelar a viagem");
  if (!validateTransition(trip.status, input.status, !!trip.atendimento_svo_id))
    return trip;
  if (input.status === "Cancelada" && !input.motivo?.trim())
    throw new DomainError(400, "Informe o motivo do cancelamento");

  const updated = (
    await client.query<TripRow>(
      `UPDATE viagens SET status = $2::varchar, atualizado_em = NOW(),
       data_inicio = CASE WHEN $2::varchar = 'Em deslocamento' THEN COALESCE(data_inicio, NOW()) ELSE data_inicio END,
       data_fim = CASE WHEN $2::varchar = 'Finalizada' THEN NOW() ELSE data_fim END
       WHERE id = $1 RETURNING id, status, data_inicio, data_fim, atualizado_em`,
      [id, input.status],
    )
  ).rows[0];
  if (input.status === "Finalizada" || input.status === "Cancelada")
    await client.query("DELETE FROM viagens_localizacoes WHERE viagem_id=$1", [
      id,
    ]);
  await client.query(
    `INSERT INTO historico_status_viagem
     (viagem_id, status_anterior, status_novo, usuario_id, motivo)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, trip.status, input.status, scope.userId, input.motivo ?? null],
  );
  if (input.status === "Cancelada" && !trip.atendimento_svo_id) {
    const groupedRequests = await client.query<{
      id: string;
      status: string;
    }>(
      `SELECT s.id,s.status FROM viagem_solicitacoes vs
       JOIN solicitacoes s ON s.id=vs.solicitacao_id
       WHERE vs.viagem_id=$1 ORDER BY s.id FOR UPDATE OF s`,
      [id],
    );
    if (groupedRequests.rows.length > 1) {
      const requestIds = groupedRequests.rows.map((request) => request.id);
      await client.query(
        `UPDATE solicitacoes SET status='Cancelada',motivo_cancelamento=$2,atualizado_em=NOW()
         WHERE id=ANY($1::uuid[])`,
        [requestIds, input.motivo ?? null],
      );
      for (const request of groupedRequests.rows) {
        await client.query(
          `INSERT INTO historico_status_solicitacao
           (solicitacao_id,status_anterior,status_novo,usuario_id,motivo)
           VALUES($1,$2,'Cancelada',$3,$4)`,
          [request.id, request.status, scope.userId, input.motivo ?? null],
        );
      }
      await client.query(
        `INSERT INTO notificacoes(usuario_id,tipo_alerta,mensagem,lida)
         SELECT solicitante_id,'sistema',
           'Sua solicitação #' || id || ' foi cancelada junto com a viagem compartilhada. Motivo: ' || COALESCE($2, 'viagem replanejada.'),
           FALSE
         FROM solicitacoes WHERE id=ANY($1::uuid[]) AND solicitante_id IS NOT NULL`,
        [requestIds, input.motivo ?? null],
      );
      await appendEvent(
        client,
        "Viagem",
        id,
        "SolicitacoesCompartilhadasCanceladas",
        {
          viagem_id: id,
          solicitacao_ids: requestIds,
          usuario_id: scope.userId,
          motivo: input.motivo ?? null,
        },
      );
    }
  }
  if (trip.atendimento_svo_id) {
    await client.query("UPDATE atendimentos_svo SET status=$2 WHERE id=$1", [
      trip.atendimento_svo_id,
      input.status,
    ]);
    await client.query(
      `INSERT INTO historico_status_atendimento_svo
       (atendimento_id,status_anterior,status_novo,usuario_id,motivo)
       VALUES ($1,$2,$3,$4,$5)`,
      [
        trip.atendimento_svo_id,
        trip.status,
        input.status,
        scope.userId,
        input.motivo ?? null,
      ],
    );
    await appendEvent(
      client,
      "AtendimentoSVO",
      trip.atendimento_svo_id,
      "StatusAtendimentoSVOAlterado",
      {
        atendimento_svo_id: trip.atendimento_svo_id,
        viagem_id: id,
        usuario_id: scope.userId,
        status_anterior: trip.status,
        status_novo: input.status,
        motivo: input.motivo ?? null,
      },
    );
  }
  // Agendada é somente o estado inicial: nunca é destino de uma transição.
  const event = TRIP_EVENTS[input.status as keyof typeof TRIP_EVENTS];
  await appendEvent(client, "Viagem", id, event, {
    viagem_id: id,
    usuario_id: scope.userId,
    status_anterior: trip.status,
    status_novo: input.status,
    motivo: input.motivo ?? null,
    ocorrido_em: updated.atualizado_em,
  });
  return updated;
};

const transition = (id: string, input: TripTransition, scope: TripScope) =>
  transaction((client) => transitionInTransaction(client, id, input, scope));

const listMonitoring = async (userId: string) =>
  transaction(async (client) => {
    const permissions = await profiles.permissions(userId, client);
    if (permissions === null)
      throw new DomainError(401, "Usuário inativo ou inexistente");
    const managesTrips = permissions.includes("viagens:gerenciar");
    const svoAccess =
      permissions.includes("viagens:acompanhar-svo") ||
      (managesTrips && permissions.includes("svo:ler"));
    const seesAllTrips =
      managesTrips &&
      (
        await client.query<{ permitido: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM usuarios_perfis up
             JOIN perfis p ON p.id = up.perfil_id
             WHERE up.usuario_id = $1 AND p.codigo IN ('gestor_frota', 'administrador')
           ) AS permitido`,
          [userId],
        )
      ).rows[0]?.permitido === true;
    if (!seesAllTrips && !svoAccess)
      throw new DomainError(403, "Sem permissão para acompanhar viagens");
    const { rows } = await client.query(
      `SELECT v.id, v.status, v.criado_em, v.atualizado_em,
        c.placa, c.modelo, m.nome AS motorista_nome,
        COALESCE(vr.paradas->0->>'endereco',s.origem,a.endereco_ocorrencia) AS origem,
        COALESCE(vr.paradas->-1->>'endereco',s.destino,'Não definido') AS destino,
        COALESCE(s.categoria, CASE WHEN a.id IS NOT NULL THEN 'SVO' END) AS categoria,
        COALESCE(s.flag_urgencia, a.prioridade IN ('Urgente','Alta')) AS flag_urgencia,
        COALESCE(s.data_necessidade, a.criado_em) AS data_necessidade,
        COALESCE(u.nome, a.solicitante_nome) AS solicitante_nome,
        COALESCE(request_sector.nome, s.setor_nome_legado, user_sector.nome,
          CASE WHEN a.id IS NOT NULL THEN 'SVO' END) AS setor_nome,
        COALESCE(vr.geometria,r.geometria) AS geometria,
        COALESCE(vr.distancia_m,r.distancia_m) AS distancia_m,
        COALESCE(vr.duracao_s,r.duracao_s) AS duracao_s,
        COALESCE(vr.paradas,'[]'::jsonb) AS paradas,
        CASE WHEN gps.viagem_id IS NOT NULL THEN jsonb_build_object(
          'latitude', gps.latitude, 'longitude', gps.longitude,
          'precisao_m', gps.precisao_m, 'medido_em', gps.medido_em
        ) END AS localizacao
       FROM viagens v
       JOIN veiculos c ON c.id = v.veiculo_id AND c.deletado_em IS NULL
       LEFT JOIN motoristas m ON m.id = v.motorista_id AND m.deletado_em IS NULL
       LEFT JOIN solicitacoes s ON s.id = v.solicitacao_id
       LEFT JOIN atendimentos_svo a ON a.id = v.atendimento_svo_id
       LEFT JOIN usuarios u ON u.id = s.solicitante_id
       LEFT JOIN setores request_sector ON request_sector.id = s.setor_id
       LEFT JOIN setores user_sector ON user_sector.id = u.setor_id
       LEFT JOIN solicitacao_rotas r ON r.solicitacao_id = s.id
       LEFT JOIN viagens_rotas vr ON vr.viagem_id = v.id
       LEFT JOIN viagens_localizacoes gps ON gps.viagem_id = v.id
         AND v.status IN ('Em deslocamento', 'Em andamento')
       WHERE v.status IN ('Agendada', 'Em deslocamento', 'Em andamento')
         AND ($1::boolean OR v.atendimento_svo_id IS NOT NULL
           OR LOWER(COALESCE(s.categoria, '')) = 'svo'
           OR c.frota = 'SVO' OR COALESCE(c.exclusivo_svo, FALSE))
       ORDER BY CASE v.status WHEN 'Em andamento' THEN 0 WHEN 'Em deslocamento' THEN 1 ELSE 2 END,
         COALESCE(s.data_necessidade, v.criado_em) ASC, v.id`,
      [seesAllTrips],
    );
    return rows;
  });

const weeklyHistory = async (userId: string, days = 7) =>
  transaction(async (client) => {
    const scope = await authorizeTripActor(client, userId);
    if (!scope.manager)
      throw new DomainError(403, "Somente gestores podem consultar o painel");
    const { rows } = await client.query(
      `WITH calendar AS (
         SELECT generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, '1 day')::date AS dia
       ), completed AS (
         SELECT data_fim::date AS dia, COUNT(*)::int AS total
         FROM viagens WHERE status = 'Finalizada' AND data_fim >= CURRENT_DATE - ($1::int - 1)
         GROUP BY data_fim::date
       )
       SELECT to_char(c.dia, 'YYYY-MM-DD') AS data, COALESCE(x.total, 0)::int AS viagens
       FROM calendar c LEFT JOIN completed x ON x.dia = c.dia ORDER BY c.dia`,
      [days],
    );
    const previous = await client.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM viagens
       WHERE status = 'Finalizada' AND data_fim >= CURRENT_DATE - ($1::int * 2 - 1)
         AND data_fim < CURRENT_DATE - ($1::int - 1)`,
      [days],
    );
    return { dias: rows, semana_anterior: previous.rows[0]?.total ?? 0 };
  });
export default { transition, listMonitoring, weeklyHistory };

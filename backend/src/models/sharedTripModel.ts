import type { PoolClient } from "pg";
import { transaction } from "../utils/transaction";
import { DomainError } from "../utils/serviceUtils";
import profiles from "./profileModel";
import { authorizeTripActor } from "./tripAuthorization";
import { appendEvent } from "./outboxModel";

type SharedTripInput = {
  requestIds: string[];
  vehicleId: string;
  driverId: string;
  departureAt: Date;
  returnAt: Date;
  passengers: number;
  distanceMeters: number;
  durationSeconds: number;
  provider: string;
  geometry: unknown;
  stops: unknown[];
};

const history = (client: PoolClient, requestId: string, userId: string) =>
  client.query(
    `INSERT INTO historico_status_solicitacao
     (solicitacao_id,status_anterior,status_novo,usuario_id)
     VALUES($1,'Pendente','Agendada',$2)`,
    [requestId, userId],
  );

const create = (input: SharedTripInput, userId: string) =>
  transaction(async (client) => {
    const actor = await authorizeTripActor(client, userId);
    if (
      !actor.manager ||
      !(await profiles.permissions(userId, client))?.includes(
        "solicitacoes:gerenciar",
      )
    )
      throw new DomainError(403, "Sem permissão para agrupar solicitações");
    const requestIds = [...new Set(input.requestIds)].sort();
    if (requestIds.length !== 2)
      throw new DomainError(
        400,
        "Uma viagem compartilhada precisa de duas solicitações",
      );
    const requests = await client.query<{
      id: string;
      categoria: string;
      status: string;
      numero_passageiros: number;
      data_necessidade: Date;
      data_retorno_prevista: Date | null;
    }>(
      `SELECT id,categoria,status,numero_passageiros,data_necessidade,data_retorno_prevista
       FROM solicitacoes WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
      [requestIds],
    );
    if (
      requests.rows.length !== 2 ||
      requests.rows.some(
        (row) =>
          row.status !== "Pendente" || row.categoria.toLowerCase() === "svo",
      )
    )
      throw new DomainError(
        409,
        "As duas solicitações precisam estar pendentes e não podem ser SVO",
      );
    const passengers = requests.rows.reduce(
      (total, row) => total + Number(row.numero_passageiros ?? 0),
      0,
    );
    if (passengers !== input.passengers)
      throw new DomainError(
        409,
        "A quantidade de passageiros mudou; atualize as sugestões",
      );
    const departureAt = new Date(
      Math.min(
        ...requests.rows.map((row) => new Date(row.data_necessidade).getTime()),
      ),
    );
    const returnAt = new Date(
      Math.max(
        ...requests.rows.map((row) =>
          new Date(row.data_retorno_prevista ?? 0).getTime(),
        ),
      ),
    );
    if (
      departureAt.getTime() !== input.departureAt.getTime() ||
      returnAt.getTime() !== input.returnAt.getTime()
    )
      throw new DomainError(
        409,
        "O período das solicitações mudou; atualize as sugestões",
      );

    const driver = (
      await client.query(
        `SELECT *, validade_cnh >= ($2::timestamptz AT TIME ZONE 'America/Fortaleza')::date AS cnh_valida
       FROM motoristas WHERE id=$1 AND ativo AND deletado_em IS NULL FOR UPDATE`,
        [input.driverId, returnAt],
      )
    ).rows[0];
    if (
      !driver ||
      !["ativo", "Disponível"].includes(driver.status) ||
      !driver.cnh_valida
    )
      throw new DomainError(
        409,
        "Motorista indisponível ou com CNH vencida no período",
      );
    const vehicle = (
      await client.query(
        "SELECT * FROM veiculos WHERE id=$1 AND ativo AND deletado_em IS NULL FOR UPDATE",
        [input.vehicleId],
      )
    ).rows[0];
    if (
      !vehicle ||
      !["ativo", "Disponível"].includes(vehicle.status) ||
      vehicle.frota === "SVO" ||
      vehicle.exclusivo_svo
    )
      throw new DomainError(409, "Veículo indisponível para compartilhamento");
    if (vehicle.capacidade_maxima < passengers)
      throw new DomainError(
        409,
        "A capacidade do veículo não comporta o grupo",
      );
    if (
      !driver.motorista_coringa &&
      (!driver.frota || driver.frota !== vehicle.frota)
    )
      throw new DomainError(
        409,
        "Motorista incompatível com a frota do veículo",
      );
    const conflict = await client.query(
      `SELECT id FROM viagens WHERE (veiculo_id=$1 OR motorista_id=$2)
       AND status NOT IN ('Cancelada','Finalizada')
       AND (saida_prevista IS NULL OR tstzrange(saida_prevista,retorno_previsto,'[)') &&
            tstzrange($3::timestamptz,$4::timestamptz,'[)')) LIMIT 1`,
      [input.vehicleId, input.driverId, departureAt, returnAt],
    );
    if (conflict.rows.length)
      throw new DomainError(
        409,
        "Motorista ou veículo já possui uma viagem nesse período",
      );

    const trip = (
      await client.query(
        `INSERT INTO viagens (solicitacao_id,veiculo_id,motorista_id,numero_passageiros,saida_prevista,retorno_previsto)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
        [
          requestIds[0],
          input.vehicleId,
          input.driverId,
          passengers,
          departureAt,
          returnAt,
        ],
      )
    ).rows[0];
    await client.query(
      "INSERT INTO viagem_solicitacoes(viagem_id,solicitacao_id) SELECT $1,UNNEST($2::uuid[])",
      [trip.id, requestIds],
    );
    await client.query(
      `INSERT INTO viagens_rotas(viagem_id,geometria,distancia_m,duracao_s,paradas,provedor)
       VALUES($1,$2::jsonb,$3,$4,$5::jsonb,$6)`,
      [
        trip.id,
        JSON.stringify(input.geometry),
        input.distanceMeters,
        input.durationSeconds,
        JSON.stringify(input.stops),
        input.provider,
      ],
    );
    await client.query(
      `UPDATE solicitacoes SET status='Agendada',atualizado_em=NOW()
       WHERE id=ANY($1::uuid[])`,
      [requestIds],
    );
    await client.query(
      `INSERT INTO notificacoes(usuario_id,tipo_alerta,mensagem,lida)
       SELECT solicitante_id,'sistema',
         'Sua solicitação foi agendada em uma viagem compartilhada com paradas adicionais.',FALSE
       FROM solicitacoes WHERE id=ANY($1::uuid[]) AND solicitante_id IS NOT NULL`,
      [requestIds],
    );
    for (const requestId of requestIds)
      await history(client, requestId, userId);
    await client.query(
      `INSERT INTO historico_status_viagem(viagem_id,status_anterior,status_novo,usuario_id)
       VALUES($1,NULL,'Agendada',$2)`,
      [trip.id, userId],
    );
    await appendEvent(
      client,
      "Viagem",
      trip.id,
      "ViagemCompartilhadaAgendada",
      {
        viagem_id: trip.id,
        solicitacao_ids: requestIds,
        veiculo_id: input.vehicleId,
        motorista_id: input.driverId,
        numero_passageiros: passengers,
        distancia_m: input.distanceMeters,
        duracao_s: input.durationSeconds,
        usuario_id: userId,
      },
    );
    return {
      viagem_id: trip.id,
      solicitacao_ids: requestIds,
      numero_passageiros: passengers,
    };
  });

export default { create };

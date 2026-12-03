import type { PoolClient } from "pg";
import profiles from "./profileModel";
import requests from "./requestModel";
import { authorizeTripActor } from "./tripAuthorization";
import { transaction } from "../utils/transaction";
import { DomainError } from "../utils/serviceUtils";
import { appendEvent } from "./outboxModel";
import type {
  RequestCreate,
  RequestApproval,
} from "../middleware/validations/schemas/requestSchema";

const history = (
  client: PoolClient,
  id: string,
  previous: string | null,
  status: string,
  userId: string,
  reason: string | null = null,
) =>
  client.query(
    `INSERT INTO historico_status_solicitacao
    (solicitacao_id, status_anterior, status_novo, usuario_id, motivo)
    VALUES ($1,$2,$3,$4,$5)`,
    [id, previous, status, userId, reason],
  );

const create = (input: RequestCreate, userId: string) =>
  transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock_shared(2034, 1)");
    const user = await client.query(
      "SELECT id FROM usuarios WHERE id=$1 AND ativo AND deletado_em IS NULL FOR SHARE",
      [userId],
    );
    if (!user.rows.length)
      throw new DomainError(401, "Usuário inativo ou inexistente");
    if (
      !(await profiles.permissions(userId, client))?.includes(
        "solicitacoes:criar",
      )
    )
      throw new DomainError(403, "Sem permissão para criar solicitações");
    const route = input.rota_id
      ? (
          await client.query<{
            id: string;
            distancia_m: number;
            duracao_s: number;
            provedor: string;
          }>(
            `SELECT id, distancia_m, duracao_s, provedor
             FROM solicitacao_rotas
             WHERE id = $1 AND solicitante_id = $2 AND solicitacao_id IS NULL
               AND expira_em > NOW() AND origem = $3 AND destino = $4
             FOR UPDATE`,
            [input.rota_id, userId, input.origem, input.destino],
          )
        ).rows[0]
      : undefined;
    if (input.rota_id && !route)
      throw new DomainError(
        409,
        "A rota expirou ou os endereços mudaram. Gere-a novamente.",
      );
    if (new Date(input.data_necessidade).getTime() < Date.now())
      throw new DomainError(
        400,
        "A data e o horário de saída não podem estar no passado",
      );
    if (
      input.data_retorno_prevista &&
      new Date(input.data_retorno_prevista).getTime() <=
        new Date(input.data_necessidade).getTime()
    )
      throw new DomainError(400, "O retorno deve ser posterior à saída");
    if (input.veiculo_preferencial_id) {
      if (!input.data_retorno_prevista)
        throw new DomainError(
          400,
          "Informe o retorno previsto para consultar a disponibilidade do veículo preferencial",
        );
      const vehicle = await client.query<{ capacidade_maxima: number }>(
        `SELECT capacidade_maxima FROM veiculos v
         WHERE v.id=$1 AND v.ativo AND v.deletado_em IS NULL
           AND v.status IN ('ativo', 'Disponível')
           AND v.frota IS DISTINCT FROM 'SVO'
           AND NOT COALESCE(v.exclusivo_svo, FALSE)
           AND NOT EXISTS (
             SELECT 1 FROM viagens t
             WHERE t.veiculo_id=v.id AND t.saida_prevista IS NOT NULL
               AND t.status NOT IN ('Cancelada', 'Finalizada')
               AND tstzrange(t.saida_prevista,t.retorno_previsto,'[)') &&
                   tstzrange($2::timestamptz,$3::timestamptz,'[)')
           )
         FOR SHARE OF v`,
        [
          input.veiculo_preferencial_id,
          input.data_necessidade,
          input.data_retorno_prevista,
        ],
      );
      if (!vehicle.rows.length)
        throw new DomainError(400, "Veículo preferencial indisponível");
      if (input.numero_passageiros > vehicle.rows[0]!.capacidade_maxima)
        throw new DomainError(
          400,
          `O veículo escolhido comporta até ${vehicle.rows[0]!.capacidade_maxima} passageiros`,
        );
    }
    const { rows } = await client.query(
      `INSERT INTO solicitacoes
    (solicitante_id,categoria,origem,destino,setor_id,data_necessidade,data_retorno_prevista,numero_passageiros,veiculo_preferencial_id,motivo,flag_urgencia)
    SELECT $1,'administrativa',$2,$3,$4,$5,$6,$7,$8,$9,$10
    WHERE EXISTS (SELECT 1 FROM setores WHERE id=$4)
      AND EXISTS (SELECT 1 FROM categorias_solicitacao WHERE codigo='administrativa' AND ativo)
    RETURNING *, (SELECT nome FROM setores WHERE id=solicitacoes.setor_id) AS setor_nome`,
      [
        userId,
        input.origem,
        input.destino,
        input.setor_id,
        input.data_necessidade,
        input.data_retorno_prevista ?? null,
        input.numero_passageiros,
        input.veiculo_preferencial_id ?? null,
        input.motivo,
        input.flag_urgencia,
      ],
    );
    if (!rows[0])
      throw new DomainError(400, "Selecione um setor cadastrado disponível");
    await history(client, rows[0].id, null, "Pendente", userId);
    if (route) {
      await client.query(
        `UPDATE solicitacao_rotas
         SET solicitacao_id = $2, consumida_em = NOW()
         WHERE id = $1`,
        [route.id, rows[0].id],
      );
      await appendEvent(client, "Rota", route.id, "RotaSolicitacaoPlanejada", {
        rota_id: route.id,
        solicitacao_id: rows[0].id,
        distancia_m: route.distancia_m,
        duracao_s: route.duracao_s,
        provedor: route.provedor,
      });
    }
    return rows[0];
  });

const manager = async (client: PoolClient, userId: string) => {
  const actor = await authorizeTripActor(client, userId);
  if (!actor.manager || !(await requests.isManager(userId, client)))
    throw new DomainError(
      403,
      "Sem permissão para decidir solicitações institucionais",
    );
};

const approve = (id: string, input: RequestApproval, userId: string) =>
  transaction(async (client) => {
    await manager(client, userId);
    const request = (
      await client.query("SELECT * FROM solicitacoes WHERE id=$1 FOR UPDATE", [
        id,
      ])
    ).rows[0];
    if (!request) throw new DomainError(404, "Solicitação não encontrada");
    if (request.status !== "Pendente")
      throw new DomainError(
        409,
        "Somente solicitações pendentes podem ser aprovadas",
      );
    const end = input.data_retorno_prevista ?? request.data_retorno_prevista;
    if (!end || new Date(end) <= new Date(request.data_necessidade))
      throw new DomainError(400, "Informe retorno previsto posterior à saída");
    if (request.categoria?.toLowerCase() === "svo")
      throw new DomainError(
        409,
        "Atendimentos SVO devem usar o fluxo de coleta",
      );
    // Mantém a ordem usada pelo SVO e pela captura do painel.
    const driver = (
      await client.query(
        `SELECT *, validade_cnh >= ($2::timestamptz AT TIME ZONE 'America/Fortaleza')::date AS cnh_valida
    FROM motoristas WHERE id=$1 AND ativo AND deletado_em IS NULL FOR UPDATE`,
        [input.motorista_id, end],
      )
    ).rows[0];
    if (
      !driver ||
      !["ativo", "Disponível"].includes(driver.status) ||
      !driver.cnh_valida
    )
      throw new DomainError(
        409,
        "Motorista indisponível ou CNH vencida no período",
      );
    const vehicle = (
      await client.query(
        "SELECT * FROM veiculos WHERE id=$1 AND ativo AND deletado_em IS NULL FOR UPDATE",
        [input.veiculo_id],
      )
    ).rows[0];
    if (
      !vehicle ||
      !["ativo", "Disponível"].includes(vehicle.status) ||
      vehicle.frota === "SVO" ||
      vehicle.exclusivo_svo
    )
      throw new DomainError(
        409,
        "Veículo indisponível para viagem institucional",
      );
    if (
      !driver.motorista_coringa &&
      (!driver.frota || driver.frota !== vehicle.frota)
    )
      throw new DomainError(
        409,
        "Motorista incompatível com a frota do veículo",
      );
    if (
      request.numero_passageiros != null &&
      request.numero_passageiros > vehicle.capacidade_maxima
    )
      throw new DomainError(409, "Capacidade de passageiros insuficiente");
    // Viagens legadas sem janela não têm previsão confiável: bloquear em vez de presumir disponibilidade.
    const legacy = await client.query(
      `SELECT id FROM viagens WHERE (veiculo_id=$1 OR motorista_id=$2)
    AND saida_prevista IS NULL AND status NOT IN ('Finalizada','Cancelada') LIMIT 1`,
      [input.veiculo_id, input.motorista_id],
    );
    if (legacy.rows.length)
      throw new DomainError(
        409,
        "Recurso possui viagem sem período previsto; concilie a viagem existente",
      );
    const trip = (
      await client.query(
        `INSERT INTO viagens
    (solicitacao_id,veiculo_id,motorista_id,qtd_passageiros_obitos,numero_passageiros,saida_prevista,retorno_previsto)
    VALUES ($1,$2,$3,0,$4,$5,$6) RETURNING *`,
        [
          id,
          input.veiculo_id,
          input.motorista_id,
          request.numero_passageiros ?? 0,
          request.data_necessidade,
          end,
        ],
      )
    ).rows[0];
    await client.query(
      "INSERT INTO viagem_solicitacoes(viagem_id,solicitacao_id) VALUES($1,$2) ON CONFLICT(solicitacao_id) DO NOTHING",
      [trip.id, id],
    );
    const updated = (
      await client.query(
        "UPDATE solicitacoes SET status='Agendada', data_retorno_prevista=$2, atualizado_em=NOW() WHERE id=$1 RETURNING *",
        [id, end],
      )
    ).rows[0];
    await history(client, id, request.status, "Agendada", userId);
    await client.query(
      "INSERT INTO historico_status_viagem (viagem_id,status_anterior,status_novo,usuario_id) VALUES ($1,NULL,'Agendada',$2)",
      [trip.id, userId],
    );
    await client.query(
      `INSERT INTO notificacoes(usuario_id,tipo_alerta,mensagem,lida)
       SELECT solicitante_id,'sistema',$2,FALSE
       FROM solicitacoes WHERE id=$1 AND solicitante_id IS NOT NULL`,
      [id, `Sua solicitação #${id} foi aprovada e uma viagem foi agendada.`],
    );
    return { ...updated, viagem: trip };
  });

const reject = (id: string, reason: string, userId: string) =>
  transaction(async (client) => {
    await manager(client, userId);
    const request = (
      await client.query(
        "SELECT status, categoria FROM solicitacoes WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!request) throw new DomainError(404, "Solicitação não encontrada");
    if (request.categoria?.toLowerCase() === "svo")
      throw new DomainError(404, "Solicitação não encontrada");
    if (request.status !== "Pendente")
      throw new DomainError(
        409,
        "Somente solicitações pendentes podem ser recusadas",
      );
    const { rows } = await client.query(
      "UPDATE solicitacoes SET status='Recusada', motivo_recusa=$2, atualizado_em=NOW() WHERE id=$1 RETURNING *",
      [id, reason],
    );
    await history(client, id, request.status, "Recusada", userId, reason);
    await client.query(
      `INSERT INTO notificacoes(usuario_id,tipo_alerta,mensagem,lida)
       SELECT solicitante_id,'sistema',$2,FALSE
       FROM solicitacoes WHERE id=$1 AND solicitante_id IS NOT NULL`,
      [id, `Sua solicitação #${id} foi recusada. Motivo: ${reason}`],
    );
    return rows[0];
  });

export default { create, approve, reject };

import { pool } from "../db";
import { DomainError } from "../utils/serviceUtils";
import { transaction } from "../utils/transaction";
import { authorizeTripActor } from "./tripAuthorization";
import { transitionInTransaction } from "./tripModel";
import profiles from "./profileModel";
import type { Pool, PoolClient } from "pg";
import type {
  RequestInput,
  RequestQuery,
} from "../middleware/validations/schemas/requestSchema";

export class RequestError extends DomainError {}
export type RequestScope = {
  userId: string;
  manager: boolean;
  sectorId?: string | null;
  hideSvo?: boolean;
};
type RequestRow = {
  id: string;
  solicitante_id: string | null;
  status: string;
  data_retorno_prevista?: Date | null;
};
const isManager = async (
  userId: string,
  client: Pool | PoolClient = pool,
): Promise<boolean> => {
  const permissions = await profiles.permissions(userId, client);
  return (
    permissions !== null &&
    permissions.includes("solicitacoes:gerenciar") &&
    permissions.includes("viagens:gerenciar")
  );
};
const sectorIdFor = async (userId: string): Promise<string | null> => {
  const { rows } = await pool.query<{ setor_id: string | null }>(
    "SELECT setor_id FROM usuarios WHERE id = $1 AND ativo = TRUE AND deletado_em IS NULL",
    [userId],
  );
  return rows[0]?.setor_id ?? null;
};
const options = async (includeSvo = false) => {
  const [categories, sectors] = await Promise.all([
    pool.query<{ codigo: string; nome: string }>(
      `SELECT codigo, nome FROM categorias_solicitacao
       WHERE ativo AND ($1::boolean OR LOWER(codigo) <> 'svo')
       ORDER BY nome, codigo`,
      [includeSvo],
    ),
    pool.query<{ id: string; nome: string }>(
      "SELECT id, nome FROM setores ORDER BY nome, id",
    ),
  ]);
  return { categorias: categories.rows, setores: sectors.rows };
};
const list = async (scope: RequestScope, filters: RequestQuery) => {
  const values: unknown[] = [];
  const clauses: string[] = [];
  const add = (expression: string, value: unknown) => {
    values.push(value);
    clauses.push(expression.replace("?", "$" + values.length));
  };
  if (!scope.manager) {
    values.push(scope.userId);
    const ownerPosition = values.length;
    if (scope.sectorId) {
      values.push(scope.sectorId);
      clauses.push(
        `(s.solicitante_id = $${ownerPosition} OR u.setor_id = $${values.length})`,
      );
    } else {
      clauses.push(`s.solicitante_id = $${ownerPosition}`);
    }
  }
  if (scope.hideSvo) clauses.push("LOWER(COALESCE(s.categoria, '')) <> 'svo'");
  if (filters.status) add("s.status = ?", filters.status);
  if (filters.setor) add("s.setor_id = ?", filters.setor);
  if (filters.solicitante) add("s.solicitante_id = ?", filters.solicitante);
  if (filters.tipo) add("LOWER(s.categoria) = LOWER(?)", filters.tipo);
  // O período considera dias completos em UTC, sobre data_necessidade.
  if (filters.data_inicio)
    add(
      "s.data_necessidade >= ?::timestamptz",
      filters.data_inicio + "T00:00:00Z",
    );
  if (filters.data_fim)
    add(
      "s.data_necessidade < (?::timestamptz + INTERVAL '1 day')",
      filters.data_fim + "T00:00:00Z",
    );
  const where = clauses.length ? "WHERE " + clauses.join(" AND ") : "";
  values.push(filters.limite, (filters.pagina - 1) * filters.limite);
  const { rows } = await pool.query(
    `WITH filtered AS (
       SELECT s.*, u.nome AS solicitante_nome,
         COALESCE(request_sector.nome, s.setor_nome_legado, user_sector.nome) AS setor_nome
       FROM solicitacoes s LEFT JOIN usuarios u ON u.id = s.solicitante_id
       LEFT JOIN setores request_sector ON request_sector.id = s.setor_id
       LEFT JOIN setores user_sector ON user_sector.id = u.setor_id ${where}
     ), page AS (
       SELECT * FROM filtered ORDER BY criado_em DESC, id DESC
       LIMIT $${values.length - 1} OFFSET $${values.length}
     )
     SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
       COALESCE((SELECT jsonb_agg(p ORDER BY p.criado_em DESC, p.id DESC) FROM page p), '[]'::jsonb) AS dados`,
    values,
  );
  return { ...rows[0], pagina: filters.pagina, limite: filters.limite };
};
const get = async (id: string, scope: RequestScope) => {
  const { rows } = await pool.query(
    `SELECT s.*, u.nome AS solicitante_nome,
       COALESCE(request_sector.nome, s.setor_nome_legado, user_sector.nome) AS setor_nome,
       EXISTS (
         SELECT 1 FROM viagem_solicitacoes vs
         WHERE vs.solicitacao_id=s.id
           AND (SELECT COUNT(*) FROM viagem_solicitacoes group_members
                WHERE group_members.viagem_id=vs.viagem_id)>1
       ) AS viagem_compartilhada,
       (SELECT jsonb_build_object(
         'id', preferred.id,
         'marca', preferred.marca,
         'modelo', preferred.modelo,
         'placa', preferred.placa,
         'capacidade_maxima', preferred.capacidade_maxima,
         'disponivel', preferred.ativo AND preferred.deletado_em IS NULL
           AND preferred.status IN ('ativo', 'Disponível')
           AND preferred.frota IS DISTINCT FROM 'SVO'
           AND NOT COALESCE(preferred.exclusivo_svo, FALSE)
           AND s.data_retorno_prevista IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM viagens reserved
             WHERE reserved.veiculo_id = preferred.id
               AND reserved.solicitacao_id IS DISTINCT FROM s.id
               AND reserved.saida_prevista IS NOT NULL
               AND reserved.status NOT IN ('Cancelada', 'Finalizada')
               AND tstzrange(reserved.saida_prevista,reserved.retorno_previsto,'[)') &&
                   tstzrange(s.data_necessidade,s.data_retorno_prevista,'[)')
           )
       ) FROM veiculos preferred WHERE preferred.id = s.veiculo_preferencial_id)
         AS veiculo_preferencial,
       (SELECT jsonb_build_object(
         'origem_resolvida', r.origem_resolvida,
         'destino_resolvido', r.destino_resolvido,
         'geometria', COALESCE(shared_route.geometria,r.geometria),
         'distancia_m', COALESCE(shared_route.distancia_m,r.distancia_m),
         'duracao_s', COALESCE(shared_route.duracao_s,r.duracao_s),
         'provedor', COALESCE(shared_route.provedor,r.provedor)
       ) FROM solicitacao_rotas r
       LEFT JOIN viagem_solicitacoes vs ON vs.solicitacao_id=s.id
       LEFT JOIN viagens_rotas shared_route ON shared_route.viagem_id=vs.viagem_id
       WHERE r.solicitacao_id = s.id) AS rota,
       (SELECT jsonb_build_object(
         'status', v.status,
         'atualizado_em', COALESCE(v.atualizado_em, v.criado_em),
         'veiculo_modelo', c.modelo,
         'placa', c.placa,
         'motorista_nome', m.nome
       )
       FROM viagens v
       LEFT JOIN veiculos c ON c.id = v.veiculo_id
       LEFT JOIN motoristas m ON m.id = v.motorista_id
       WHERE v.solicitacao_id = s.id OR EXISTS (
         SELECT 1 FROM viagem_solicitacoes vs
         WHERE vs.viagem_id=v.id AND vs.solicitacao_id=s.id
       )
       ORDER BY v.criado_em DESC NULLS LAST, v.id DESC LIMIT 1) AS viagem,
       COALESCE((SELECT jsonb_agg(h ORDER BY h.data_hora, h.id)
         FROM historico_status_solicitacao h WHERE h.solicitacao_id = s.id), '[]'::jsonb) AS historico
     FROM solicitacoes s LEFT JOIN usuarios u ON u.id = s.solicitante_id
     LEFT JOIN setores request_sector ON request_sector.id = s.setor_id
     LEFT JOIN setores user_sector ON user_sector.id = u.setor_id
     WHERE s.id = $1 AND ($2::boolean OR s.solicitante_id = $3
       OR ($4::uuid IS NOT NULL AND u.setor_id = $4))
       AND (NOT $5::boolean OR LOWER(COALESCE(s.categoria, '')) <> 'svo')`,
    [
      id,
      scope.manager,
      scope.userId,
      scope.sectorId ?? null,
      scope.hideSvo ?? false,
    ],
  );
  if (!rows[0]) throw new RequestError(404, "Solicitação não encontrada");
  return {
    ...rows[0],
    pode_editar:
      rows[0].status === "Pendente" &&
      (scope.manager || rows[0].solicitante_id === scope.userId),
    pode_cancelar:
      scope.manager &&
      !rows[0].viagem_compartilhada &&
      ["Pendente", "Aprovada", "Agendada"].includes(rows[0].status),
  };
};
const lock = async (
  client: PoolClient,
  id: string,
  scope: RequestScope,
): Promise<RequestRow> => {
  const { rows } = await client.query<RequestRow>(
    `SELECT s.id, s.solicitante_id, s.status, s.data_retorno_prevista
     FROM solicitacoes s LEFT JOIN usuarios u ON u.id = s.solicitante_id
     WHERE s.id = $1 AND ($2::boolean OR s.solicitante_id = $3
       OR ($4::uuid IS NOT NULL AND u.setor_id = $4))
       AND (NOT $5::boolean OR LOWER(COALESCE(s.categoria, '')) <> 'svo')
     FOR UPDATE OF s`,
    [
      id,
      scope.manager,
      scope.userId,
      scope.sectorId ?? null,
      scope.hideSvo ?? false,
    ],
  );
  if (!rows[0]) throw new RequestError(404, "Solicitação não encontrada");
  return rows[0];
};
const update = (id: string, input: RequestInput, scope: RequestScope) =>
  transaction(async (client) => {
    if (scope.manager) {
      await client.query("SELECT pg_advisory_xact_lock_shared(2034, 1)");
      if (!(await isManager(scope.userId, client)))
        throw new RequestError(
          403,
          "Sem permissão para editar solicitações institucionais",
        );
    }
    const request = await lock(client, id, scope);
    if (!scope.manager && request.solicitante_id !== scope.userId)
      throw new RequestError(403, "Sem permissão para editar esta solicitação");
    if (request.status !== "Pendente")
      throw new RequestError(
        409,
        "Somente solicitações pendentes podem ser editadas",
      );
    if (scope.hideSvo && input.categoria.toLowerCase() === "svo")
      throw new RequestError(400, "Selecione uma categoria disponível");
    if (new Date(input.data_necessidade).getTime() < Date.now())
      throw new RequestError(
        400,
        "A data e o horário de necessidade não podem estar no passado",
      );
    const category = await client.query(
      "SELECT 1 FROM categorias_solicitacao WHERE codigo=$1 AND ativo FOR SHARE",
      [input.categoria],
    );
    if (!category.rows.length)
      throw new RequestError(400, "Selecione uma categoria disponível");
    if (
      request.data_retorno_prevista &&
      new Date(input.data_necessidade) >=
        new Date(request.data_retorno_prevista)
    )
      throw new RequestError(
        400,
        "A saída deve ser anterior ao retorno previsto",
      );
    const { rows } = await client.query(
      `UPDATE solicitacoes SET categoria = $2, flag_urgencia = $3,
       data_necessidade = $4, atualizado_em = NOW() WHERE id = $1 RETURNING *`,
      [id, input.categoria, input.flag_urgencia, input.data_necessidade],
    );
    return rows[0];
  });
const cancel = (id: string, motivo: string, scope: RequestScope) =>
  transaction(async (client) => {
    const actor = await authorizeTripActor(client, scope.userId);
    if (
      !scope.manager ||
      !actor.manager ||
      !(await isManager(scope.userId, client))
    )
      throw new RequestError(
        403,
        "Sem permissão para cancelar solicitações institucionais",
      );
    const request = await lock(client, id, scope);
    if (!["Pendente", "Aprovada", "Agendada"].includes(request.status))
      throw new RequestError(409, "O status atual não permite cancelamento");
    const grouped = await client.query(
      `SELECT vs.viagem_id FROM viagem_solicitacoes vs
       WHERE vs.solicitacao_id=$1 GROUP BY vs.viagem_id
       HAVING COUNT(*)>1 LIMIT 1`,
      [id],
    );
    if (grouped.rows.length)
      throw new RequestError(
        409,
        "Esta solicitação faz parte de uma viagem compartilhada; o gestor precisa replanejar o grupo inteiro",
      );
    const trips = await client.query<{ id: string; status: string }>(
      `SELECT id,status FROM viagens WHERE solicitacao_id=$1 ORDER BY id FOR UPDATE`,
      [id],
    );
    if (
      trips.rows.some(
        (trip) =>
          !["Agendada", "Em deslocamento", "Cancelada"].includes(trip.status),
      )
    )
      throw new RequestError(
        409,
        "Solicitação possui viagem em andamento ou finalizada",
      );
    for (const trip of trips.rows.filter((trip) =>
      ["Agendada", "Em deslocamento"].includes(trip.status),
    )) {
      await transitionInTransaction(
        client,
        trip.id,
        { status: "Cancelada", motivo },
        { userId: scope.userId, manager: true },
      );
    }
    const { rows } = await client.query(
      `UPDATE solicitacoes SET status = 'Cancelada', motivo_cancelamento = $2,
       atualizado_em = NOW() WHERE id = $1 RETURNING *`,
      [id, motivo],
    );
    await client.query(
      `INSERT INTO historico_status_solicitacao
       (solicitacao_id, status_anterior, status_novo, usuario_id, motivo)
       VALUES ($1, $2, 'Cancelada', $3, $4)`,
      [id, request.status, scope.userId, motivo],
    );
    if (!grouped.rows.length) {
      await client.query(
        `INSERT INTO notificacoes(usuario_id,tipo_alerta,mensagem,lida)
         SELECT solicitante_id,'sistema',$2,FALSE
         FROM solicitacoes WHERE id=$1 AND solicitante_id IS NOT NULL`,
        [id, `Sua solicitação #${id} foi cancelada. Motivo: ${motivo}`],
      );
    }
    return rows[0];
  });
export default { isManager, sectorIdFor, options, list, get, update, cancel };

import { pool } from "../db";
import type { PoolClient } from "pg";
import type {
  SvoApproval,
  SvoAttendanceInput,
  SvoQuery,
} from "../middleware/validations/schemas/svoSchema";
import { appendEvent } from "./outboxModel";
import { transitionInTransaction } from "./tripModel";
import { lockSvoAttendance } from "./svoTripLock";
import profiles from "./profileModel";
import { transaction } from "../utils/transaction";
import { DomainError } from "../utils/serviceUtils";

const recordStatus = (
  client: PoolClient,
  id: string,
  previous: string | null,
  next: string,
  userId: string,
  reason: string | null = null,
) =>
  client.query(
    `INSERT INTO historico_status_atendimento_svo
     (atendimento_id,status_anterior,status_novo,usuario_id,motivo)
     VALUES ($1,$2,$3,$4,$5)`,
    [id, previous, next, userId, reason],
  );

const requireSvoManager = async (client: PoolClient, userId: string) => {
  const permissions = await profiles.permissions(userId, client);
  if (!permissions?.includes("svo:gerenciar"))
    throw new DomainError(403, "Sem permissão para gerenciar atendimentos SVO");
};

const conflictAtDispatch = `status NOT IN ('Finalizada','Cancelada')
  AND (status IN ('Em deslocamento','Em andamento') OR saida_prevista IS NULL
    OR tstzrange(saida_prevista, retorno_previsto, '[)') && tstzrange(NOW(), NULL, '[)'))`;

const hasDriverAppAccess = async (
  client: PoolClient,
  userId: string | null,
) => {
  const permissions = userId
    ? await profiles.permissions(userId, client)
    : null;
  return (
    permissions?.includes("viagens:ler-proprias") &&
    permissions.includes("viagens:atualizar-proprias")
  );
};

const resourcesInTransaction = async (
  client: PoolClient,
  userId: string,
  exclusiveOnly = false,
) => {
  await requireSvoManager(client, userId);
  const { rows: veiculos } = await client.query(
    `SELECT c.id,c.marca,c.modelo,c.placa,c.capacidade_maxima
       FROM veiculos c
       WHERE c.frota='SVO' AND c.ativo AND c.deletado_em IS NULL
         AND lower(c.status) IN ('ativo','disponível')
         AND (NOT $1::boolean OR c.exclusivo_svo)
         AND NOT EXISTS (SELECT 1 FROM viagens WHERE veiculo_id=c.id AND ${conflictAtDispatch})
       ORDER BY c.modelo,c.id`,
    [exclusiveOnly],
  );
  const { rows: candidates } = await client.query<{
    id: string;
    nome: string;
    cnh: string;
    categoria: string;
    validade_cnh: string;
    cpf_mascarado: string;
    conta_id: string;
  }>(
    `SELECT m.id,m.nome,m.cnh,m.categoria,m.validade_cnh,
         '***.' || substr(m.cpf,4,3) || '.' || substr(m.cpf,7,3) || '-**' AS cpf_mascarado,
         u.id AS conta_id
       FROM motoristas m JOIN usuarios u ON u.motorista_id=m.id
       WHERE m.ativo AND m.deletado_em IS NULL AND u.ativo AND u.deletado_em IS NULL
         AND (m.frota='SVO' OR m.motorista_coringa)
         AND lower(m.status) IN ('ativo','disponível')
         AND m.validade_cnh >= (NOW() AT TIME ZONE 'America/Fortaleza')::date
         AND NOT EXISTS (SELECT 1 FROM viagens WHERE motorista_id=m.id AND ${conflictAtDispatch})
       ORDER BY m.nome,m.id`,
  );
  const motoristas = [];
  for (const { conta_id, ...candidate } of candidates) {
    if (await hasDriverAppAccess(client, conta_id)) motoristas.push(candidate);
  }
  return { veiculos, motoristas };
};

const resources = (userId: string) =>
  transaction((client) => resourcesInTransaction(client, userId));

interface StoredDocument {
  tipo: string;
  mime: string;
  conteudo: string;
}

export const createInTransaction = async (
  client: PoolClient,
  input: SvoAttendanceInput,
  userId: string,
  documents: StoredDocument[] = [],
) => {
  const { rows } = await client.query(
    `WITH attendance AS (
      INSERT INTO atendimentos_svo
      (falecido_nome, solicitante_nome, solicitante_telefone, endereco_ocorrencia,
       prioridade, observacoes, registrado_por, respostas_formulario)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, prioridade, status, criado_em
    ), stored_documents AS (
      INSERT INTO documentos_atendimento_svo (atendimento_id, tipo, mime, conteudo)
      SELECT attendance.id, file.tipo, file.mime, decode(file.conteudo, 'base64')
      FROM attendance CROSS JOIN jsonb_to_recordset($9::jsonb)
        AS file(tipo text, mime text, conteudo text)
    )
    SELECT * FROM attendance`,
    [
      input.falecido_nome,
      input.solicitante_nome,
      input.solicitante_telefone,
      input.endereco_ocorrencia,
      input.prioridade,
      input.observacoes ?? null,
      userId,
      input.respostas_formulario ?? null,
      JSON.stringify(documents),
    ],
  );
  await recordStatus(client, rows[0].id, null, "Registrada", userId);
  await appendEvent(
    client,
    "AtendimentoSVO",
    rows[0].id,
    "AtendimentoSVORegistrado",
    { atendimento_svo_id: rows[0].id, usuario_id: userId },
  );
  return rows[0];
};

const automaticAssignment = async (
  client: PoolClient,
  userId: string,
): Promise<SvoApproval> => {
  const available = await resourcesInTransaction(client, userId, true);
  for (const driver of available.motoristas) {
    const vehicle = available.veiculos.find((item) =>
      item.capacidade_maxima <= 8
        ? ["B", "AB", "C", "AC", "D", "AD", "E", "AE"].includes(
            driver.categoria,
          )
        : ["D", "AD", "E", "AE"].includes(driver.categoria),
    );
    if (vehicle) return { veiculo_id: vehicle.id, motorista_id: driver.id };
  }
  throw new DomainError(
    409,
    "Não há motorista e veículo exclusivo SVO disponíveis para encaminhar o atendimento.",
  );
};

const create = (
  input: SvoAttendanceInput,
  userId: string,
  documents: StoredDocument[] = [],
) =>
  transaction(async (client) => {
    let assignment = input.atribuicao;
    if (input.encaminhar_automaticamente || assignment) {
      await client.query("SELECT pg_advisory_xact_lock(2034, 30)");
      await requireSvoManager(client, userId);
    }
    if (input.encaminhar_automaticamente) {
      assignment = await automaticAssignment(client, userId);
    }
    const attendance = await createInTransaction(
      client,
      input,
      userId,
      documents,
    );
    if (assignment) {
      await approveInTransaction(
        client,
        attendance.id,
        assignment,
        userId,
        Boolean(input.encaminhar_automaticamente),
      );
      return { ...attendance, status: "Agendada" };
    }
    return attendance;
  });

export const approveInTransaction = async (
  client: PoolClient,
  id: string,
  input: SvoApproval,
  userId: string,
  exclusiveOnly = false,
) => {
  await requireSvoManager(client, userId);
  await lockSvoAttendance(client, id);
  const attendance = (
    await client.query<{ status: string }>(
      "SELECT status FROM atendimentos_svo WHERE id=$1 FOR UPDATE",
      [id],
    )
  ).rows[0];
  if (!attendance) throw new DomainError(404, "Atendimento SVO não encontrado");
  if (attendance.status !== "Registrada")
    throw new DomainError(
      409,
      "Somente atendimentos registrados podem ser aprovados",
    );

  // A captura do painel também bloqueia o motorista antes do veículo.
  const driver = (
    await client.query<{
      id: string;
      frota: string | null;
      motorista_coringa: boolean;
      cnh_valida: boolean;
      status: string | null;
    }>(
      `SELECT id,frota,motorista_coringa,status,
           validade_cnh >= (NOW() AT TIME ZONE 'America/Fortaleza')::date AS cnh_valida
         FROM motoristas WHERE id=$1 AND ativo AND deletado_em IS NULL FOR UPDATE`,
      [input.motorista_id],
    )
  ).rows[0];
  if (
    !driver ||
    !["ativo", "disponível"].includes(
      driver.status?.toLocaleLowerCase("pt-BR") ?? "",
    ) ||
    !driver.cnh_valida ||
    (!driver.motorista_coringa && driver.frota !== "SVO")
  )
    throw new DomainError(409, "Motorista SVO indisponível ou com CNH vencida");

  const { rows: accounts } = await client.query<{ id: string }>(
    "SELECT id FROM usuarios WHERE motorista_id=$1 AND ativo AND deletado_em IS NULL",
    [driver.id],
  );
  if (!(await hasDriverAppAccess(client, accounts[0]?.id ?? null)))
    throw new DomainError(
      409,
      "Vincule o motorista a uma conta ativa com acesso ao app do motorista",
    );

  const vehicle = await client.query(
    `SELECT id FROM veiculos WHERE id=$1 AND ativo AND deletado_em IS NULL
         AND frota='SVO' AND lower(status) IN ('ativo','disponível')
         AND (NOT $2::boolean OR exclusivo_svo) FOR UPDATE`,
    [input.veiculo_id, exclusiveOnly],
  );
  if (!vehicle.rows.length)
    throw new DomainError(409, "Veículo SVO indisponível");

  const conflict = await client.query(
    `SELECT id FROM viagens
       WHERE (veiculo_id=$1 OR motorista_id=$2)
         AND ${conflictAtDispatch}
       LIMIT 1`,
    [input.veiculo_id, input.motorista_id],
  );
  if (conflict.rows.length)
    throw new DomainError(
      409,
      "Motorista ou veículo possui outra viagem não finalizada",
    );

  const trip = (
    await client.query(
      `INSERT INTO viagens (atendimento_svo_id,veiculo_id,motorista_id,saida_prevista)
         VALUES ($1,$2,$3,NOW()) RETURNING *`,
      [id, input.veiculo_id, input.motorista_id],
    )
  ).rows[0];
  await client.query(
    "INSERT INTO historico_status_viagem (viagem_id,status_anterior,status_novo,usuario_id) VALUES ($1,NULL,'Agendada',$2)",
    [trip.id, userId],
  );
  await client.query(
    "UPDATE atendimentos_svo SET status='Agendada', motivo_recusa=NULL WHERE id=$1",
    [id],
  );
  await recordStatus(client, id, attendance.status, "Agendada", userId);
  await appendEvent(client, "AtendimentoSVO", id, "AtendimentoSVOAprovado", {
    atendimento_svo_id: id,
    viagem_id: trip.id,
    veiculo_id: input.veiculo_id,
    motorista_id: input.motorista_id,
    usuario_id: userId,
  });
  await appendEvent(client, "Viagem", trip.id, "ViagemSVOAgendada", {
    viagem_id: trip.id,
    atendimento_svo_id: id,
    usuario_id: userId,
  });
  return trip;
};

const approve = (id: string, input: SvoApproval, userId: string) =>
  transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(2034, 30)");
    return approveInTransaction(client, id, input, userId);
  });

const approveAutomatic = (id: string, userId: string) =>
  transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(2034, 30)");
    const assignment = await automaticAssignment(client, userId);
    return approveInTransaction(client, id, assignment, userId, true);
  });

const reject = (id: string, reason: string, userId: string) =>
  transaction(async (client) => {
    await requireSvoManager(client, userId);
    await lockSvoAttendance(client, id);
    const attendance = (
      await client.query<{ status: string }>(
        "SELECT status FROM atendimentos_svo WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!attendance)
      throw new DomainError(404, "Atendimento SVO não encontrado");
    if (attendance.status !== "Registrada")
      throw new DomainError(
        409,
        "Somente atendimentos registrados podem ser recusados",
      );
    await client.query(
      "UPDATE atendimentos_svo SET status='Recusada', motivo_recusa=$2 WHERE id=$1",
      [id, reason],
    );
    await recordStatus(
      client,
      id,
      attendance.status,
      "Recusada",
      userId,
      reason,
    );
    await appendEvent(client, "AtendimentoSVO", id, "AtendimentoSVORecusado", {
      atendimento_svo_id: id,
      usuario_id: userId,
      motivo: reason,
    });
    return { id, status: "Recusada", motivo_recusa: reason };
  });

const cancel = (id: string, reason: string, userId: string) =>
  transaction(async (client) => {
    await requireSvoManager(client, userId);
    await lockSvoAttendance(client, id);
    const attendance = (
      await client.query<{ status: string; viagem_id: string | null }>(
        `SELECT a.status, v.id AS viagem_id FROM atendimentos_svo a
         LEFT JOIN viagens v ON v.atendimento_svo_id=a.id
         WHERE a.id=$1 FOR UPDATE OF a`,
        [id],
      )
    ).rows[0];
    if (!attendance)
      throw new DomainError(404, "Atendimento SVO não encontrado");
    if (["Finalizada", "Cancelada", "Recusada"].includes(attendance.status))
      throw new DomainError(
        409,
        "Este atendimento não pode mais ser cancelado",
      );
    if (attendance.viagem_id) {
      await transitionInTransaction(
        client,
        attendance.viagem_id,
        { status: "Cancelada", motivo: reason },
        { userId, manager: false },
        { allowSvoCancellation: true },
      );
    } else {
      await client.query(
        "UPDATE atendimentos_svo SET status='Cancelada' WHERE id=$1",
        [id],
      );
      await recordStatus(
        client,
        id,
        attendance.status,
        "Cancelada",
        userId,
        reason,
      );
      await appendEvent(
        client,
        "AtendimentoSVO",
        id,
        "AtendimentoSVOCancelado",
        {
          atendimento_svo_id: id,
          usuario_id: userId,
          motivo: reason,
        },
      );
    }
    return { id, status: "Cancelada" };
  });
const list = async (query: SvoQuery) => {
  // A listagem operacional evita expor nomes, telefone e observações.
  const { rows } = await pool.query(
    `WITH filtered AS (
       SELECT id, endereco_ocorrencia, prioridade, status, criado_em, origem
       FROM atendimentos_svo
       WHERE ($1::text IS NULL OR prioridade = $1)
         AND ($4 = 'todas' OR status = $4)
     ), page AS (
       SELECT * FROM filtered
       ORDER BY CASE prioridade WHEN 'Urgente' THEN 0 WHEN 'Alta' THEN 1 ELSE 2 END,
         criado_em, id
       LIMIT $2 OFFSET $3
     )
     SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
       COALESCE((SELECT jsonb_agg(p ORDER BY
         CASE p.prioridade WHEN 'Urgente' THEN 0 WHEN 'Alta' THEN 1 ELSE 2 END,
         p.criado_em, p.id) FROM page p), '[]'::jsonb) AS dados`,
    [
      query.prioridade ?? null,
      query.limite,
      (query.pagina - 1) * query.limite,
      query.status,
    ],
  );
  return { ...rows[0], pagina: query.pagina, limite: query.limite };
};
const get = async (id: string) => {
  const { rows } = await pool.query(
    `SELECT a.id, a.falecido_nome, a.solicitante_nome, a.solicitante_telefone,
       a.endereco_ocorrencia, a.prioridade, a.observacoes, a.status,
       a.registrado_por, a.criado_em, a.respostas_formulario, a.origem,
       ARRAY(SELECT tipo FROM documentos_atendimento_svo WHERE atendimento_id = a.id)
         AS documentos_disponiveis, a.motivo_recusa,
       v.id AS viagem_id, v.status AS viagem_status, v.veiculo_id, c.placa,
       c.modelo, v.motorista_id, m.nome AS motorista_nome,
       COALESCE((SELECT jsonb_agg(h ORDER BY h.criado_em,h.id)
         FROM historico_status_atendimento_svo h WHERE h.atendimento_id=a.id), '[]'::jsonb)
         AS historico
     FROM atendimentos_svo a
     LEFT JOIN viagens v ON v.atendimento_svo_id = a.id
     LEFT JOIN veiculos c ON c.id = v.veiculo_id
     LEFT JOIN motoristas m ON m.id = v.motorista_id
     WHERE a.id = $1`,
    [id],
  );
  return rows[0];
};
const getDocument = async (id: string, tipo: string) => {
  const { rows } = await pool.query<{ mime: string; conteudo: string }>(
    `SELECT mime, encode(conteudo, 'base64') AS conteudo
     FROM documentos_atendimento_svo WHERE atendimento_id = $1 AND tipo = $2`,
    [id, tipo],
  );
  return rows[0];
};
export default {
  create,
  approve,
  approveAutomatic,
  reject,
  cancel,
  list,
  get,
  getDocument,
  resources,
};

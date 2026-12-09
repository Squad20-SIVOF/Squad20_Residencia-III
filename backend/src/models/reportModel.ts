import { pool } from "../db";

export type ReportKind =
  "viagens" | "manutencoes" | "combustivel" | "motoristas" | "vistorias";

const periodStart = "($1::date::timestamp AT TIME ZONE 'America/Bahia')";
const periodEnd = "(($2::date + 1)::timestamp AT TIME ZONE 'America/Bahia')";
const tripDate = `COALESCE(CASE WHEN v.status='Finalizada' THEN v.data_fim END,
  v.data_inicio, v.saida_prevista, v.criado_em)`;
const tripInPeriod = `v.status IN ('Agendada','Em deslocamento','Em andamento','Finalizada')
  AND ${tripDate} >= ${periodStart} AND ${tripDate} < ${periodEnd}`;
const completedDistance = `COALESCE(SUM(GREATEST(v.km_final-v.km_inicial,0))
  FILTER (WHERE v.status='Finalizada'),0)::int`;

const list = async (
  kind: ReportKind,
  filters: { data_inicio: string; data_fim: string; veiculo_id?: string },
) => {
  const { data_inicio, data_fim, veiculo_id = null } = filters;
  if (kind === "viagens") {
    const { rows } = await pool.query(
      `SELECT c.id AS entidade_id, c.placa AS entidade, COUNT(v.id)::int AS registros,
        ${completedDistance} AS quilometros,
        NULL::numeric AS litros, NULL::numeric AS custo
       FROM viagens v JOIN veiculos c ON c.id=v.veiculo_id
       WHERE ${tripInPeriod}
         AND ($3::uuid IS NULL OR c.id=$3)
       GROUP BY c.id,c.placa ORDER BY registros DESC,c.placa`,
      [data_inicio, data_fim, veiculo_id],
    );
    return rows;
  }
  if (kind === "manutencoes") {
    const { rows } = await pool.query(
      `SELECT c.id AS entidade_id,c.placa AS entidade,COUNT(m.id)::int AS registros,
        NULL::int AS quilometros,NULL::numeric AS litros,COALESCE(SUM(m.custo),0)::numeric AS custo
       FROM manutencoes m JOIN veiculos c ON c.id=m.veiculo_id
       WHERE m.data_inicio >= ${periodStart} AND m.data_inicio < ${periodEnd}
         AND ($3::uuid IS NULL OR c.id=$3)
       GROUP BY c.id,c.placa ORDER BY custo DESC,c.placa`,
      [data_inicio, data_fim, veiculo_id],
    );
    return rows;
  }
  if (kind === "combustivel") {
    const { rows } = await pool.query(
      `SELECT c.id AS entidade_id,c.placa AS entidade,COUNT(a.id)::int AS registros,
        NULL::int AS quilometros,COALESCE(SUM(a.litros),0)::numeric AS litros,
        COALESCE(SUM(a.valor_total),0)::numeric AS custo
       FROM abastecimentos a JOIN veiculos c ON c.id=a.veiculo_id
       WHERE a.data_abastecimento >= ${periodStart} AND a.data_abastecimento < ${periodEnd}
         AND ($3::uuid IS NULL OR c.id=$3)
       GROUP BY c.id,c.placa ORDER BY custo DESC,c.placa`,
      [data_inicio, data_fim, veiculo_id],
    );
    return rows;
  }
  if (kind === "motoristas") {
    const { rows } = await pool.query(
      `SELECT m.id AS entidade_id,m.nome AS entidade,COUNT(v.id)::int AS registros,
        ${completedDistance} AS quilometros,
        NULL::numeric AS litros,NULL::numeric AS custo
       FROM motoristas m JOIN viagens v ON v.motorista_id=m.id AND ${tripInPeriod}
       WHERE m.deletado_em IS NULL GROUP BY m.id,m.nome ORDER BY registros DESC,m.nome`,
      [data_inicio, data_fim],
    );
    return rows;
  }
  const { rows } = await pool.query(
    `SELECT c.id AS entidade_id,c.placa AS entidade,
      jsonb_array_length(COALESCE(c.checklist_vistoria,'[]'::jsonb))::int AS registros,
      NULL::int AS quilometros,NULL::numeric AS litros,NULL::numeric AS custo
     FROM veiculos c WHERE c.deletado_em IS NULL AND ($1::uuid IS NULL OR c.id=$1)
       AND jsonb_array_length(c.checklist_vistoria)>0
     ORDER BY c.placa`,
    [veiculo_id],
  );
  return rows;
};

export default { list };

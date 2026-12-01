import { pool } from "../db";

export type ReportKind =
  "viagens" | "manutencoes" | "combustivel" | "motoristas" | "vistorias";

const list = async (
  kind: ReportKind,
  filters: { data_inicio: string; data_fim: string; veiculo_id?: string },
) => {
  const { data_inicio, data_fim, veiculo_id = null } = filters;
  if (kind === "viagens") {
    const { rows } = await pool.query(
      `SELECT c.id AS entidade_id, c.placa AS entidade, COUNT(v.id)::int AS registros,
        COALESCE(SUM(GREATEST(v.km_final-v.km_inicial,0)),0)::int AS quilometros,
        NULL::numeric AS litros, NULL::numeric AS custo
       FROM viagens v JOIN veiculos c ON c.id=v.veiculo_id
       WHERE v.status='Finalizada' AND v.data_fim >= $1::date
         AND v.data_fim < ($2::date + INTERVAL '1 day')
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
       WHERE m.data_inicio >= $1::date AND m.data_inicio < ($2::date + INTERVAL '1 day')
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
       WHERE a.data_abastecimento >= $1::date AND a.data_abastecimento < ($2::date + INTERVAL '1 day')
         AND ($3::uuid IS NULL OR c.id=$3)
       GROUP BY c.id,c.placa ORDER BY custo DESC,c.placa`,
      [data_inicio, data_fim, veiculo_id],
    );
    return rows;
  }
  if (kind === "motoristas") {
    const { rows } = await pool.query(
      `SELECT m.id AS entidade_id,m.nome AS entidade,COUNT(v.id)::int AS registros,
        COALESCE(SUM(GREATEST(v.km_final-v.km_inicial,0)),0)::int AS quilometros,
        NULL::numeric AS litros,NULL::numeric AS custo
       FROM motoristas m LEFT JOIN viagens v ON v.motorista_id=m.id AND v.status='Finalizada'
         AND v.data_fim >= $1::date AND v.data_fim < ($2::date + INTERVAL '1 day')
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
     ORDER BY c.placa`,
    [veiculo_id],
  );
  return rows;
};

export default { list };

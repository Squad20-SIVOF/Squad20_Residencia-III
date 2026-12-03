import { pool } from "../db";
import { transaction } from "../utils/transaction";
import { DomainError } from "../utils/serviceUtils";
import type { PoolClient } from "pg";

export type FuelCardInput = {
  numero_cartao: string;
  limite_mensal: number;
  veiculo_ids: string[];
};

export const lockFuelRecords = (client: PoolClient) =>
  client.query("SELECT pg_advisory_xact_lock(203734441, 21)");

const list = async () => {
  const { rows } =
    await pool.query(`SELECT c.id,c.numero_cartao,c.limite_mensal,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'placa',v.placa,'modelo',v.modelo) ORDER BY v.placa)
      FROM cartoes_abastecimento_veiculos link JOIN veiculos v ON v.id=link.veiculo_id
      WHERE link.cartao_id=c.id),'[]'::jsonb) AS veiculos,
    (SELECT COALESCE(SUM(a.valor_total),0) FROM abastecimentos a
      WHERE a.cartao_id=c.id
        AND a.data_abastecimento >= (date_trunc('month',now() AT TIME ZONE 'America/Bahia') AT TIME ZONE 'America/Bahia')
        AND a.data_abastecimento < ((date_trunc('month',now() AT TIME ZONE 'America/Bahia') + interval '1 month') AT TIME ZONE 'America/Bahia')) AS gasto_mes
    FROM cartoes_abastecimento c ORDER BY c.numero_cartao,c.id`);
  return rows;
};

const options = async (vehicleIds: string[]) => {
  if (!vehicleIds.length) return [];
  const { rows } = await pool.query(
    `SELECT c.id,c.numero_cartao,array_agg(link.veiculo_id) AS veiculo_ids
     FROM cartoes_abastecimento c JOIN cartoes_abastecimento_veiculos link ON link.cartao_id=c.id
     WHERE c.limite_mensal IS NOT NULL AND link.veiculo_id=ANY($1::uuid[])
     GROUP BY c.id ORDER BY c.numero_cartao`,
    [vehicleIds],
  );
  return rows;
};

const save = async (input: FuelCardInput, id?: string) => {
  try {
    return await transaction(async (client) => {
      await lockFuelRecords(client);
      const vehicles = await client.query(
        `SELECT v.id FROM veiculos v WHERE v.id=ANY($1::uuid[]) AND (
          (v.ativo AND v.deletado_em IS NULL) OR EXISTS (
            SELECT 1 FROM cartoes_abastecimento_veiculos link WHERE link.cartao_id=$2 AND link.veiculo_id=v.id
          )) FOR SHARE`,
        [input.veiculo_ids, id ?? null],
      );
      if (vehicles.rows.length !== input.veiculo_ids.length)
        throw new DomainError(400, "Selecione apenas veículos ativos");
      const result = id
        ? await client.query(
            "UPDATE cartoes_abastecimento SET numero_cartao=$1,limite_mensal=$2 WHERE id=$3 RETURNING id",
            [input.numero_cartao, input.limite_mensal, id],
          )
        : await client.query(
            "INSERT INTO cartoes_abastecimento(numero_cartao,limite_mensal) VALUES($1,$2) RETURNING id",
            [input.numero_cartao, input.limite_mensal],
          );
      const saved = result.rows[0];
      if (!saved) throw new DomainError(404, "Cartão não encontrado");
      await client.query(
        "DELETE FROM cartoes_abastecimento_veiculos WHERE cartao_id=$1",
        [saved.id],
      );
      await client.query(
        "INSERT INTO cartoes_abastecimento_veiculos(cartao_id,veiculo_id) SELECT $1,unnest($2::uuid[])",
        [saved.id, input.veiculo_ids],
      );
      return saved;
    });
  } catch (error) {
    if (
      (error as { constraint?: string })?.constraint ===
      "cartoes_abastecimento_numero_cartao_key"
    )
      throw new DomainError(409, "Já existe um cartão com essa identificação");
    throw error;
  }
};

export default { list, options, save };

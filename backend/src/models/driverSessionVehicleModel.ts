import { pool } from "../db";
import { transaction } from "../utils/transaction";
import { DomainError } from "../utils/serviceUtils";
import { authorizeTripActor } from "./tripAuthorization";

const eligible = `SELECT c.id,c.placa,c.modelo,c.identificacao,c.quilometragem,c.tipo_combustivel
FROM veiculos c JOIN usuarios u ON u.id=$1 JOIN motoristas m ON m.id=u.motorista_id
WHERE c.id=$2 AND c.ativo AND c.deletado_em IS NULL AND m.ativo AND m.deletado_em IS NULL
AND (m.motorista_coringa OR EXISTS(SELECT 1 FROM motoristas_veiculos mv WHERE mv.motorista_id=m.id AND mv.veiculo_id=c.id)
OR EXISTS(SELECT 1 FROM viagens v WHERE v.motorista_id=m.id AND v.veiculo_id=c.id AND v.status IN ('Agendada','Em deslocamento','Em andamento')))`;
const get = async (userId: string, session: string) => {
  const { rows } = await pool.query(
    `${eligible.replace("c.id=$2", "c.id=(SELECT veiculo_id FROM motorista_veiculo_sessao WHERE session_hash=$2)")}
  AND EXISTS(SELECT 1 FROM auth_sessions s WHERE s.token_hash=$2 AND s.usuario_id=u.id AND s.expires_at>NOW())`,
    [userId, session],
  );
  return rows[0] ?? null;
};
const set = async (userId: string, session: string, vehicleId: string) => {
  try {
    return await transaction(async (client) => {
      await authorizeTripActor(client, userId, true, false, {
        status: 409,
        message:
          "Sua conta não está vinculada a um cadastro de motorista ativo. Peça ao gestor para vincular seu usuário ao cadastro de motorista.",
      });
      const { rows } = await client.query(`${eligible} FOR SHARE OF c,m`, [
        userId,
        vehicleId,
      ]);
      if (!rows[0])
        throw new DomainError(
          404,
          "Veículo indisponível para sua conta. Solicite a liberação ao gestor.",
        );
      await client.query(
        `DELETE FROM motorista_veiculo_sessao x USING auth_sessions a
         WHERE x.session_hash=a.token_hash AND a.expires_at<=NOW()`,
      );
      const saved = await client.query(
        `INSERT INTO motorista_veiculo_sessao(session_hash,veiculo_id,motorista_id)
  SELECT a.token_hash,$3,u.motorista_id
  FROM auth_sessions a JOIN usuarios u ON u.id=a.usuario_id
  WHERE a.token_hash=$2 AND a.usuario_id=$1 AND a.expires_at>NOW() AND u.motorista_id IS NOT NULL
  ON CONFLICT(motorista_id) DO UPDATE
  SET session_hash=EXCLUDED.session_hash,veiculo_id=EXCLUDED.veiculo_id,atualizado_em=NOW()
  RETURNING veiculo_id`,
        [userId, session, vehicleId],
      );
      if (!saved.rows[0])
        throw new DomainError(401, "Sessão inválida ou expirada");
      return rows[0];
    });
  } catch (cause) {
    const dbError = cause as { code?: string; constraint?: string };
    if (
      dbError.code === "23505" &&
      dbError.constraint === "motorista_veiculo_sessao_veiculo_key"
    )
      throw new DomainError(
        409,
        "Este veículo já está vinculado temporariamente a outro motorista.",
      );
    throw cause;
  }
};
const remove = async (userId: string, session: string) => {
  await pool.query(
    "DELETE FROM motorista_veiculo_sessao x USING auth_sessions s WHERE x.session_hash=s.token_hash AND s.usuario_id=$1 AND s.token_hash=$2",
    [userId, session],
  );
  return null;
};
const listActive = async () => {
  const { rows } = await pool.query(
    `SELECT s.motorista_id, s.veiculo_id, m.nome AS motorista_nome,
      v.modelo AS veiculo_modelo, v.placa AS veiculo_placa,
      s.atualizado_em AS vinculado_em
    FROM motorista_veiculo_sessao s
    JOIN auth_sessions a ON a.token_hash=s.session_hash AND a.expires_at>NOW()
    JOIN usuarios u ON u.id=a.usuario_id AND u.motorista_id=s.motorista_id
      AND u.ativo AND u.deletado_em IS NULL
    JOIN motoristas m ON m.id=s.motorista_id AND m.ativo AND m.deletado_em IS NULL
    JOIN veiculos v ON v.id=s.veiculo_id AND v.ativo AND v.deletado_em IS NULL
    ORDER BY s.atualizado_em DESC`,
  );
  return rows;
};
export default { get, set, remove, listActive };

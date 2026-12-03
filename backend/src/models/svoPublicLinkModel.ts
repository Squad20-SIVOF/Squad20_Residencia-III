import { randomBytes, createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../db";
import { transaction } from "../utils/transaction";
import { DomainError } from "../utils/serviceUtils";
import profiles from "./profileModel";
import { createInTransaction } from "./svoModel";
import type { SvoAttendanceInput } from "../middleware/validations/schemas/svoSchema";

export const hashPublicToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const requireLinkManager = async (userId: string, client?: PoolClient) => {
  const permissions = await profiles.permissions(userId, client);
  if (
    !permissions?.some((permission) =>
      ["viagens:gerenciar", "svo:gerenciar"].includes(permission),
    )
  )
    throw new DomainError(403, "Sem permissão para gerar links SVO");
};
const create = async (userId: string) => {
  await requireLinkManager(userId);
  const token = randomBytes(32).toString("hex");
  const { rows } = await pool.query(
    `INSERT INTO svo_public_links(token_hash,criado_por) VALUES ($1,$2)
     RETURNING id,expires_at AS "expiresAt"`,
    [hashPublicToken(token), userId],
  );
  return { ...rows[0], token };
};

export const activePublicLink = async (
  token: string,
  client: PoolClient | typeof pool = pool,
  lock = false,
) => {
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new DomainError(404, "Link SVO inválido");
  const { rows } = await client.query<{
    id: string;
    criado_por: string;
    expiresAt: string;
  }>(
    `SELECT l.id,l.criado_por,l.expires_at AS "expiresAt" FROM svo_public_links l
     JOIN usuarios u ON u.id=l.criado_por AND u.ativo AND u.deletado_em IS NULL
     WHERE token_hash=$1 AND l.expires_at>NOW() AND revogado_em IS NULL AND utilizado_em IS NULL
     ${lock ? "FOR UPDATE OF l" : ""}`,
    [hashPublicToken(token)],
  );
  if (!rows[0])
    throw new DomainError(
      410,
      "Este link expirou, foi utilizado ou foi revogado. Solicite um novo link.",
    );
  await requireLinkManager(
    rows[0].criado_por,
    client === pool ? undefined : (client as PoolClient),
  );
  return rows[0];
};
const get = async (token: string) => {
  const link = await activePublicLink(token);
  return { expiresAt: link.expiresAt };
};
const remove = async (id: string, userId: string) => {
  await requireLinkManager(userId);
  await pool.query(
    "UPDATE svo_public_links SET revogado_em=NOW() WHERE id=$1 AND utilizado_em IS NULL",
    [id],
  );
  return null;
};
const submit = async (
  token: string,
  input: SvoAttendanceInput,
  documents: { tipo: string; mime: string; conteudo: string }[] = [],
) =>
  transaction(async (client) => {
    const link = await activePublicLink(token, client, true);
    const attendance = await createInTransaction(
      client,
      input,
      link.criado_por,
      documents,
    );
    await client.query(
      "UPDATE atendimentos_svo SET origem='Externo' WHERE id=$1",
      [attendance.id],
    );
    await client.query(
      "UPDATE svo_public_links SET utilizado_em=NOW(),atendimento_id=$2 WHERE id=$1",
      [link.id, attendance.id],
    );
    return { id: attendance.id, status: attendance.status };
  });
export default { create, get, remove, submit };

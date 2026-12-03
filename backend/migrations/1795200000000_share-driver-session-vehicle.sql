-- Up Migration
-- O vínculo QR continua temporário e ligado à sessão, mas também fica
-- associado ao cadastro do motorista para que a gestão possa consultá-lo.
ALTER TABLE motorista_veiculo_sessao
  ADD COLUMN motorista_id UUID REFERENCES motoristas(id) ON DELETE CASCADE;

UPDATE motorista_veiculo_sessao s
SET motorista_id = u.motorista_id
FROM auth_sessions a
JOIN usuarios u ON u.id = a.usuario_id
WHERE a.token_hash = s.session_hash
  AND u.motorista_id IS NOT NULL;

DELETE FROM motorista_veiculo_sessao WHERE motorista_id IS NULL;

DELETE FROM motorista_veiculo_sessao s
USING auth_sessions a
WHERE a.token_hash = s.session_hash AND a.expires_at <= NOW();

DELETE FROM motorista_veiculo_sessao older
USING motorista_veiculo_sessao newer
WHERE older.motorista_id = newer.motorista_id
  AND (older.atualizado_em, older.session_hash) < (newer.atualizado_em, newer.session_hash);

DELETE FROM motorista_veiculo_sessao older
USING motorista_veiculo_sessao newer
WHERE older.veiculo_id = newer.veiculo_id
  AND (older.atualizado_em, older.session_hash) < (newer.atualizado_em, newer.session_hash);

ALTER TABLE motorista_veiculo_sessao
  ALTER COLUMN motorista_id SET NOT NULL;

CREATE UNIQUE INDEX motorista_veiculo_sessao_motorista_key
  ON motorista_veiculo_sessao(motorista_id);
CREATE UNIQUE INDEX motorista_veiculo_sessao_veiculo_key
  ON motorista_veiculo_sessao(veiculo_id);
CREATE INDEX motorista_veiculo_sessao_atualizado_idx
  ON motorista_veiculo_sessao(atualizado_em DESC);

-- Down Migration
DROP INDEX motorista_veiculo_sessao_atualizado_idx;
DROP INDEX motorista_veiculo_sessao_veiculo_key;
DROP INDEX motorista_veiculo_sessao_motorista_key;
ALTER TABLE motorista_veiculo_sessao DROP COLUMN motorista_id;

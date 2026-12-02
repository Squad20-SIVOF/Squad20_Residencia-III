-- Up Migration
CREATE TABLE solicitacao_rotas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitante_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  solicitacao_id uuid UNIQUE REFERENCES solicitacoes(id) ON DELETE RESTRICT,
  origem varchar(300) NOT NULL,
  destino varchar(300) NOT NULL,
  origem_resolvida varchar(500) NOT NULL,
  destino_resolvido varchar(500) NOT NULL,
  origem_latitude numeric(10, 7) NOT NULL CHECK (origem_latitude BETWEEN -90 AND 90),
  origem_longitude numeric(10, 7) NOT NULL CHECK (origem_longitude BETWEEN -180 AND 180),
  destino_latitude numeric(10, 7) NOT NULL CHECK (destino_latitude BETWEEN -90 AND 90),
  destino_longitude numeric(10, 7) NOT NULL CHECK (destino_longitude BETWEEN -180 AND 180),
  geometria jsonb NOT NULL CHECK (COALESCE(geometria->>'type' = 'LineString', false)),
  distancia_m integer NOT NULL CHECK (distancia_m > 0),
  duracao_s integer NOT NULL CHECK (duracao_s > 0),
  provedor varchar(50) NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira_em timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '20 minutes'),
  consumida_em timestamptz,
  CHECK (expira_em > criado_em)
);

CREATE INDEX idx_solicitacao_rotas_solicitante_pendentes
  ON solicitacao_rotas (solicitante_id, expira_em)
  WHERE solicitacao_id IS NULL;

-- Down Migration
DROP TABLE solicitacao_rotas;

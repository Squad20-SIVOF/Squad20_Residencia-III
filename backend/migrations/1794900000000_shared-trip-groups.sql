-- Up Migration
ALTER TABLE viagens
  ADD COLUMN numero_passageiros integer NOT NULL DEFAULT 0
    CHECK (numero_passageiros >= 0);

UPDATE viagens v
SET numero_passageiros = COALESCE(s.numero_passageiros, 0)
FROM solicitacoes s
WHERE s.id = v.solicitacao_id;

CREATE TABLE viagem_solicitacoes (
  viagem_id uuid NOT NULL REFERENCES viagens(id) ON DELETE CASCADE,
  solicitacao_id uuid NOT NULL REFERENCES solicitacoes(id) ON DELETE RESTRICT,
  criado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (viagem_id, solicitacao_id),
  UNIQUE (solicitacao_id)
);

INSERT INTO viagem_solicitacoes (viagem_id, solicitacao_id)
SELECT id, solicitacao_id FROM viagens WHERE solicitacao_id IS NOT NULL
ON CONFLICT (solicitacao_id) DO NOTHING;

CREATE TABLE viagens_rotas (
  viagem_id uuid PRIMARY KEY REFERENCES viagens(id) ON DELETE CASCADE,
  geometria jsonb NOT NULL CHECK (COALESCE(geometria->>'type' = 'LineString', false)),
  distancia_m integer NOT NULL CHECK (distancia_m > 0),
  duracao_s integer NOT NULL CHECK (duracao_s > 0),
  paradas jsonb NOT NULL CHECK (jsonb_typeof(paradas) = 'array'),
  provedor varchar(50) NOT NULL DEFAULT 'OSRM',
  criado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_viagem_solicitacoes_solicitacao
  ON viagem_solicitacoes (solicitacao_id, viagem_id);

-- Down Migration
DROP TABLE viagens_rotas;
DROP TABLE viagem_solicitacoes;
ALTER TABLE viagens DROP COLUMN numero_passageiros;

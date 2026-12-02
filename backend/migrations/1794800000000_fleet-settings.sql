-- Up Migration
CREATE TABLE configuracoes_frota (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  configuracoes jsonb NOT NULL CHECK (jsonb_typeof(configuracoes) = 'object'),
  atualizado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  atualizado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Down Migration
DROP TABLE configuracoes_frota;

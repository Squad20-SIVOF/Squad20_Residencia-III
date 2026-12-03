-- Up Migration
ALTER TABLE atendimentos_svo ADD COLUMN origem text NOT NULL DEFAULT 'Interno'
  CHECK (origem IN ('Interno', 'Externo'));
CREATE TABLE svo_public_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash char(64) NOT NULL UNIQUE,
  criado_por uuid NOT NULL REFERENCES usuarios(id),
  expires_at timestamptz NOT NULL DEFAULT (NOW() + interval '24 hours'),
  revogado_em timestamptz,
  utilizado_em timestamptz,
  atendimento_id uuid REFERENCES atendimentos_svo(id),
  criado_em timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX svo_public_links_creator_idx ON svo_public_links(criado_por, criado_em);

-- Down Migration
DROP TABLE svo_public_links;
ALTER TABLE atendimentos_svo DROP COLUMN origem;

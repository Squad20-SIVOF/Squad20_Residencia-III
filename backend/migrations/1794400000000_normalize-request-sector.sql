-- Up Migration
ALTER TABLE solicitacoes RENAME COLUMN setor TO setor_nome_legado;
ALTER TABLE solicitacoes ADD COLUMN setor_id uuid;

UPDATE solicitacoes s
SET setor_id = setor.id,
    setor_nome_legado = NULL
FROM setores setor
WHERE NULLIF(BTRIM(s.setor_nome_legado), '') IS NOT NULL
  AND LOWER(BTRIM(setor.nome)) = LOWER(BTRIM(s.setor_nome_legado));

ALTER TABLE solicitacoes
  ADD CONSTRAINT solicitacoes_setor_id_fkey
  FOREIGN KEY (setor_id) REFERENCES setores(id) ON DELETE RESTRICT;

CREATE INDEX solicitacoes_setor_id_idx ON solicitacoes (setor_id);

-- Down Migration
ALTER TABLE solicitacoes ADD COLUMN setor varchar(100);
UPDATE solicitacoes s
SET setor = COALESCE(setor_catalogo.nome, s.setor_nome_legado)
FROM (SELECT s2.id, setor.nome
      FROM solicitacoes s2
      LEFT JOIN setores setor ON setor.id = s2.setor_id) setor_catalogo
WHERE setor_catalogo.id = s.id;
DROP INDEX solicitacoes_setor_id_idx;
ALTER TABLE solicitacoes DROP CONSTRAINT solicitacoes_setor_id_fkey;
ALTER TABLE solicitacoes DROP COLUMN setor_id;
ALTER TABLE solicitacoes DROP COLUMN setor_nome_legado;

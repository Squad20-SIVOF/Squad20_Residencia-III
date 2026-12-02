-- Up Migration
CREATE TABLE categorias_solicitacao (
  codigo varchar(50) PRIMARY KEY,
  nome varchar(100) NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO categorias_solicitacao (codigo, nome) VALUES
  ('administrativa', 'Administrativa'),
  ('SVO', 'SVO');

INSERT INTO categorias_solicitacao (codigo, nome)
SELECT DISTINCT LOWER(BTRIM(categoria)), INITCAP(LOWER(BTRIM(categoria)))
FROM solicitacoes
WHERE NULLIF(BTRIM(categoria), '') IS NOT NULL
  AND LOWER(BTRIM(categoria)) NOT IN ('administrativa', 'svo')
ON CONFLICT (codigo) DO NOTHING;

UPDATE solicitacoes
SET categoria = CASE
  WHEN NULLIF(BTRIM(categoria), '') IS NULL THEN 'administrativa'
  WHEN LOWER(BTRIM(categoria)) = 'svo' THEN 'SVO'
  ELSE LOWER(BTRIM(categoria))
END;

ALTER TABLE solicitacoes
  ADD CONSTRAINT solicitacoes_categoria_fkey
  FOREIGN KEY (categoria) REFERENCES categorias_solicitacao(codigo);

CREATE INDEX categorias_solicitacao_ativas_nome_idx
  ON categorias_solicitacao (nome, codigo) WHERE ativo;

-- Down Migration
ALTER TABLE solicitacoes DROP CONSTRAINT solicitacoes_categoria_fkey;
DROP INDEX categorias_solicitacao_ativas_nome_idx;
DROP TABLE categorias_solicitacao;

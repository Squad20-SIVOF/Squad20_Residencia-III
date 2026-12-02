-- Up Migration
ALTER TABLE atendimentos_svo
  ADD COLUMN motivo_recusa varchar(500);

CREATE TABLE historico_status_atendimento_svo (
  id bigserial PRIMARY KEY,
  atendimento_id uuid NOT NULL REFERENCES atendimentos_svo(id) ON DELETE CASCADE,
  status_anterior varchar(30),
  status_novo varchar(30) NOT NULL,
  usuario_id uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  motivo varchar(500),
  criado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX historico_status_atendimento_svo_idx
  ON historico_status_atendimento_svo (atendimento_id, criado_em, id);

ALTER TABLE viagens
  ADD COLUMN atendimento_svo_id uuid REFERENCES atendimentos_svo(id) ON DELETE SET NULL,
  ADD CONSTRAINT viagens_solicitacao_ou_svo_check
    CHECK (solicitacao_id IS NULL OR atendimento_svo_id IS NULL),
  ADD CONSTRAINT viagens_atendimento_svo_unique UNIQUE (atendimento_svo_id);

ALTER TABLE viagens DROP CONSTRAINT viagens_periodo_previsto_check;
ALTER TABLE viagens ADD CONSTRAINT viagens_periodo_previsto_check CHECK (
  (saida_prevista IS NULL AND retorno_previsto IS NULL)
  OR (saida_prevista IS NOT NULL AND (
    (retorno_previsto IS NOT NULL AND retorno_previsto > saida_prevista)
    OR (retorno_previsto IS NULL AND atendimento_svo_id IS NOT NULL)
  ))
);

-- Down Migration
ALTER TABLE viagens DROP CONSTRAINT viagens_periodo_previsto_check;
-- Restaura essas viagens como registros sem janela prevista.
UPDATE viagens SET saida_prevista = NULL
  WHERE saida_prevista IS NOT NULL AND retorno_previsto IS NULL;
ALTER TABLE viagens ADD CONSTRAINT viagens_periodo_previsto_check CHECK (
  (saida_prevista IS NULL AND retorno_previsto IS NULL)
  OR (saida_prevista IS NOT NULL AND retorno_previsto IS NOT NULL AND retorno_previsto > saida_prevista)
);
ALTER TABLE viagens
  DROP CONSTRAINT viagens_atendimento_svo_unique,
  DROP CONSTRAINT viagens_solicitacao_ou_svo_check,
  DROP COLUMN atendimento_svo_id;
DROP INDEX historico_status_atendimento_svo_idx;
DROP TABLE historico_status_atendimento_svo;
ALTER TABLE atendimentos_svo DROP COLUMN motivo_recusa;

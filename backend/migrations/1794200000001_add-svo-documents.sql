-- Up Migration
CREATE TABLE documentos_atendimento_svo (
  atendimento_id uuid NOT NULL REFERENCES atendimentos_svo(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  mime text NOT NULL CHECK (mime IN ('application/pdf', 'image/jpeg', 'image/png')),
  conteudo bytea NOT NULL CHECK (octet_length(conteudo) BETWEEN 1 AND 5242880),
  PRIMARY KEY (atendimento_id, tipo)
);

-- Down Migration
DROP TABLE documentos_atendimento_svo;

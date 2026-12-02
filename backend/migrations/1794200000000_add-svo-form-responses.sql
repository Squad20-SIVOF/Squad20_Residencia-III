-- Up Migration
ALTER TABLE atendimentos_svo ADD COLUMN respostas_formulario jsonb;

-- Down Migration
ALTER TABLE atendimentos_svo DROP COLUMN respostas_formulario;

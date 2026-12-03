-- Up Migration
ALTER TABLE viagens_registros_painel
  ADD COLUMN foto_pulada boolean NOT NULL DEFAULT false;

ALTER TABLE viagens_registros_painel
  DROP CONSTRAINT painel_origem_check;

ALTER TABLE viagens_registros_painel
  ADD CONSTRAINT painel_origem_check CHECK (
    (simulada AND foto IS NULL AND NOT foto_pulada)
    OR (NOT simulada AND foto IS NOT NULL AND NOT foto_pulada)
    OR (NOT simulada AND foto IS NULL AND foto_pulada)
  );

-- Down Migration
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM viagens_registros_painel WHERE foto_pulada
  ) THEN
    RAISE EXCEPTION 'Não é possível reverter: há leituras manuais sem foto registradas.';
  END IF;
END;
$$;

ALTER TABLE viagens_registros_painel
  DROP CONSTRAINT painel_origem_check;

ALTER TABLE viagens_registros_painel
  ADD CONSTRAINT painel_origem_check CHECK (
    (simulada AND foto IS NULL) OR (NOT simulada AND foto IS NOT NULL)
  );

ALTER TABLE viagens_registros_painel
  DROP COLUMN foto_pulada;

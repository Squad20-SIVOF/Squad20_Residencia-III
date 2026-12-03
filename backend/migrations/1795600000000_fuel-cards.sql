-- Up Migration
ALTER TABLE cartoes_abastecimento
  ADD COLUMN limite_mensal numeric(12,2) CHECK (limite_mensal > 0);

CREATE TABLE cartoes_abastecimento_veiculos (
  cartao_id uuid NOT NULL REFERENCES cartoes_abastecimento(id) ON DELETE CASCADE,
  veiculo_id uuid NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  PRIMARY KEY (cartao_id, veiculo_id)
);
CREATE INDEX cartoes_abastecimento_veiculos_veiculo_idx
  ON cartoes_abastecimento_veiculos (veiculo_id);

INSERT INTO cartoes_abastecimento_veiculos (cartao_id, veiculo_id)
SELECT id, veiculo_id FROM cartoes_abastecimento;

ALTER TABLE cartoes_abastecimento DROP COLUMN veiculo_id;

ALTER TABLE abastecimentos ADD COLUMN cartao_id uuid REFERENCES cartoes_abastecimento(id);
CREATE INDEX abastecimentos_cartao_data_idx
  ON abastecimentos (cartao_id, data_abastecimento) WHERE cartao_id IS NOT NULL;

-- Down Migration
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM abastecimentos WHERE cartao_id IS NOT NULL)
     OR EXISTS (SELECT 1 FROM cartoes_abastecimento WHERE limite_mensal IS NOT NULL)
     OR EXISTS (
       SELECT 1 FROM cartoes_abastecimento c LEFT JOIN cartoes_abastecimento_veiculos v ON v.cartao_id=c.id
       GROUP BY c.id HAVING COUNT(v.veiculo_id) <> 1
     ) THEN
    RAISE EXCEPTION 'A reversão descartaria dados de cartões de abastecimento';
  END IF;
END $$;

ALTER TABLE abastecimentos DROP COLUMN cartao_id;
ALTER TABLE cartoes_abastecimento ADD COLUMN veiculo_id uuid REFERENCES veiculos(id) ON DELETE CASCADE;
UPDATE cartoes_abastecimento c SET veiculo_id=v.veiculo_id
FROM cartoes_abastecimento_veiculos v WHERE v.cartao_id=c.id;
ALTER TABLE cartoes_abastecimento ALTER COLUMN veiculo_id SET NOT NULL, DROP COLUMN limite_mensal;
DROP TABLE cartoes_abastecimento_veiculos;

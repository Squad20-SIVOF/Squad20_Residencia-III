-- Up Migration
CREATE TABLE viagens_localizacoes (
  viagem_id uuid PRIMARY KEY REFERENCES viagens(id) ON DELETE CASCADE,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  precisao_m double precision NOT NULL CHECK (precisao_m BETWEEN 0 AND 10000),
  medido_em timestamptz NOT NULL
);

-- Down Migration
DROP TABLE viagens_localizacoes;

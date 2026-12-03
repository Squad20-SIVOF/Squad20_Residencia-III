-- Up Migration

ALTER TABLE notificacoes
  DROP CONSTRAINT IF EXISTS notificacoes_tipo_check;

ALTER TABLE notificacoes
  ADD CONSTRAINT notificacoes_tipo_check
  CHECK (
    tipo_alerta IN (
      'manutencao_km',
      'manutencao_vencida',
      'sistema',
      'email'
    )
  );

-- Down Migration

-- Keep the constraint removed on rollback so existing system notifications
-- remain valid and no persisted user data needs to be deleted.
ALTER TABLE notificacoes
  DROP CONSTRAINT IF EXISTS notificacoes_tipo_check;

-- Up Migration
UPDATE perfis
SET permissoes = array_append(COALESCE(permissoes, ARRAY[]::text[]), 'abastecimentos:criar-proprio')
WHERE codigo IN ('motorista', 'motorista_coringa')
  AND array_position(permissoes, 'abastecimentos:criar-proprio') IS NULL;

-- Down Migration
UPDATE perfis
SET permissoes = array_remove(permissoes, 'abastecimentos:criar-proprio')
WHERE codigo = 'motorista_coringa';

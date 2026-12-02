-- Up Migration
UPDATE perfis
SET permissoes = array_append(permissoes, 'solicitacoes:gerenciar')
WHERE codigo IN ('administrador', 'gestor_frota')
  AND NOT ('solicitacoes:gerenciar' = ANY(permissoes));

-- Down Migration
UPDATE perfis
SET permissoes = array_remove(permissoes, 'solicitacoes:gerenciar')
WHERE codigo IN ('administrador', 'gestor_frota');

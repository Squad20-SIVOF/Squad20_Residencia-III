-- Up Migration
-- Mantém a lista de setores alinhada ao formulário de solicitações.
INSERT INTO setores (nome)
SELECT source.nome
FROM (VALUES ('Administrativo'), ('Assistencial'), ('Operacional'), ('SVO')) AS source(nome)
WHERE NOT EXISTS (
  SELECT 1 FROM setores existing WHERE LOWER(existing.nome) = LOWER(source.nome)
);

INSERT INTO perfis (nome, descricao, codigo, permissoes)
VALUES (
  'Responsável de Setor',
  'Acompanha as solicitações próprias e as solicitações do seu setor',
  'responsavel_setor',
  ARRAY['solicitacoes:criar', 'solicitacoes:ler-proprias', 'solicitacoes:ler-setor']
)
ON CONFLICT (codigo) DO UPDATE
SET permissoes = ARRAY(
  SELECT DISTINCT unnest(perfis.permissoes || EXCLUDED.permissoes)
);

-- Down Migration
-- Preserva perfil, atribuições e setores que podem ter sido usados após a migração.
UPDATE perfis
SET permissoes = array_remove(permissoes, 'solicitacoes:ler-setor')
WHERE codigo = 'responsavel_setor';

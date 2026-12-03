-- Up Migration
-- Solicitantes podem acompanhar o resultado das próprias solicitações.
UPDATE perfis
SET permissoes = ARRAY(
  SELECT DISTINCT unnest(permissoes || ARRAY['notificacoes:ler'])
)
WHERE codigo IN ('solicitante', 'funcionario', 'responsavel_setor');

-- Gestores administram a frota inteira e também podem pedir viagens próprias,
-- mas não recebem acesso ao fluxo SVO.
UPDATE perfis
SET permissoes = ARRAY(
  SELECT DISTINCT unnest(
    array_remove(array_remove(array_remove(permissoes, 'svo:registrar'), 'svo:ler'), 'svo:gerenciar')
      || ARRAY['solicitacoes:criar', 'solicitacoes:ler-proprias', 'notificacoes:ler']
  )
)
WHERE codigo = 'gestor_frota';

-- O Administrador mantém os acessos atuais e recebe a permissão de gestão SVO.
UPDATE perfis
SET permissoes = ARRAY(
  SELECT DISTINCT unnest(permissoes || ARRAY[
    'svo:gerenciar', 'viagens:acompanhar-svo'
  ])
)
WHERE codigo = 'administrador';

-- O atendente opera exclusivamente a fila SVO e o acompanhamento das viagens SVO.
UPDATE perfis
SET descricao = 'Registra, acompanha e gerencia atendimentos e viagens da frota SVO',
    permissoes = ARRAY(
      SELECT DISTINCT unnest(permissoes || ARRAY[
        'svo:registrar', 'svo:ler', 'svo:gerenciar',
        'viagens:acompanhar-svo', 'obitos:ler', 'obitos:gerenciar'
      ])
    )
WHERE codigo = 'atendente_svo';

-- Preserva o perfil legado dedicado ao gestor SVO.
UPDATE perfis
SET permissoes = ARRAY(
  SELECT DISTINCT unnest(permissoes || ARRAY[
    'svo:gerenciar', 'viagens:acompanhar-svo'
  ])
)
WHERE codigo = 'gestor_svo';

-- Down Migration
UPDATE perfis
SET permissoes = array_remove(
  array_remove(permissoes, 'svo:gerenciar'), 'viagens:acompanhar-svo'
)
WHERE codigo IN ('administrador', 'atendente_svo', 'gestor_svo');

UPDATE perfis
SET permissoes = array_remove(permissoes, 'notificacoes:ler')
WHERE codigo IN ('solicitante', 'funcionario', 'responsavel_setor');

UPDATE perfis
SET permissoes = array_remove(
      array_remove(array_remove(permissoes, 'solicitacoes:criar'), 'solicitacoes:ler-proprias'),
      'notificacoes:ler'
    ) || ARRAY['svo:registrar', 'svo:ler']
WHERE codigo = 'gestor_frota';

UPDATE perfis
SET descricao = 'Reservado para o futuro módulo SVO'
WHERE codigo = 'atendente_svo';

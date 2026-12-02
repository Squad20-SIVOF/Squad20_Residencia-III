# Integração de solicitações

- `/viagens/solicitacoes`: consulta `GET /solicitacoes?status=Pendente&pagina=…&limite=20`. A paginação usa o total da API; a busca filtra apenas a página exibida.
- `/viagens/solicitacoes/:id`: consulta `GET /solicitacoes/:id` e apresenta o histórico real. Não preenche rota, carga ou contatos com exemplos.
- `GET /solicitacoes/opcoes` fornece as categorias ativas e os setores cadastrados no banco. A edição usa essas categorias; a criação envia `setor_id` como chave estrangeira.
- Criação: `POST /solicitacoes` exige setor existente, data de saída futura e, quando informado, retorno posterior à saída. A rota precisa ter sido calculada pela API.
- Edição: `PUT /solicitacoes/:id`, apenas categoria ativa, urgência e data de necessidade futura. Disponível ao próprio solicitante enquanto pendente.
- Cancelamento: `PATCH /solicitacoes/:id/cancelar`, com confirmação e motivo de até 500 caracteres. A operação atualiza a viagem vinculada e os históricos.

Os indicadores `pode_editar` e `pode_cancelar` orientam a apresentação da tela. O servidor continua validando toda mutação; esses campos não concedem autorização.

A gestão da fila institucional, incluindo aprovar, recusar e cancelar, exige `solicitacoes:gerenciar` e `viagens:gerenciar`. O Administrador e o Gestor de Frota recebem as duas permissões por padrão. Pelo detalhe, o solicitante, o responsável pelo setor e o gestor podem abrir `/viagens/:id` conforme o mesmo escopo de leitura da solicitação. O acompanhamento mostra a rota planejada, o histórico da solicitação e, quando houver atribuição, o status da viagem, o veículo e o motorista.

Para um perfil personalizado gerenciar a fila institucional, conceda as duas permissões em **Usuários e permissões**.

A migration `1794300000000_request-categories-catalog.sql` cria o catálogo de categorias e vincula as solicitações existentes, preservando categorias legadas. A migration `1794400000000_normalize-request-sector.sql` converte o setor da solicitação para `setor_id` e conserva um nome legado apenas quando não foi possível associar a linha ao catálogo.

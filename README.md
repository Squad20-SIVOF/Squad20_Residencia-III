# SIVOF — Sistema Integrado de Gestão de Frota e Verificação de Óbito

Aplicação web para gestão de frota, solicitações e execução de viagens institucionais, atendimentos SVO e operação diária dos motoristas. Este README descreve o código da branch `main`; ambiente publicado, permissões de infraestrutura e configuração do banco devem ser conferidos separadamente.

## Visão geral

| Componente    | Tecnologia                                         | Responsabilidade                                                                      |
| ------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| SIVOF Manager | React, TypeScript, Vite, SCSS, Leaflet             | Painel administrativo, cadastros, solicitações, SVO, relatórios e monitoramento       |
| SIVOF Driver  | React, TypeScript, Vite, PWA                       | Viagens atribuídas, leituras do hodômetro, localização, vistorias e abastecimentos    |
| API           | Node.js 24, Express 5, TypeScript                  | Autenticação, RBAC, regras de negócio e integração com PostgreSQL e serviços de mapas |
| Banco         | PostgreSQL (Neon nos ambientes publicados)         | Dados operacionais e migrations versionadas                                           |
| Mapa e rotas  | Leaflet/OpenStreetMap, Nominatim, OSRM ou Geoapify | Busca de endereço, cálculo de rota e visualização                                     |

Os dois frontends compartilham componentes e serviços em `frontend/src`, mas têm entrada, build e publicação próprios. O app do motorista é mobile-first e online-first; a instalação PWA não mantém dados de operação disponíveis offline.

## Executar tudo com Docker

Requisitos: Docker Desktop/Engine com Compose v2. O stack local inclui PostgreSQL isolado, aplicação das migrations, API e os dois frontends. O `.env` local não é passado inteiro para os containers e a conexão Neon não é usada por esse fluxo.

```powershell
docker compose up --build -d
docker compose ps
```

Abra o Manager em `http://localhost:4173` e o Driver em `http://localhost:4175`. Ambos encaminham `/api` para o backend; a API fica em `http://localhost:3001/health`. O primeiro build instala dependências. O banco guarda os dados no volume `sivof-db-data` e as migrations rodam antes da API. Essas portas Docker são diferentes das portas padrão do Vite e da API local para poder executar os dois ambientes ao mesmo tempo.

Para preparar o Nominatim e o OSRM dentro do Docker com o recorte de Sergipe, execute `./infra/routing/setup.ps1` no PowerShell ou `./infra/routing/setup.sh` no Linux/macOS. O script baixa os dados do mapa, processa a malha e inicia o stack completo com os perfis `local-geocoder` e `local-routing`. O primeiro preparo baixa centenas de MB e o primeiro carregamento do Nominatim pode demorar; acompanhe os logs antes de testar busca de endereços.

```powershell
docker compose --profile local-geocoder --profile local-routing ps
docker compose --profile local-geocoder --profile local-routing logs -f nominatim
```

As portas são ligadas somente a `127.0.0.1`. `docker compose down` preserva o banco e os dados importados; `docker compose down -v` também apaga os volumes persistentes. Veja [Docker e serviços locais](docs/DOCKER.md) e o [setup dos mapas](infra/routing/README.md) para requisitos, configuração e comandos de diagnóstico.

Para rodar os testes de navegador dentro do Docker sem interromper os apps: `docker compose --profile e2e run --build --rm e2e`.

## Módulos do projeto (épicos)

| Módulo                      | Escopo implementado no código                                                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Acessos e usuários          | Login por sessão, perfis, permissões RBAC, associação de motorista e setor, escopo por setor                                              |
| Frota e cadastros           | Veículos, motoristas, fornecedores, multas, fotos de veículos, vínculos e disponibilidade                                                 |
| Solicitações institucionais | Criar, editar, aprovar, recusar, cancelar, histórico, categorias, setores e agendamento com conflito de disponibilidade                   |
| SVO                         | Atendimento interno, link público de uso único, triagem externa, análise, despacho automático SVO/coringa e acompanhamento pelo motorista |
| Viagens e Driver            | Atribuição, transições de status, QR/vínculo temporário por sessão, hodômetro com ou sem foto, GPS da última posição e vistoria           |
| Abastecimento e manutenção  | Lançamentos no Manager/Driver, cartões e limites mensais, manutenções e multas                                                            |
| Gestão e comunicação        | Dashboard, relatórios, notificações, alertas operacionais e alertas por e-mail configuráveis                                              |
| Rotas e mapas               | Sugestões de endereço, preview com geometria/distância/duração, mapas de viagem e localização do motorista                                |

O controle de acesso é validado na API e nas rotas da interface. A navegação visível não substitui a autorização do backend. Consulte [manual do usuário](docs/MANUAL-DO-USUARIO.md) e [fluxo SVO](docs/SVO-FLOW.md) para os procedimentos operacionais.

## Fluxos principais

### Solicitação institucional

1. O solicitante escolhe endereços de Sergipe, seleciona sugestões e calcula o preview.
2. O backend salva uma rota temporária e devolve identificador, geometria e métricas.
3. O solicitante envia o pedido; a API valida a rota, período, setor e permissões.
4. A gestão aprova/recusa ou atribui veículo e motorista disponíveis; o solicitante acompanha o histórico e as decisões.

### Atendimento SVO

- Registro interno com encaminhamento automático tenta associar motorista SVO/coringa e veículo exclusivo SVO na mesma operação transacional.
- O link externo não requer login, é de uso único e expira em 24 horas. A solicitação externa passa pela fila de análise; a aprovação tenta o despacho automático.
- Se não houver recursos elegíveis, a solicitação externa permanece registrada para nova tentativa. No registro interno com despacho obrigatório, a falta de recursos impede a criação.
- Dados fictícios preenchem o formulário para demonstração; a confirmação grava dados na base configurada.

### Execução pelo motorista

O motorista consulta viagens atribuídas, identifica o veículo autorizado, registra quilometragem inicial/final (com foto ou confirmação manual), atualiza status, compartilha posição durante a execução e registra vistorias/abastecimentos conforme as permissões.

## Arquitetura e pastas

```text
frontend/
  apps/gestor/                 # entrada do Manager
  apps/motorista/              # entrada PWA do Driver
  src/pages/                   # módulos e telas do Manager
  src/apps/motorista/          # fluxos do Driver
  src/service/                 # cliente HTTP e autenticação
backend/
  src/app.ts                   # montagem da API e middlewares
  src/auth/                    # login, sessão, usuários e permissões
  src/routes/                  # contratos HTTP por módulo
  src/controller/              # adaptação HTTP
  src/service/                 # regras de aplicação e integrações
  src/models/                  # acesso a dados e transações
  migrations/                  # schema e evolução versionados
infra/routing/                 # Docker e scripts locais Nominatim/OSRM
docker-compose.yaml            # stack local: PostgreSQL, migrations, API e apps
docs/                          # guias de operação, módulos, deploy e integrações
Mapa-de-Rotas/                 # app de referência/experimento de monitoramento
```

O fluxo de backend é `rota → autenticação/autorização → controller → service → model/banco`. Regras transacionais usam PostgreSQL. `outbox_events` registra eventos na mesma transação de operações relevantes, mas o relay e consumidores assíncronos ainda não estão implementados.

## API HTTP

O prefixo abaixo é `/api` no Vite local. Em produção, `VITE_API_URL` aponta diretamente para a API. Rotas protegidas usam `Authorization: Bearer <sessão>` e permissões RBAC. O endpoint de saúde e os formulários de link SVO público não exigem sessão.

| Grupo                 | Endpoints (métodos e caminhos relativos)                                                                                                                                                                                                                                        | Uso                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Saúde                 | `GET /health`                                                                                                                                                                                                                                                                   | Estado básico da API; não comprova conectividade completa com banco/provedores |
| Autenticação          | `POST /auth/login`, `GET /auth/me`, `PUT /auth/profile`, `POST /auth/password`, `POST /auth/logout`                                                                                                                                                                             | Sessão, perfil e alteração autenticada de senha                                |
| Veículos              | `GET/POST /vehicles`, `GET/PUT/DELETE /vehicles/:id`, `GET /vehicles/disponiveis`, `GET /vehicles/vinculos-qr-ativos`, `GET /vehicles/:id/trips`, `GET /vehicles/km/:id`                                                                                                        | Cadastro, disponibilidade, viagens e vínculo QR temporário                     |
| Motoristas            | `GET/POST /drivers`, `GET/PUT/DELETE /drivers/:id`                                                                                                                                                                                                                              | Cadastro e consulta                                                            |
| Usuários              | `/usuarios` (GET/POST); `GET /usuarios/setores-opcoes`, `GET /usuarios/motoristas-opcoes`, `PUT /usuarios/:id/setor`, `PUT /usuarios/:id/motorista`, `GET /usuarios/permissoes`, `GET /usuarios/auxiliares`, `PUT /usuarios/:id/permissoes`, `POST/DELETE /usuarios/:id/perfis` | Contas, vínculo e delegação de acessos                                         |
| Perfis                | `GET/POST /perfis`, `GET/PUT/DELETE /perfis/:id`                                                                                                                                                                                                                                | CRUD de perfil e permissões                                                    |
| Solicitações          | `GET/POST /solicitacoes`, `GET/PUT /solicitacoes/:id`, `GET /solicitacoes/opcoes`, `PATCH /solicitacoes/:id/aprovar`, `/recusar`, `/cancelar`                                                                                                                                   | Pedidos institucionais e decisões                                              |
| Rotas                 | `POST /viagens/rotas/enderecos`, `POST /viagens/rotas/planejar`                                                                                                                                                                                                                 | Geocodificação e preview real de rota                                          |
| Viagens               | `GET /viagens/acompanhamento`, `GET /viagens/historico`, `PATCH /viagens/:id/status`, `GET /viagens/compartilhamento/sugestoes`, `POST /viagens/compartilhamento/agendar`                                                                                                       | Monitoramento, transições e viagens compartilhadas                             |
| Driver                | `/motorista/resumo`, `/motorista/viagens`, `/motorista/viagens/:id`, `POST /motorista/viagens/:id/iniciar`, `/finalizar`, `PUT /motorista/viagens/:id/localizacao`, `/motorista/veiculo-sessao` (GET/POST/DELETE)                                                               | Viagens próprias, odômetro, GPS e QR por sessão                                |
| SVO                   | `/svo/atendimentos` (GET/POST), `/svo/recursos`, `/svo/atendimentos/:id`, ações `aprovar`, `aprovar-automaticamente`, `recusar`, `cancelar`; `/svo/links` (POST/DELETE)                                                                                                         | Gestão e despacho de atendimentos                                              |
| SVO público           | `GET/POST /public/svo/:token`, `POST /public/svo/:token/enderecos`                                                                                                                                                                                                              | Formulário externo limitado por token e rate limit                             |
| Fornecedores e multas | CRUD em `/fornecedores` e `/multas`; `GET /multas/opcoes`                                                                                                                                                                                                                       | Cadastros operacionais                                                         |
| Manutenção            | CRUD em `/maintance`                                                                                                                                                                                                                                                            | Manutenções (o caminho `/maintance` mantém a grafia histórica da API)          |
| Abastecimentos        | CRUD em `/abastecimentos`; `GET /abastecimentos/opcoes`; `/abastecimentos/cartoes` (GET/POST/PUT); `POST /motorista/abastecimentos`, `GET /motorista/abastecimentos/opcoes` e `/resumo`                                                                                         | Lançamentos e cartões                                                          |
| Vistorias             | `GET/POST /motorista/vistorias`                                                                                                                                                                                                                                                 | Checklist vinculado ao motorista                                               |
| Notificações          | CRUD em `/notification`, `GET /notification/decisoes-de-viagem`                                                                                                                                                                                                                 | Alertas de operação e decisões ao solicitante                                  |
| Relatórios            | `GET /relatorios/viagens`, `/manutencoes`, `/combustivel`, `/motoristas`, `/vistorias`                                                                                                                                                                                          | Consultas agregadas conforme acesso                                            |
| Outros                | `/obitos` CRUD e `GET /viagens/:id/obitos`; `/configuracoes/frota` GET/PUT; `/alerts/resume`                                                                                                                                                                                    | Registros de óbito associados a viagens, configuração e resumo de alertas      |

Os métodos `DELETE` de cadastros seguem as regras específicas de cada model; confira o módulo correspondente antes de assumir que toda remoção é soft delete. As permissões efetivas são definidas em `backend/src/auth/permissions.ts` e no middleware de autorização.

## Frontend e comandos

Requisitos: Node conforme `backend/.nvmrc` (Node 24 para API) e npm. Instale dependências separadamente nas pastas `frontend` e `backend`.

```bash
cd backend
npm ci
npm run dev
```

Em outro terminal:

```bash
cd frontend
npm ci
npm run dev
```

| Aplicação | URL local               | Build                     |
| --------- | ----------------------- | ------------------------- |
| Manager   | `http://localhost:5173` | `npm run build:gestor`    |
| Driver    | `http://localhost:5175` | `npm run build:motorista` |

O Vite encaminha `/api/*` para `http://127.0.0.1:3000` e remove o prefixo `/api`. Defina `VITE_API_URL` para usar outra API. CORS deve permitir as origens exatas dos apps publicados.

## Acesso pelo celular na rede local

Com o backend disponível na porta 3000, execute no diretório `frontend`:

```sh
npm run dev
```

Configure `frontend/.env.local` com `VITE_API_URL=/api`. O Vite encaminha
as chamadas `/api` ao backend local, tanto no gestor quanto no motorista.
Para hospedagem, configure `VITE_API_URL` com a URL pública da API.

No celular conectado ao mesmo Wi-Fi do computador, abra:

- Gestor: `http://IP-DO-COMPUTADOR:5173`
- Motorista: `http://IP-DO-COMPUTADOR:5175`

Use `hostname -I` no computador para consultar o IP da rede local.
Mantenha o computador e os servidores ligados.
### Principais telas

O Manager usa rotas protegidas pelo perfil/permissões: `/login`, `/`, `/veiculos`, `/motoristas`, `/fornecedores`, `/multas`, `/manutencoes`, `/abastecimentos`, `/abastecimentos/cartoes`, `/viagens`, `/viagens/solicitar`, `/viagens/solicitacoes`, `/viagens/minhas-solicitacoes`, `/viagens/monitoramento`, `/viagens/compartilhamento`, `/viagens/atendimento-svo`, `/relatorios`, `/configuracoes-frota`, `/usuarios`, `/perfil` e `/notificacoes`. Há rotas filhas para detalhes, edição e atribuição. O formulário externo SVO é `/svo/externo/:token` e não exige login.

O Driver tem navegação mobile para resumo, viagens, detalhe/execução, seleção do veículo da sessão via QR, vistorias e abastecimento. A rota `/checklist` abre o fluxo de vistoria. Consulte `frontend/src/App.tsx` e `frontend/src/apps/motorista/` para a tabela completa de rotas e guards.

### Configuração de ambiente

Copie `.env.example` para `.env` na raiz e preencha os dados localmente. Nunca versione `.env`, senha, token, URL de conexão Neon ou chave de provedor.

| Variável                                              | Finalidade                                                |
| ----------------------------------------------------- | --------------------------------------------------------- |
| `DATABASE_URL` ou `DB_*`                              | Conexão PostgreSQL                                        |
| `PORT` / `BACKEND_PORT`                               | Porta da API (local padrão 3000)                          |
| `CORS_ORIGINS`                                        | Origens autorizadas, separadas por vírgula                |
| `VITE_API_URL`                                        | Base da API no frontend (`/api` no desenvolvimento local) |
| `ROUTING_PROVIDER`                                    | `gateway` (Nominatim/OSRM) ou `geoapify`                  |
| `GEOCODING_BASE_URL`                                  | Serviço compatível com API Nominatim                      |
| `ROUTING_ENGINE_URL`                                  | Serviço compatível com API OSRM                           |
| `DOCKER_GEOCODING_BASE_URL` / `DOCKER_ROUTING_ENGINE_URL` | Endereços dos provedores vistos de dentro dos containers Docker |
| `ROUTING_TIMEOUT_MS` / `ROUTING_USER_AGENT`           | Timeout e identificação de requisições de geocoding       |
| `ROUTING_SERVICE_TOKEN`                               | Token opcional para gateway próprio HTTPS                 |
| `GEOAPIFY_API_KEY`                                    | Obrigatória somente para o provedor Geoapify              |
| `EMAIL_ALERTS_ENABLED`, `BREVO_API_KEY`, `EMAIL_FROM` | Envio opcional de alertas por e-mail                      |

Consulte comentários no `.env.example` antes de trocar o provedor. O Nominatim público é uma opção leve de desenvolvimento sujeita a limites e disponibilidade; não é uma infraestrutura garantida pelo projeto.

## Banco, migrations e dados de demonstração

```bash
cd backend
npm run migrate:up
```

O deploy da API não aplica migrations automaticamente. Confirme o ambiente/branch do PostgreSQL antes de executar. Não rode migrations destrutivas nem testes de integração que limpam `public` contra a base compartilhada.

O seed de demonstração SVO é explícito e não faz parte do start de produção:

```bash
cd backend
npm run seed:svo-demo
```

O script `npm run import:fleet` também importa dados de frota; revise a planilha e a conexão de destino antes de executá-lo. Não use dados fictícios como cadastro real.

## Mapas, endereço e GPS

- O mapa de interface usa Leaflet e tiles OpenStreetMap/CARTO; requer internet e atribuição dos provedores.
- A sugestão de endereço é feita pelo backend, restrita a Sergipe. No modo `gateway`, Nominatim resolve coordenadas e OSRM calcula o caminho rodoviário, geometria, distância e duração estimada.
- O modo `geoapify` requer `GEOAPIFY_API_KEY` configurada no backend. A chave não deve ser exposta ao browser.
- No deploy, Cloudflare Pages aponta para o backend no Render; configure `ROUTING_PROVIDER=geoapify` e `GEOAPIFY_API_KEY` como segredo no serviço do Render. A busca e o cálculo publicados não dependem do Docker local. O Compose usa variáveis `DOCKER_*` separadas; veja [o guia de publicação](docs/DEPLOY.md#busca-de-endereços-e-cálculo-de-rotas).
- Para desenvolvimento local com os serviços Docker de Sergipe, configure o backend no host com `GEOCODING_BASE_URL=http://127.0.0.1:8080` e `ROUTING_ENGINE_URL=http://127.0.0.1:5000`. O setup inicia Nominatim e OSRM dentro do Docker; a busca local não usa Geoapify.
- A prévia é temporária e a solicitação persiste a rota associada. Uma rota calculada não representa GPS/telemetria.
- O GPS do Driver usa a permissão de localização do navegador/celular e envia posição durante a viagem; não depende de Geoapify ou do Docker local. O backend mantém a última localização. O dashboard consulta a API por polling: não há WebSocket nem histórico completo de trilha implementados.
- O registro do evento na outbox é transacional, porém a entrega a consumidores/relay ainda está pendente.

O setup de mapas locais está em [infra/routing/README.md](infra/routing/README.md); arquitetura e privacidade estão em [docs/ROTEAMENTO-ORIENTADO-A-EVENTOS.md](docs/ROTEAMENTO-ORIENTADO-A-EVENTOS.md). A rota precisa ser validada operacionalmente no ambiente publicado, pois saúde HTTP da API não garante disponibilidade dos provedores de geocodificação/OSRM.

## Hospedagem

| Serviço | Endereço de referência                                                        |
| ------- | ----------------------------------------------------------------------------- |
| Manager | [frotamanager-gestor.pages.dev](https://frotamanager-gestor.pages.dev/)       |
| Driver  | [frotamanager-motorista.pages.dev](https://frotamanager-motorista.pages.dev/) |
| API     | [frotamanager-api.onrender.com](https://frotamanager-api.onrender.com/health) |
| Banco   | Neon PostgreSQL, acessível pelo backend                                       |

Os endereços indicam a configuração documentada, não o resultado de um health check feito por este README. O processo de publicação, secrets e validação está em [docs/DEPLOY.md](docs/DEPLOY.md). Verifique commit/estado do deploy e migrations separadamente.

## Testes de integração PostgreSQL

A suíte de fluxo de viagens é opt-in e usa somente `TRIP_TEST_DATABASE_URL`.
Ela aplica migrations e limpa tabelas em `public`; no Neon, use uma branch
descartável separada da branch usada pela aplicação. Defina
`TRIP_TEST_NEON_HOST_CONFIRM` com o hostname exato dessa branch antes de executar
`npm run test -- --runInBand src/models/tripStatus.integration.test.ts` no
diretório `backend`. Não use o endpoint da branch principal.
## Qualidade e validação

```bash
# frontend
cd frontend
npm run check
npm run test:e2e

# backend
cd ../backend
npm run ci
npm run build
```

`npm run check` no frontend executa lint, TypeScript, testes unitários e build. `npm run ci` no backend executa formatação, lint, tipos e testes. A suíte de integração PostgreSQL é opt-in, aplica migrations e limpa tabelas em `public`; use uma branch Neon descartável indicada por `TRIP_TEST_DATABASE_URL`, nunca a base principal. Veja os detalhes em [docs/DEPLOY.md](docs/DEPLOY.md).

## Documentação por assunto

- [Manual do usuário](docs/MANUAL-DO-USUARIO.md)
- [Fluxo SVO](docs/SVO-FLOW.md)
- [Solicitações e integração](docs/REQUESTS-INTEGRATION.md)
- [Agendamento e conflitos](docs/REQUEST-SCHEDULING.md)
- [Integração CRUD](docs/CRUD-INTEGRATION.md)
- [Fornecedores e multas](docs/CADASTROS-FORNECEDORES-MULTAS.md)
- [Importação da frota](docs/FLEET-DATA-IMPORT.md)
- [Roteamento orientado a eventos](docs/ROTEAMENTO-ORIENTADO-A-EVENTOS.md)
- [Integração mobile](docs/MOBILE-INTEGRATION.md)
- [Alertas por e-mail](docs/EMAIL-ALERTS.md)
- [Publicação, CORS e migrations](docs/DEPLOY.md)
- [Docker e serviços locais](docs/DOCKER.md)
- [Setup local Nominatim/OSRM](infra/routing/README.md)

> **Estado dos gaps conhecidos:** consumidores/relay da outbox, WebSocket e trilha histórica de GPS ainda não estão implementados. Recuperação de senha automatizada e relatório de consumo médio km/L também não estão disponíveis. Sugestões de endereço e localização SVO podem ser aproximadas; confirme o ponto no mapa antes de registrar. Provedores de rota dependem de disponibilidade externa, então valide o preview no ambiente antes de uma demonstração.

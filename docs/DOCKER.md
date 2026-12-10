# Ambiente Docker

O Compose da raiz sobe o ambiente integrado de desenvolvimento local. Ele não aponta para Neon: banco e migrations usam um PostgreSQL isolado em volume Docker.

## Pré-requisitos

- Docker Desktop no Windows ou Docker Engine no Linux/macOS.
- Docker Compose v2.
- Para o stack básico, conexão à internet para baixar as imagens e construir os apps.
- Para mapas próprios de Sergipe, espaço em disco adicional e tempo para baixar/processar os dados OSM.

## Iniciar a aplicação

Na raiz do repositório:

```sh
docker compose up --build -d
docker compose ps
docker compose logs -f backend
```

| Serviço | Endereço local |
| --- | --- |
| SIVOF Manager | <http://localhost:4173> |
| SIVOF Driver | <http://localhost:4175> |
| Saúde da API | <http://localhost:3001/health> |
| PostgreSQL | `127.0.0.1:5432` |

Os containers do frontend servem os builds estáticos com Nginx e encaminham `/api/*` para o serviço `backend`, removendo o prefixo `/api`, como o Vite faz no desenvolvimento. A etapa `migrate` espera o banco ficar saudável; o backend só inicia quando as migrations terminam com sucesso.

O projeto requer Node 24 para os builds. As imagens de Manager e Driver são construídas do mesmo Dockerfile paramétrico, mas mantêm builds e containers separados.

## Banco e dados

O banco local usa o volume `sivof-db-data`, usuário `sivof` e base `sivof_dev`. A senha `sivof_local_only` existe apenas para esse ambiente local. Os valores estão declarados no Compose e não devem ser reutilizados fora da máquina local.

O Compose não lê `DATABASE_URL`, `DB_*` ou `env_file` do `.env` raiz; portanto, um `.env` que contenha a URL Neon não altera o destino das migrations nem da API local. O arquivo é consultado apenas para variáveis explicitamente interpoladas pelo Compose, como configurações dos provedores de rotas, alertas ou portas. Para personalizar os ports publicados, use `DOCKER_API_PORT`, `DOCKER_MANAGER_PORT` e `DOCKER_DRIVER_PORT`.

Os comandos `docker compose down` e `docker compose stop` preservam os dados. Para recriar o banco local do zero, `docker compose down -v` apaga o volume PostgreSQL e os dados importados do Nominatim. Isso não altera a Neon.

Para criar uma conta de administrador local, defina `ADMIN_EMAIL`, `ADMIN_PASSWORD` e opcionalmente `ADMIN_NAME` em `.env`, então execute:

```sh
docker compose --profile tools run --rm tools
```

O perfil `tools` executa o script já existente `admin:create` contra o banco Docker. As credenciais não devem ser documentadas nem adicionadas ao Git.

## Pesquisa e cálculo de rotas

O modo básico do Compose usa Nominatim e OSRM públicos. Para não depender desses serviços externos durante a demonstração local, o setup de Sergipe inicia os dois motores dentro do Docker. Ele não usa Geoapify nem precisa de chave comercial. O Compose mantém variáveis separadas para os serviços locais: `DOCKER_GEOCODING_BASE_URL=http://nominatim:8080` e `DOCKER_ROUTING_ENGINE_URL=http://osrm:5000`.

Na raiz do repositório, execute o script adequado ao seu sistema:

```powershell
./infra/routing/setup.ps1
```

```sh
./infra/routing/setup.sh
```

O setup baixa o mapa do Nordeste e o limite do IBGE, recorta Sergipe, processa o grafo de ruas do OSRM e inicia o stack de aplicação junto com Nominatim e OSRM. A busca de endereços usa o Nominatim local; o cálculo da rota usa OSRM local. Os arquivos de mapa ficam em `infra/routing/data/` e são ignorados pelo Git. O PostgreSQL e o índice do Nominatim ficam em volumes Docker persistentes.

A primeira execução baixa centenas de MB e processa a malha viária; depois, o Nominatim importa os dados e pode levar um tempo até responder. Acompanhe esse passo:

```sh
docker compose --profile local-geocoder --profile local-routing logs -f nominatim
```

Se o dataset já foi gerado e você iniciar os perfis manualmente, configure as URLs internas no `.env`:

```dotenv
DOCKER_GEOCODING_BASE_URL=http://nominatim:8080
DOCKER_ROUTING_ENGINE_URL=http://osrm:5000
```

Então suba os perfis locais:

```sh
docker compose --profile local-geocoder --profile local-routing up --build -d
```

Quando o import terminar, valide os serviços:

```powershell
Invoke-RestMethod -TimeoutSec 15 "http://127.0.0.1:8080/search?q=Aracaju%2C%20Sergipe&format=jsonv2&limit=1"
Invoke-RestMethod -TimeoutSec 15 "http://127.0.0.1:5000/route/v1/driving/-37.0628,-10.9091;-37.0545,-10.9111?overview=false"
```

O backend acessa os containers pelos nomes DNS internos `nominatim` e `osrm`. Se a porta local 5000 estiver ocupada, o script publica o OSRM local na 5001 para o host, mas mantém a comunicação interna pela porta 5000.

Geoapify fica para o deploy Cloudflare/Render: o backend hospedado usa `ROUTING_PROVIDER=geoapify` e `GEOAPIFY_API_KEY` configuradas como segredo no Render. Essa configuração é independente dos perfis Docker e continua funcionando com o computador local desligado. Veja [o guia de publicação](DEPLOY.md#busca-de-endereços-e-cálculo-de-rotas).

O stack básico sem dataset usa Nominatim e OSRM públicos. Depois de preparar o mapa com o setup acima, os perfis locais configuram a API para acessar os containers e deixam de usar esses serviços públicos.

## Comandos úteis

```sh
docker compose logs -f
docker compose ps
docker compose restart backend
docker compose down
```

Para rebuild depois de alterar código ou dependências:

```sh
docker compose up --build -d
```

Para executar a suíte de navegador em um container Playwright separado, sem parar o stack principal:

```sh
docker compose --profile e2e run --build --rm e2e
```

O comando roda os cenários do Manager em desktop e mobile e do Driver em mobile; os endpoints são simulados pelos próprios testes. O container de testes é removido ao terminar.

## Segurança e limites

- Portas locais são vinculadas a `127.0.0.1`; o stack não é uma configuração de produção.
- Não copie senhas, tokens, URL Neon ou chaves de serviço para Dockerfiles, imagens ou documentação.
- O Compose local não usa nem recebe chave Geoapify. No deploy, essa chave fica somente nas variáveis secretas do backend Render.
- O stack local de Nominatim/OSRM requer o dataset de Sergipe e usa tiles externos para a visualização do mapa.
- O Compose não executa seeds fictícios automaticamente. A criação de dados demonstrativos continua sendo uma ação explícita.
- Deploy publicado continua usando a infraestrutura configurada no provedor; este Compose não atualiza Pages, Render ou Neon.

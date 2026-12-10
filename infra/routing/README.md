# Roteamento de Sergipe

## Alternativas para demonstração

O backend aceita dois modos. O formulário **Solicitar Veículo** usa o mesmo fluxo
de seleção de endereços, cálculo e exibição da rota nos dois modos.

| Modo | Variáveis no backend |
| --- | --- |
| Geoapify | `ROUTING_PROVIDER=geoapify` e `GEOAPIFY_API_KEY` |
| Gateway próprio | `ROUTING_PROVIDER=gateway`, `GEOCODING_BASE_URL`, `ROUTING_ENGINE_URL` e `ROUTING_SERVICE_TOKEN` |

No Render, configure a chave Geoapify como variável de ambiente do backend.
O modo gateway também é o padrão quando `ROUTING_PROVIDER` está ausente.
Reinicie a API após trocar o modo. Use endereços públicos de Sergipe para os testes
da demonstração, como Shopping Jardins e Shopping RioMar, em Aracaju. Se demonstrar
o Atendimento SVO no modo Geoapify, use dados fictícios, pois a busca desse
formulário também encaminha o endereço de remoção ao provedor configurado.

## Hospedagem em uma VM Linux

O gateway HTTPS serve Nominatim e OSRM com o recorte de Sergipe. As portas dos serviços ficam dentro da rede Docker. O mapa e o GPS do motorista continuam passando pelo frontend e pela API do projeto.

1. Use uma VM `amd64` ou `arm64` com Docker Engine e Compose v2.24.4 ou mais recente. Reserve 6 GB de RAM e espaço para a importação. No OCI, a família `VM.Standard.A1.Flex` tem até 2 OCPUs e 12 GB de RAM dentro do Always Free, sujeito à capacidade na região da conta e à retomada de VMs ociosas. As imagens escolhidas têm versões para as duas arquiteturas. [Oracle Always Free](https://docs.oracle.com/pt-br/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Imagens do OSRM](https://github.com/project-osrm/osrm-backend/pkgs/container/osrm-backend) · [Imagens do Nominatim](https://hub.docker.com/r/mediagis/nominatim/tags)
2. Aponte um hostname público para o IP da VM e libere TCP 80 e 443 no firewall e na rede do provedor. O Caddy solicita e renova o certificado pelo domínio. [HTTPS automático do Caddy](https://caddyserver.com/docs/automatic-https)
3. Na raiz do checkout da VM, troque `rotas.seudominio.org` pelo seu hostname e rode:

   ```bash
   (
     umask 077
     set -o noclobber
     printf 'ROUTING_HOST=%s\nROUTING_SERVICE_TOKEN=%s\n' \
       'rotas.seudominio.org' "$(openssl rand -hex 32)" > infra/routing/.env
   )
   bash infra/routing/setup-hosted.sh
   ```

O script baixa o mapa da Geofabrik e a malha do IBGE, recorta Sergipe e prepara a rede de automóveis. Publica o dataset somente após a preparação terminar e verifica os arquivos antes de reutilizá-los. Os dados e o token da VM ficam fora do Git. O Nominatim importa o recorte no primeiro início e mantém o banco em volume persistente.

Após a importação, valide o hostname e os dois serviços com endereços públicos de exemplo:

```bash
source infra/routing/.env
curl -sS -o /dev/null -w '%{http_code}\n' "https://$ROUTING_HOST/geocoding/search"
# Esperado: 401 sem o token.
printf 'Authorization: Bearer %s\n' "$ROUTING_SERVICE_TOKEN" | \
  curl -fsS -H @- --get "https://$ROUTING_HOST/geocoding/search" \
  --data-urlencode 'q=Aracaju, Sergipe' --data 'format=jsonv2&limit=1'
printf 'Authorization: Bearer %s\n' "$ROUTING_SERVICE_TOKEN" | \
  curl -fsS -H @- \
  "https://$ROUTING_HOST/routing/route/v1/driving/-37.0628,-10.9091;-37.0545,-10.9111?overview=false"
```

No ambiente privado do backend no Render, configure `GEOCODING_BASE_URL=https://rotas.seudominio.org/geocoding`, `ROUTING_ENGINE_URL=https://rotas.seudominio.org/routing` e `ROUTING_SERVICE_TOKEN` com o mesmo segredo da VM. Em seguida, calcule uma rota pelo fluxo **Solicitar veículo**. O gateway aceita somente as duas operações de consulta e remove o cabeçalho de autorização antes de encaminhar aos motores.

Para consultar os serviços ou acompanhar a importação:

```bash
docker compose --project-name sivof-routing-hosted --profile local-geocoder --profile local-routing \
  --env-file infra/routing/.env -f infra/routing/compose.yaml \
  -f infra/routing/compose.hosted.yaml logs --tail 50 nominatim caddy osrm
```

## Setup local

O modo de teste pode usar as APIs públicas do Nominatim e do OSRM, sem executar containers. Assim, evita importar os dados do mapa localmente. As APIs são gratuitas, têm capacidade limitada, podem enviar endereços e coordenadas a serviços externos e não oferecem garantia de disponibilidade. O backend limita cada integração pública a uma chamada por segundo e mantém cache em memória para geocodificação. Use apenas para desenvolvimento e testes; não dependa dos servidores de demonstração em produção. Confira as [regras do Nominatim](https://operations.osmfoundation.org/policies/nominatim/) e as [regras do servidor de demonstração OSRM](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server).

Para desenvolvimento rápido sem Docker, a API também pode consultar Nominatim e OSRM públicos; esse modo tem limites e disponibilidade externa. O setup completo descrito abaixo executa Nominatim e OSRM em containers. A Geofabrik publica o recorte OpenStreetMap do Nordeste, atualmente com aproximadamente 426 MB; o setup usa a malha oficial do IBGE para recortar somente Sergipe. Os dados derivados ficam fora do Git.

## Iniciar

Abra o Docker Desktop e aguarde o Engine ficar pronto. Na raiz do reposititorio, rode:

```powershell
./infra/routing/setup.ps1
```

O script prepara o recorte de Sergipe, prepara a rede OSRM com o perfil de carro e inicia o stack completo da raiz (banco, migrations, backend, Manager, Driver, Nominatim e OSRM). A primeira importação do Nominatim leva tempo; acompanhe o log antes de testar a pesquisa de endereços.

Para acompanhar a importação longa do Nominatim local:

```powershell
docker compose --profile local-geocoder --profile local-routing logs -f nominatim
```

Depois de gerado o mapa, se for iniciar manualmente em vez de usar o script, configure no `.env` as URLs internas do Docker e suba os perfis:

```dotenv
DOCKER_GEOCODING_BASE_URL=http://nominatim:8080
DOCKER_ROUTING_ENGINE_URL=http://osrm:5000
```

```powershell
docker compose --profile local-geocoder --profile local-routing up --build -d
```

Os arquivos OSM, o limite estadual e dados derivados ficam em `infra/routing/data/`, ignorados pelo Git. O PostgreSQL interno do Nominatim e o arquivo flatnode ficam em volumes Docker persistentes. As portas locais ficam expostas somente em `127.0.0.1`. Rotas que tentem sair de Sergipe podem nao ser calculadas, pois a malha local termina no limite estadual.

## Recursos locais

O Compose limita o Nominatim a 3 GB de RAM e 2 CPUs, com um thread de importacao e um worker HTTP. O OSRM usa no maximo 512 MB de RAM, uma CPU e um thread. Os limites de RAM sao tetos, nao reservas; se forem insuficientes, o container pode ser encerrado por falta de memoria. A primeira importacao demora mais com estes limites e a API so fica disponivel ao terminar.

Para evitar que o WSL2 ocupe a memoria restante do Windows, mescle estas opcoes em `%USERPROFILE%\.wslconfig` (fora do repositorio):

```ini
[wsl2]
memory=4GB
processors=2
swap=2GB

[experimental]
autoMemoryReclaim=gradual
```

Estas opcoes afetam todos os ambientes WSL2. Feche o Docker Desktop, execute `wsl --shutdown` e reabra o Docker para aplicar. Se o WSL estiver travado e nao encerrar, reinicie o Windows. Depois, aplique os limites dos containers sem apagar os volumes:

```powershell
docker compose --profile local-geocoder --profile local-routing up -d --force-recreate
```

O software e os dados OpenStreetMap nao exigem assinatura de API. A maquina local fornece armazenamento, processamento e energia. O uso dos dados requer a atribuicao OpenStreetMap.

## Consultar os servicos

Depois que a importacao do Nominatim terminar:

```powershell
Invoke-RestMethod -TimeoutSec 15 "http://127.0.0.1:8080/search?q=Aracaju%2C%20Sergipe&format=jsonv2&limit=1"
Invoke-RestMethod -TimeoutSec 15 "http://127.0.0.1:5000/route/v1/driving/-37.0628,-10.9091;-37.0545,-10.9111?overview=false"
```

Para o backend local iniciado por `npm run dev`, mantenha no `.env`:

```dotenv
GEOCODING_BASE_URL=http://127.0.0.1:8080
ROUTING_ENGINE_URL=http://127.0.0.1:5000
ROUTING_TIMEOUT_MS=8000
ROUTING_USER_AGENT=SIVOF/1.0
```

Se o backend for executado dentro de um container Docker, configure as URLs para `http://nominatim:8080` e `http://osrm:5000` e conecte os containers na mesma rede. `127.0.0.1` dentro do container aponta para o próprio container.

## Operacao

```powershell
docker compose ps
docker compose logs -f
docker compose down
```

`down` mantem os volumes persistentes; nao use `down -v` a menos que queira apagar o banco importado do Nominatim. Antes de producao, fixe versoes das imagens, planeje backups e monitoramento e configure atualizacoes dos dados OSM. O setup usa a imagem comunitaria `mediagis/nominatim-docker`; as instrucoes de Docker nao sao mantidas pelo projeto principal Nominatim.

## API e PostgreSQL locais em Docker

Para iniciar a aplicação integrada com PostgreSQL local, migrations, backend, Manager e Driver, sem baixar o mapa, rode na raiz do repositório:

```bash
docker compose up -d --build
```

Esse modo usa Nominatim e OSRM públicos para desenvolvimento. Não use essa base local para dados de produção. Para preparar o OSRM local de Sergipe e iniciar a aplicação completa, rode:

```bash
./infra/routing/setup.sh
```

No Windows, `./infra/routing/setup.ps1` prepara o mapa e inicia os serviços locais. O primeiro processamento baixa o mapa do Nordeste, recorta Sergipe e gera a malha viária; pode levar alguns minutos e requer espaço livre em disco.

Confira os serviços:

```bash
docker compose --profile local-geocoder --profile local-routing ps
curl --fail http://127.0.0.1:3001/health
curl --fail 'http://127.0.0.1:8080/search?q=Aracaju%2C%20Sergipe&format=jsonv2&limit=1'
curl --fail 'http://127.0.0.1:5000/route/v1/driving/-37.0628,-10.9091;-37.0545,-10.9111?overview=false'
```

Se a porta local `5000` já estiver em uso, o script mantém o outro serviço rodando e publica o OSRM de Sergipe em `127.0.0.1:5001`; a API da aplicação continua usando a rede interna Docker (`osrm:5000`).

A aplicação e o banco ficam disponíveis apenas no computador local. Os dados do banco ficam no volume `sivof-db-data`; `docker compose down` preserva os volumes. Use `docker compose down -v` somente se quiser apagar também o banco e os índices locais.

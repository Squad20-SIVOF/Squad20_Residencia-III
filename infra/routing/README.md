# Setup local de roteamento

Este setup executa Nominatim (geocodificacao) e OSRM (malha viaria) localmente com Docker. A Geofabrik publica o recorte OpenStreetMap do Nordeste, atualmente com aproximadamente 426 MB; o tamanho muda a cada atualizacao. O script usa a malha oficial do IBGE para recortar somente o poligono do estado de Sergipe, reduzindo os requisitos locais e mantendo os dados OSM fora do Git.

## Iniciar

Abra o Docker Desktop e aguarde o Engine ficar pronto. Na raiz do reposititorio, rode:

```powershell
./infra/routing/setup.ps1
```

O script baixa o arquivo `.osm.pbf`, baixa o limite estadual oficial do IBGE, cria o recorte de Sergipe, prepara a rede OSRM com o perfil de carro e inicia os servicos. Acompanhe a primeira importacao com:

```powershell
docker compose -f infra/routing/compose.yaml logs -f nominatim
```

Os arquivos OSM, o limite estadual e dados derivados ficam em `infra/routing/data/`, ignorados pelo Git. O PostgreSQL interno do Nominatim e o arquivo flatnode ficam em volumes Docker persistentes. As portas ficam expostas somente em `127.0.0.1`. O Nominatim local nao aplica atualizacoes OSM automaticamente; para atualizar, refaca o recorte e reimporte os dados. Rotas que tentem sair de Sergipe podem nao ser calculadas, pois a malha local termina no limite estadual.

## Validar

Depois que a importacao do Nominatim terminar:

```powershell
Invoke-RestMethod "http://127.0.0.1:8080/search?q=Aracaju%2C%20Sergipe&format=jsonv2&limit=1"
Invoke-RestMethod "http://127.0.0.1:5000/route/v1/driving/-37.0628,-10.9091;-37.0545,-10.9111?overview=false"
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
docker compose -f infra/routing/compose.yaml ps
docker compose -f infra/routing/compose.yaml logs -f
docker compose -f infra/routing/compose.yaml down
```

`down` mantem os volumes persistentes; nao use `down -v` a menos que queira apagar o banco importado do Nominatim. Antes de producao, fixe versoes das imagens, planeje backups e monitoramento e configure atualizacoes dos dados OSM. O setup usa a imagem comunitaria `mediagis/nominatim-docker`; as instrucoes de Docker nao sao mantidas pelo projeto principal Nominatim.

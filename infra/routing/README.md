# Setup local de roteamento

Este setup executa Nominatim (geocodificacao) e OSRM (malha viaria) localmente com Docker. Ele usa o recorte OpenStreetMap do Nordeste, apropriado para cobrir Sergipe e viagens interestaduais na regiao. A Geofabrik publica atualmente o recorte com aproximadamente 426 MB; o tamanho muda a cada atualizacao.

## Iniciar

Abra o Docker Desktop e aguarde o Engine ficar pronto. Na raiz do reposititorio, rode:

```powershell
./infra/routing/setup.ps1
```

O script baixa o arquivo `.osm.pbf`, prepara a rede OSRM com o perfil de carro e inicia os servicos. A primeira importacao do Nominatim pode levar horas. Acompanhe com:

```powershell
docker compose -f infra/routing/compose.yaml logs -f nominatim
```

Os arquivos OSM e dados derivados ficam em `infra/routing/data/`, ignorados pelo Git. O PostgreSQL interno do Nominatim e o arquivo flatnode ficam em volumes Docker persistentes. As portas ficam expostas somente em `127.0.0.1`.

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

`down` mantem os volumes persistentes; nao use `down -v` a menos que queira apagar o banco importado do Nominatim. Antes de producao, fixe versoes das imagens, valide requisitos de hardware, planeje backups e monitoramento e confirme o processo de atualizacao dos dados OSM. O setup usa a imagem comunitaria `mediagis/nominatim-docker`; as instrucoes de Docker nao sao mantidas pelo projeto principal Nominatim.

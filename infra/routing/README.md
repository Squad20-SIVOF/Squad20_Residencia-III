# Setup local de roteamento

O modo de teste pode usar as APIs públicas do Nominatim e do OSRM, sem executar containers. Assim, evita importar os dados do mapa localmente. As APIs são gratuitas, têm capacidade limitada, podem enviar endereços e coordenadas a serviços externos e não oferecem garantia de disponibilidade. O backend limita cada integração pública a uma chamada por segundo e mantém cache em memória para geocodificação. Use apenas para desenvolvimento e testes; não dependa dos servidores de demonstração em produção. Confira as [regras do Nominatim](https://operations.osmfoundation.org/policies/nominatim/) e as [regras do servidor de demonstração OSRM](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server).

O setup continua permitindo Nominatim próprio, caso necessário. A Geofabrik publica o recorte OpenStreetMap do Nordeste, atualmente com aproximadamente 426 MB; o setup usa a malha oficial do IBGE para recortar somente Sergipe. Os dados derivados ficam fora do Git.

## Iniciar

Abra o Docker Desktop e aguarde o Engine ficar pronto. Na raiz do reposititorio, rode:

```powershell
./infra/routing/setup.ps1
```

O script prepara o recorte de Sergipe, prepara a rede OSRM com o perfil de carro e inicia o OSRM. A geocodificação usa a API pública configurada no `.env` de desenvolvimento. Para optar por Nominatim local, inicie-o explicitamente com `docker compose --profile local-geocoder -f infra/routing/compose.yaml up -d` e configure `GEOCODING_BASE_URL=http://127.0.0.1:8080`.

Para acompanhar a importação longa do Nominatim local:

```powershell
docker compose -f infra/routing/compose.yaml logs -f nominatim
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
docker compose -f infra/routing/compose.yaml up -d --force-recreate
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
docker compose -f infra/routing/compose.yaml ps
docker compose -f infra/routing/compose.yaml logs -f
docker compose -f infra/routing/compose.yaml down
```

`down` mantem os volumes persistentes; nao use `down -v` a menos que queira apagar o banco importado do Nominatim. Antes de producao, fixe versoes das imagens, planeje backups e monitoramento e configure atualizacoes dos dados OSM. O setup usa a imagem comunitaria `mediagis/nominatim-docker`; as instrucoes de Docker nao sao mantidas pelo projeto principal Nominatim.

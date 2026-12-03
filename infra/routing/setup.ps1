$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$dataDir = Join-Path $PSScriptRoot "data"
$pbfPath = Join-Path $dataDir "nordeste-latest.osm.pbf"
$localPbfPath = Join-Path $dataDir "sergipe.osm.pbf"
$boundaryPath = Join-Path $dataDir "sergipe.geojson"
$boundaryUrl = "https://servicodados.ibge.gov.br/api/v3/malhas/estados/28?formato=application/vnd.geo+json&qualidade=intermediaria"
$pbfUrl = "https://download.geofabrik.de/south-america/brazil/nordeste-latest.osm.pbf"
$osrmImage = "ghcr.io/project-osrm/osrm-backend:latest"
$osmiumImage = "sivof/osmium-tool:local"
$composeFile = Join-Path $PSScriptRoot "compose.yaml"

Set-Location $repoRoot
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

docker info --format "{{.ServerVersion}}" | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "Docker Engine indisponivel. Abra o Docker Desktop, aguarde ficar pronto e execute este script novamente."
}

if (-not (Test-Path $pbfPath)) {
  Write-Host "Baixando o recorte OpenStreetMap do Nordeste (~426 MB; tamanho varia): $pbfUrl"
  Invoke-WebRequest -Uri $pbfUrl -OutFile $pbfPath
}

if (-not (Test-Path $boundaryPath)) {
  Write-Host "Baixando o limite oficial de Sergipe do IBGE..."
  Invoke-WebRequest -Uri $boundaryUrl -OutFile $boundaryPath
}

$mount = "${dataDir}:/data"
Write-Host "Preparando a malha viaria no OSRM (pode levar varios minutos)..."
if (-not (Test-Path $localPbfPath)) {
  Write-Host "Recortando o mapa estritamente pelo limite de Sergipe..."
  docker build -f infra/routing/osmium.Dockerfile -t $osmiumImage .
  if ($LASTEXITCODE -ne 0) { throw "Falha ao preparar o Osmium Tool." }
  docker run --rm -v $mount $osmiumImage extract --polygon /data/sergipe.geojson --strategy=smart --output=/data/sergipe.osm.pbf /data/nordeste-latest.osm.pbf
  if ($LASTEXITCODE -ne 0) { throw "Falha ao recortar o mapa pelo limite de Sergipe." }
}

docker run --rm -t -v $mount $osrmImage osrm-extract -p /opt/car.lua /data/sergipe.osm.pbf
if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-extract." }

docker run --rm -t -v $mount $osrmImage osrm-partition /data/sergipe.osrm
if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-partition." }

docker run --rm -t -v $mount $osrmImage osrm-customize /data/sergipe.osrm
if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-customize." }

Write-Host "Iniciando banco, API e OSRM local..."
$env:ROUTING_ENGINE_URL = "http://osrm:5000"
docker compose --profile local-routing -f $composeFile up -d --build
if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar os servicos de roteamento." }
$env:ROUTING_ENGINE_URL = $null

Write-Host "Setup iniciado. Confira os serviços com: docker compose --profile local-routing -f infra/routing/compose.yaml ps"

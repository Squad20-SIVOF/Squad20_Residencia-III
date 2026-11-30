$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$dataDir = Join-Path $PSScriptRoot "data"
$pbfPath = Join-Path $dataDir "nordeste-latest.osm.pbf"
$pbfUrl = "https://download.geofabrik.de/south-america/brazil/nordeste-latest.osm.pbf"
$osrmImage = "ghcr.io/project-osrm/osrm-backend:latest"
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

$mount = "${dataDir}:/data"
Write-Host "Preparando a malha viaria no OSRM (pode levar varios minutos)..."
docker run --rm -t -v $mount $osrmImage osrm-extract -p /opt/car.lua /data/nordeste-latest.osm.pbf
if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-extract." }

docker run --rm -t -v $mount $osrmImage osrm-partition /data/nordeste-latest.osrm
if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-partition." }

docker run --rm -t -v $mount $osrmImage osrm-customize /data/nordeste-latest.osrm
if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-customize." }

Write-Host "Iniciando Nominatim e OSRM. A primeira importacao do Nominatim pode demorar bastante."
docker compose -f $composeFile up -d
if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar os servicos de roteamento." }

Write-Host "Setup iniciado. Confira o progresso com: docker compose -f infra/routing/compose.yaml logs -f nominatim"

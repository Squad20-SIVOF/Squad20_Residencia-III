$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$dataDir = Join-Path $PSScriptRoot "data"
$pbfPath = Join-Path $dataDir "nordeste-latest.osm.pbf"
$pbfPartPath = Join-Path $dataDir "nordeste-latest.osm.pbf.part"
$localPbfPath = Join-Path $dataDir "sergipe.osm.pbf"
$boundaryPath = Join-Path $dataDir "sergipe.geojson"
$boundaryUrl = "https://servicodados.ibge.gov.br/api/v3/malhas/estados/28?formato=application/vnd.geo+json&qualidade=intermediaria"
$pbfUrl = "https://download.geofabrik.de/south-america/brazil/nordeste-latest.osm.pbf"
$curlImage = "curlimages/curl:8.12.1"
$osrmImage = "ghcr.io/project-osrm/osrm-backend:v26.11.0-debian"
$osmiumImage = "sivof/osmium-tool:local"
Set-Location $repoRoot
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
$mount = "${dataDir}:/data"

docker info --format "{{.ServerVersion}}" | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "Docker Engine indisponivel. Abra o Docker Desktop, aguarde ficar pronto e execute este script novamente."
}

if (-not (Test-Path $localPbfPath) -or (Get-Item $localPbfPath).Length -lt 1MB) {
if ((Test-Path $pbfPath) -and (Get-Item $pbfPath).Length -lt 400MB -and -not (Test-Path $pbfPartPath)) {
  Move-Item -LiteralPath $pbfPath -Destination $pbfPartPath
}

if (Test-Path $pbfPartPath) {
  if ((Get-Item $pbfPartPath).Length -ge 400MB) {
    Move-Item -LiteralPath $pbfPartPath -Destination $pbfPath -Force
  }
}

if (-not (Test-Path $pbfPath) -or (Get-Item $pbfPath).Length -lt 400MB) {
  Write-Host "Baixando o recorte OpenStreetMap do Nordeste (~426 MB; tamanho varia): $pbfUrl"
  docker run --rm -v $mount $curlImage --fail --location --retry 3 --connect-timeout 12 --continue-at - --output /data/nordeste-latest.osm.pbf.part $pbfUrl
  if ($LASTEXITCODE -ne 0) { throw "Falha ao baixar os dados OpenStreetMap pelo container curl." }
  if ((Get-Item $pbfPartPath).Length -lt 400MB) { throw "O PBF do Nordeste ficou incompleto." }
  Move-Item -LiteralPath $pbfPartPath -Destination $pbfPath -Force
}

if (-not (Test-Path $boundaryPath) -or (Get-Item $boundaryPath).Length -eq 0) {
  Write-Host "Baixando o limite oficial de Sergipe do IBGE..."
  docker run --rm -v $mount $curlImage --fail --location --retry 3 --connect-timeout 12 --output /data/sergipe.geojson.part $boundaryUrl
  if ($LASTEXITCODE -ne 0) { throw "Falha ao baixar o limite estadual do IBGE pelo container curl." }
  Move-Item -LiteralPath (Join-Path $dataDir "sergipe.geojson.part") -Destination $boundaryPath -Force
}

Write-Host "Preparando a malha viaria no OSRM (pode levar varios minutos)..."
if (-not (Test-Path $localPbfPath) -or (Get-Item $localPbfPath).Length -lt 1MB) {
  Write-Host "Recortando o mapa estritamente pelo limite de Sergipe..."
  docker build -f infra/routing/osmium.Dockerfile -t $osmiumImage .
  if ($LASTEXITCODE -ne 0) { throw "Falha ao preparar o Osmium Tool." }
  Remove-Item -LiteralPath $localPbfPath -Force -ErrorAction SilentlyContinue
  $localPbfTempPath = Join-Path $dataDir "sergipe.tmp.osm.pbf"
  Remove-Item -LiteralPath $localPbfTempPath -Force -ErrorAction SilentlyContinue
  docker run --rm -v $mount $osmiumImage extract --overwrite --polygon /data/sergipe.geojson --strategy=smart -o /data/sergipe.tmp.osm.pbf /data/nordeste-latest.osm.pbf
  if ($LASTEXITCODE -ne 0) { throw "Falha ao recortar o mapa pelo limite de Sergipe." }
  if (-not (Test-Path $localPbfTempPath) -or (Get-Item $localPbfTempPath).Length -lt 1MB) { throw "O recorte de Sergipe ficou vazio ou incompleto." }
  Move-Item -LiteralPath $localPbfTempPath -Destination $localPbfPath -Force
}

} else {
  Write-Host "O recorte PBF de Sergipe ja existe; pulando download e recorte regional."
}
if (-not (Test-Path (Join-Path $dataDir "sergipe.osrm"))) {
  docker run --rm -t -v $mount $osrmImage osrm-extract -p /opt/car.lua /data/sergipe.osm.pbf
  if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-extract." }
}

if (-not (Test-Path (Join-Path $dataDir "sergipe.osrm.partition"))) {
  docker run --rm -t -v $mount $osrmImage osrm-partition /data/sergipe.osrm
  if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-partition." }
}

if (-not (Test-Path (Join-Path $dataDir "sergipe.osrm.cell_metrics"))) {
  docker run --rm -t -v $mount $osrmImage osrm-customize /data/sergipe.osrm
  if ($LASTEXITCODE -ne 0) { throw "Falha no osrm-customize." }
} else {
  Write-Host "A malha OSRM de Sergipe ja existe; pulando o processamento."
}

Write-Host "Iniciando banco, API, Nominatim e OSRM em Docker..."
$previousGeocodingBaseUrl = $env:DOCKER_GEOCODING_BASE_URL
$previousRoutingEngineUrl = $env:DOCKER_ROUTING_ENGINE_URL
$previousOsrmHostPort = $env:OSRM_HOST_PORT
$env:DOCKER_GEOCODING_BASE_URL = "http://nominatim:8080"
$env:DOCKER_ROUTING_ENGINE_URL = "http://osrm:5000"
$env:OSRM_HOST_PORT = "5000"
if (Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue) {
  $env:OSRM_HOST_PORT = "5001"
  Write-Host "A porta 5000 ja esta ocupada; o mapa de Sergipe ficara disponivel em 127.0.0.1:5001."
}
try {
  docker compose --profile local-geocoder --profile local-routing up -d --build
  if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar os servicos de roteamento." }
  $osrmHostPort = $env:OSRM_HOST_PORT
} finally {
  $env:DOCKER_GEOCODING_BASE_URL = $previousGeocodingBaseUrl
  $env:DOCKER_ROUTING_ENGINE_URL = $previousRoutingEngineUrl
  $env:OSRM_HOST_PORT = $previousOsrmHostPort
}

Write-Host "API: http://localhost:3001/health"
Write-Host "OSRM: http://127.0.0.1:$osrmHostPort"
Write-Host "Setup iniciado. O primeiro carregamento do Nominatim pode demorar. Acompanhe com: docker compose --profile local-geocoder --profile local-routing logs -f nominatim"

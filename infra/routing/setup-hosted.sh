#!/usr/bin/env bash
set -euo pipefail

routing_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
data_dir="$routing_dir/data"
dataset="$data_dir/hosted"
compose=(docker compose --project-name sivof-routing-hosted --profile local-geocoder --profile local-routing
  --env-file "$routing_dir/.env" -f "$routing_dir/compose.yaml" -f "$routing_dir/compose.hosted.yaml")

if [[ ! -f "$routing_dir/.env" ]]; then
  echo 'Crie infra/routing/.env com ROUTING_HOST e ROUTING_SERVICE_TOKEN. Consulte o README.' >&2
  exit 1
fi
"${compose[@]}" config --quiet
docker info --format '{{.ServerVersion}}' >/dev/null
osrm_image=$("${compose[@]}" config --images osrm)

mkdir -p -- "$data_dir"
exec 9>"$data_dir/.prepare-hosted.lock"
if ! flock -n 9; then
  echo 'Já existe uma preparação de dados em andamento.' >&2
  exit 1
fi

if [[ -e "$dataset" ]]; then
  if [[ ! -f "$dataset/.osrm-image" ]] || [[ $(cat "$dataset/.osrm-image") != "$osrm_image" ]] ||
    ! (cd -- "$dataset" && sha256sum -c --status .dataset.sha256); then
    echo 'O dataset publicado está incompleto ou usa outra versão do OSRM. Preserve-o e prepare um novo diretório antes de trocar a versão.' >&2
    exit 1
  fi
  echo 'Dataset de Sergipe verificado e reutilizado.'
else
  staging=$(mktemp -d "$data_dir/.hosted-XXXXXX")
  trap 'if [[ -d "$staging" ]]; then rm -rf -- "$staging"; fi' EXIT

  echo 'Baixando o mapa do Nordeste e o limite oficial de Sergipe para recorte.'
  curl -fsSL --retry 3 --connect-timeout 20 --max-time 1200 \
    https://download.geofabrik.de/south-america/brazil/nordeste-latest.osm.pbf \
    -o "$staging/nordeste.osm.pbf"
  curl -fsSL --retry 3 --connect-timeout 20 --max-time 120 \
    'https://servicodados.ibge.gov.br/api/v3/malhas/estados/28?formato=application/vnd.geo+json&qualidade=intermediaria' \
    -o "$staging/sergipe.geojson"

  osmium_image=sivof/osmium-tool:local
  docker build -f "$routing_dir/osmium.Dockerfile" -t "$osmium_image" "$routing_dir"
  container_args=(--rm --user "$(id -u):$(id -g)" --volume "$staging:/data")
  docker run "${container_args[@]}" "$osmium_image" extract \
    --polygon /data/sergipe.geojson --strategy=smart \
    --output=/data/sergipe.osm.pbf /data/nordeste.osm.pbf
  test -s "$staging/sergipe.osm.pbf"
  rm -- "$staging/nordeste.osm.pbf"

  echo 'Preparando a rede viária de Sergipe no OSRM.'
  docker run "${container_args[@]}" "$osrm_image" \
    osrm-extract --threads 1 -p /opt/car.lua /data/sergipe.osm.pbf
  docker run "${container_args[@]}" "$osrm_image" \
    osrm-partition --threads 1 /data/sergipe.osrm
  docker run "${container_args[@]}" "$osrm_image" \
    osrm-customize --threads 1 /data/sergipe.osrm
  test -s "$staging/sergipe.osrm.cell_metrics"

  (
    cd -- "$staging"
    sha256sum sergipe.osm.pbf sergipe.osrm* >.dataset.sha256
    printf '%s\n' "$osrm_image" >.osrm-image
    chmod a+r sergipe.osm.pbf sergipe.osrm*
  )
  chmod 755 "$staging"
  mv -T -- "$staging" "$dataset"
fi

echo 'Iniciando o gateway HTTPS e os serviços. A primeira importação do Nominatim leva alguns minutos.'
"${compose[@]}" up -d nominatim osrm caddy
"${compose[@]}" ps

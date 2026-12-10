#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
routing_dir="$repo_root/infra/routing"
data_dir="$routing_dir/data"
osmium_image="sivof/osmium-tool:local"
osrm_image="ghcr.io/project-osrm/osrm-backend:v26.11.0-debian"
pbf_url="https://download.geofabrik.de/south-america/brazil/nordeste-latest.osm.pbf"
boundary_url="https://servicodados.ibge.gov.br/api/v3/malhas/estados/28?formato=application/vnd.geo+json&qualidade=intermediaria"

command -v docker >/dev/null || { echo "Docker CLI não encontrado." >&2; exit 1; }
docker info --format '{{.ServerVersion}}' >/dev/null || {
  echo "Docker Engine indisponível. Inicie o Docker Desktop ou o serviço Docker e tente novamente." >&2
  exit 1
}

mkdir -p "$data_dir"
cd "$repo_root"

if [[ ! -s "$data_dir/sergipe.osm.pbf" || $(stat -c '%s' "$data_dir/sergipe.osm.pbf") -lt 1048576 ]]; then
  pbf_part="$data_dir/nordeste-latest.osm.pbf.part"
  if [[ -s "$data_dir/nordeste-latest.osm.pbf" && $(stat -c '%s' "$data_dir/nordeste-latest.osm.pbf") -lt 419430400 && ! -e "$pbf_part" ]]; then
    mv "$data_dir/nordeste-latest.osm.pbf" "$pbf_part"
  fi

  if [[ -e "$pbf_part" && $(stat -c '%s' "$pbf_part") -ge 419430400 ]]; then
    mv "$pbf_part" "$data_dir/nordeste-latest.osm.pbf"
  fi

  if [[ ! -s "$data_dir/nordeste-latest.osm.pbf" || $(stat -c '%s' "$data_dir/nordeste-latest.osm.pbf") -lt 419430400 ]]; then
    echo "Baixando dados OpenStreetMap do Nordeste (centenas de MB)..."
    docker run --rm -v "$data_dir:/data" curlimages/curl:8.12.1 \
      --fail --location --retry 3 --connect-timeout 12 --continue-at - \
      --output /data/nordeste-latest.osm.pbf.part "$pbf_url"
    [[ -s "$pbf_part" && $(stat -c '%s' "$pbf_part") -ge 419430400 ]] || {
      echo "O PBF do Nordeste ficou incompleto." >&2
      exit 1
    }
    mv "$pbf_part" "$data_dir/nordeste-latest.osm.pbf"
  fi

  if [[ ! -s "$data_dir/sergipe.geojson" ]]; then
    echo "Baixando o limite estadual oficial do IBGE..."
    docker run --rm -v "$data_dir:/data" curlimages/curl:8.12.1 \
      --fail --location --retry 3 --connect-timeout 12 \
      --output /data/sergipe.geojson.part "$boundary_url"
    mv "$data_dir/sergipe.geojson.part" "$data_dir/sergipe.geojson"
  fi

  echo "Construindo Osmium e recortando a malha de Sergipe..."
  docker build -f infra/routing/osmium.Dockerfile -t "$osmium_image" .
  rm -f "$data_dir/sergipe.osm.pbf" "$data_dir/sergipe.tmp.osm.pbf"
  docker run --rm -v "$data_dir:/data" "$osmium_image" extract \
    --overwrite \
    --polygon /data/sergipe.geojson \
    --strategy=smart \
    -o /data/sergipe.tmp.osm.pbf \
    /data/nordeste-latest.osm.pbf
  [[ -s "$data_dir/sergipe.tmp.osm.pbf" && $(stat -c '%s' "$data_dir/sergipe.tmp.osm.pbf") -ge 1048576 ]] || {
    echo "O recorte de Sergipe ficou vazio ou incompleto." >&2
    exit 1
  }
  mv "$data_dir/sergipe.tmp.osm.pbf" "$data_dir/sergipe.osm.pbf"
else
  echo "O recorte PBF de Sergipe já existe; pulando download e recorte regional."
fi
if [[ ! -s "$data_dir/sergipe.osrm" ]]; then
  echo "Preparando o grafo OSRM (pode levar alguns minutos)..."
  docker run --rm -t -v "$data_dir:/data" "$osrm_image" \
    osrm-extract -p /opt/car.lua /data/sergipe.osm.pbf
fi
if [[ ! -s "$data_dir/sergipe.osrm.partition" ]]; then
  docker run --rm -t -v "$data_dir:/data" "$osrm_image" \
    osrm-partition /data/sergipe.osrm
fi
if [[ ! -s "$data_dir/sergipe.osrm.cell_metrics" ]]; then
  docker run --rm -t -v "$data_dir:/data" "$osrm_image" \
    osrm-customize /data/sergipe.osrm
fi

osrm_host_port=5000
if command -v ss >/dev/null && ss -ltn | grep -qE '(^|[[:space:]])[^[:space:]]*:5000[[:space:]]'; then
  osrm_host_port=5001
  echo "A porta 5000 já está ocupada; o mapa de Sergipe ficará disponível em 127.0.0.1:5001."
fi
DOCKER_GEOCODING_BASE_URL=http://nominatim:8080 \
  DOCKER_ROUTING_ENGINE_URL=http://osrm:5000 \
  OSRM_HOST_PORT="$osrm_host_port" docker compose \
  --profile local-geocoder --profile local-routing up -d --build
echo "Stack local iniciado. O primeiro carregamento do Nominatim pode demorar."
echo "Acompanhe: docker compose --profile local-geocoder --profile local-routing logs -f nominatim"
echo "Confira: docker compose --profile local-geocoder --profile local-routing ps"
echo "API: http://localhost:3001/health"
echo "OSRM: http://localhost:${osrm_host_port}/route/v1/driving/-37.0628,-10.9091;-37.0545,-10.9111?overview=false"

#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
routing_dir="$repo_root/infra/routing"
data_dir="$routing_dir/data"
compose_file="$routing_dir/compose.yaml"
osmium_image="sivof/osmium-tool:local"
osrm_image="ghcr.io/project-osrm/osrm-backend:latest"
pbf_url="https://download.geofabrik.de/south-america/brazil/nordeste-latest.osm.pbf"
boundary_url="https://servicodados.ibge.gov.br/api/v3/malhas/estados/28?formato=application/vnd.geo+json&qualidade=intermediaria"

command -v docker >/dev/null || { echo "Docker CLI não encontrado." >&2; exit 1; }
command -v curl >/dev/null || { echo "Instale curl para baixar os dados OpenStreetMap." >&2; exit 1; }
docker info --format '{{.ServerVersion}}' >/dev/null || {
  echo "Docker Engine indisponível. Inicie o Docker Desktop ou o serviço Docker e tente novamente." >&2
  exit 1
}

mkdir -p "$data_dir"
cd "$repo_root"

if [[ ! -s "$data_dir/nordeste-latest.osm.pbf" ]]; then
  echo "Baixando dados OpenStreetMap do Nordeste (centenas de MB)..."
  curl --fail --location --retry 3 --connect-timeout 12 --continue-at - \
    --output "$data_dir/nordeste-latest.osm.pbf.part" "$pbf_url"
  mv "$data_dir/nordeste-latest.osm.pbf.part" "$data_dir/nordeste-latest.osm.pbf"
fi

if [[ ! -s "$data_dir/sergipe.geojson" ]]; then
  echo "Baixando o limite estadual oficial do IBGE..."
  curl --fail --location --retry 3 --connect-timeout 12 \
    --output "$data_dir/sergipe.geojson.part" "$boundary_url"
  mv "$data_dir/sergipe.geojson.part" "$data_dir/sergipe.geojson"
fi

if [[ ! -s "$data_dir/sergipe.osm.pbf" ]]; then
  echo "Construindo Osmium e recortando a malha de Sergipe..."
  docker build -f infra/routing/osmium.Dockerfile -t "$osmium_image" .
  docker run --rm -v "$data_dir:/data" "$osmium_image" extract \
    --polygon /data/sergipe.geojson \
    --strategy=smart \
    --output=/data/sergipe.osm.pbf \
    /data/nordeste-latest.osm.pbf
fi

if [[ ! -s "$data_dir/sergipe.osrm" ]]; then
  echo "Preparando o grafo OSRM (pode levar alguns minutos)..."
  docker run --rm -t -v "$data_dir:/data" "$osrm_image" \
    osrm-extract -p /opt/car.lua /data/sergipe.osm.pbf
  docker run --rm -t -v "$data_dir:/data" "$osrm_image" \
    osrm-partition /data/sergipe.osrm
  docker run --rm -t -v "$data_dir:/data" "$osrm_image" \
    osrm-customize /data/sergipe.osrm
fi

ROUTING_ENGINE_URL=http://osrm:5000 docker compose \
  --profile local-routing -f "$compose_file" up -d --build
echo "Stack local iniciado. Confira: docker compose -f infra/routing/compose.yaml ps"
echo "API: http://localhost:3000/health"
echo "OSRM: http://localhost:5000/route/v1/driving/-37.0628,-10.9091;-37.0545,-10.9111?overview=false"

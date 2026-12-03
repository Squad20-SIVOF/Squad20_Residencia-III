import { pool } from "../../db";
import fleetSettingsModel from "../../models/fleetSettingsModel";
import sharedTripModel from "../../models/sharedTripModel";
import { DomainError } from "../../utils/serviceUtils";
import { z } from "zod";
import { calculateSharedRoute } from "./routePlannerService";

type RequestRoute = {
  id: string;
  solicitante_nome: string;
  setor_nome: string | null;
  origem: string;
  destino: string;
  data_necessidade: Date;
  data_retorno_prevista: Date;
  numero_passageiros: number;
  origem_latitude: number;
  origem_longitude: number;
  destino_latitude: number;
  destino_longitude: number;
  distancia_m: number;
  duracao_s: number;
};
type SharedStop = {
  requestId: string;
  tipo: "embarque" | "desembarque";
  endereco: string;
  latitude: number;
  longitude: number;
};

const haversineKm = (a: RequestRoute, b: RequestRoute) => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(b.origem_latitude - a.origem_latitude);
  const longitudeDelta = toRadians(b.origem_longitude - a.origem_longitude);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(a.origem_latitude)) *
      Math.cos(toRadians(b.origem_latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const loadRequests = async (): Promise<RequestRoute[]> => {
  const { rows } = await pool.query<RequestRoute>(
    `SELECT s.id, u.nome AS solicitante_nome,
       COALESCE(setor.nome, s.setor_nome_legado) AS setor_nome,
       s.origem, s.destino, s.data_necessidade, s.data_retorno_prevista,
       s.numero_passageiros, r.origem_latitude, r.origem_longitude,
       r.destino_latitude, r.destino_longitude, r.distancia_m, r.duracao_s
     FROM solicitacoes s
     JOIN solicitacao_rotas r ON r.solicitacao_id=s.id
     LEFT JOIN usuarios u ON u.id=s.solicitante_id
     LEFT JOIN setores setor ON setor.id=s.setor_id
     WHERE s.status='Pendente' AND LOWER(s.categoria)<>'svo'
       AND s.data_necessidade > NOW()
       AND s.data_retorno_prevista > s.data_necessidade
     ORDER BY s.data_necessidade, s.criado_em
     LIMIT 40`,
  );
  return rows;
};

const estimateFleetFuel = async () => {
  const { rows } = await pool.query<{
    km_per_liter: string | null;
    cost_per_liter: string | null;
  }>(
    `WITH readings AS (
       SELECT veiculo_id, km_momento_abastecimento, litros, valor_total,
         LAG(km_momento_abastecimento) OVER (
           PARTITION BY veiculo_id ORDER BY data_abastecimento, id
         ) AS km_anterior
       FROM abastecimentos
       WHERE litros > 0 AND km_momento_abastecimento > 0
     ), valid AS (
       SELECT km_momento_abastecimento-km_anterior AS km, litros, valor_total
       FROM readings
       WHERE km_anterior IS NOT NULL
         AND km_momento_abastecimento > km_anterior
         AND km_momento_abastecimento-km_anterior <= 3000
     )
     SELECT CASE WHEN SUM(litros)>0 THEN SUM(km)/SUM(litros) END AS km_per_liter,
       CASE WHEN SUM(litros)>0 THEN SUM(valor_total)/SUM(litros) END AS cost_per_liter
     FROM valid`,
  );
  const kmPerLiter = Number(rows[0]?.km_per_liter);
  const costPerLiter = Number(rows[0]?.cost_per_liter);
  if (!Number.isFinite(kmPerLiter) || kmPerLiter <= 0) return null;
  return {
    kmPerLiter,
    costPerLiter:
      Number.isFinite(costPerLiter) && costPerLiter > 0 ? costPerLiter : null,
  };
};

const availableResources = async (
  start: Date,
  end: Date,
  passengers: number,
) => {
  const { rows: vehicles } = await pool.query<{
    id: string;
    modelo: string;
    placa: string;
    frota: string | null;
    capacidade_maxima: number;
  }>(
    `SELECT c.id,c.modelo,c.placa,c.frota,c.capacidade_maxima FROM veiculos c
     WHERE c.ativo AND c.deletado_em IS NULL
       AND c.status IN ('ativo','Disponível')
       AND c.frota IS DISTINCT FROM 'SVO'
       AND NOT COALESCE(c.exclusivo_svo,FALSE)
       AND c.capacidade_maxima >= $3
       AND NOT EXISTS (
         SELECT 1 FROM viagens v WHERE v.veiculo_id=c.id
           AND v.saida_prevista IS NOT NULL
           AND v.status NOT IN ('Cancelada','Finalizada')
           AND tstzrange(v.saida_prevista,v.retorno_previsto,'[)') &&
               tstzrange($1::timestamptz,$2::timestamptz,'[)')
       ) ORDER BY c.capacidade_maxima,c.modelo`,
    [start, end, passengers],
  );
  const { rows: drivers } = await pool.query<{
    id: string;
    nome: string;
    categoria: string;
    validade_cnh: string;
  }>(
    `SELECT DISTINCT m.id,m.nome,m.categoria,m.validade_cnh::text AS validade_cnh
     FROM motoristas m
     WHERE m.ativo AND m.deletado_em IS NULL AND m.status IN ('ativo','Disponível')
       AND m.validade_cnh >= ($2::timestamptz AT TIME ZONE 'America/Fortaleza')::date
       AND NOT EXISTS (
         SELECT 1 FROM viagens v WHERE v.motorista_id=m.id
           AND v.status NOT IN ('Cancelada','Finalizada')
           AND (v.saida_prevista IS NULL OR tstzrange(v.saida_prevista,v.retorno_previsto,'[)') &&
                tstzrange($1::timestamptz,$2::timestamptz,'[)'))
       )
       AND EXISTS (
         SELECT 1 FROM veiculos c WHERE c.id=ANY($3::uuid[])
           AND (m.motorista_coringa OR (m.frota IS NOT NULL AND m.frota=c.frota))
       )
     ORDER BY m.nome`,
    [start, end, vehicles.map((vehicle) => vehicle.id)],
  );
  return { vehicles, drivers };
};

const listSuggestions = async () => {
  const { routeSharing } = await fleetSettingsModel.get();
  if (!routeSharing.enabled) return [];
  const [requests, fuel] = await Promise.all([
    loadRequests(),
    estimateFleetFuel(),
  ]);
  const suggestions = [];
  let routeCalculations = 0;

  for (let left = 0; left < requests.length; left += 1) {
    const first = requests[left]!;
    for (let right = left + 1; right < requests.length; right += 1) {
      const second = requests[right]!;
      const startDifference = Math.abs(
        new Date(first.data_necessidade).getTime() -
          new Date(second.data_necessidade).getTime(),
      );
      if (startDifference > routeSharing.maxDepartureGapMinutes * 60_000)
        continue;
      const pickupDistance = haversineKm(first, second);
      if (pickupDistance > routeSharing.maxPickupDistanceKm) continue;
      const passengers =
        Number(first.numero_passageiros) + Number(second.numero_passageiros);
      const start = new Date(
        Math.min(
          new Date(first.data_necessidade).getTime(),
          new Date(second.data_necessidade).getTime(),
        ),
      );
      const end = new Date(
        Math.max(
          new Date(first.data_retorno_prevista).getTime(),
          new Date(second.data_retorno_prevista).getTime(),
        ),
      );
      const resources = await availableResources(start, end, passengers);
      if (resources.vehicles.length === 0 || resources.drivers.length === 0)
        continue;
      if (routeCalculations >= 8) return suggestions;
      routeCalculations += 1;

      const firstStops: SharedStop[] = [
        {
          requestId: first.id,
          tipo: "embarque",
          endereco: first.origem,
          latitude: first.origem_latitude,
          longitude: first.origem_longitude,
        },
        {
          requestId: first.id,
          tipo: "desembarque",
          endereco: first.destino,
          latitude: first.destino_latitude,
          longitude: first.destino_longitude,
        },
      ];
      const secondStops: SharedStop[] = [
        {
          requestId: second.id,
          tipo: "embarque",
          endereco: second.origem,
          latitude: second.origem_latitude,
          longitude: second.origem_longitude,
        },
        {
          requestId: second.id,
          tipo: "desembarque",
          endereco: second.destino,
          latitude: second.destino_latitude,
          longitude: second.destino_longitude,
        },
      ];
      const firstOrder =
        new Date(first.data_necessidade) <= new Date(second.data_necessidade);
      const orderedStops: SharedStop[] = firstOrder
        ? [firstStops[0]!, secondStops[0]!, firstStops[1]!, secondStops[1]!]
        : [secondStops[0]!, firstStops[0]!, secondStops[1]!, firstStops[1]!];
      let combinedRoute;
      try {
        combinedRoute = await calculateSharedRoute(orderedStops);
      } catch (error) {
        if (error instanceof DomainError && error.status === 422) continue;
        throw error;
      }
      const baselineDistance =
        Number(first.distancia_m) + Number(second.distancia_m);
      const longestSoloDuration = Math.max(
        Number(first.duracao_s),
        Number(second.duracao_s),
      );
      const savedDistance = baselineDistance - combinedRoute.distance;
      const savingsPercent = (savedDistance / baselineDistance) * 100;
      const extraSeconds = Math.max(
        0,
        combinedRoute.duration - longestSoloDuration,
      );
      const extraMinutes = Math.ceil(extraSeconds / 60);
      const detourPercent = (extraSeconds / longestSoloDuration) * 100;
      const exceptionReasons = [
        ...(savingsPercent < routeSharing.minSavingsPercent
          ? [`Economia estimada abaixo de ${routeSharing.minSavingsPercent}%`]
          : []),
        ...(extraMinutes > routeSharing.maxExtraMinutes
          ? [`Tempo adicional acima de ${routeSharing.maxExtraMinutes} minutos`]
          : []),
        ...(detourPercent > routeSharing.maxDetourPercent
          ? [`Desvio acima de ${routeSharing.maxDetourPercent}%`]
          : []),
      ];
      const withinThresholds = exceptionReasons.length === 0;
      if (!withinThresholds && !routeSharing.manualValidation) continue;
      const savedKm = savedDistance / 1000;
      const fuelLiters = fuel && savedKm > 0 ? savedKm / fuel.kmPerLiter : null;
      suggestions.push({
        id: [first.id, second.id].sort().join(":"),
        requests: [
          {
            id: first.id,
            requester: first.solicitante_nome,
            sector: first.setor_nome,
            origin: first.origem,
            destination: first.destino,
            departureAt: first.data_necessidade,
            returnAt: first.data_retorno_prevista,
            passengers: Number(first.numero_passageiros),
          },
          {
            id: second.id,
            requester: second.solicitante_nome,
            sector: second.setor_nome,
            origin: second.origem,
            destination: second.destino,
            departureAt: second.data_necessidade,
            returnAt: second.data_retorno_prevista,
            passengers: Number(second.numero_passageiros),
          },
        ],
        pickupDistanceKm: Number(pickupDistance.toFixed(1)),
        totalPassengers: passengers,
        availableVehicles: resources.vehicles.length,
        vehicleOptions: resources.vehicles.map((vehicle) => ({
          id: vehicle.id,
          model: vehicle.modelo,
          plate: vehicle.placa,
          capacity: Number(vehicle.capacidade_maxima),
        })),
        driverOptions: resources.drivers,
        separateDistanceKm: Number((baselineDistance / 1000).toFixed(1)),
        sharedDistanceKm: Number((combinedRoute.distance / 1000).toFixed(1)),
        sharedDistanceMeters: Math.round(combinedRoute.distance),
        sharedDurationSeconds: combinedRoute.duration,
        savedDistanceKm: Number(savedKm.toFixed(1)),
        savingsPercent: Number(savingsPercent.toFixed(1)),
        withinThresholds,
        exceptionReasons,
        extraMinutes,
        detourPercent: Number(detourPercent.toFixed(1)),
        estimatedFuelLiters:
          fuelLiters === null ? null : Number(fuelLiters.toFixed(2)),
        estimatedFuelCost:
          fuelLiters === null || fuel?.costPerLiter == null
            ? null
            : Number((fuelLiters * fuel.costPerLiter).toFixed(2)),
        fuelEstimateAvailable: fuel !== null,
        requiresManagerReview:
          routeSharing.manualValidation || !withinThresholds,
        geometry: combinedRoute.geometry,
        provider: combinedRoute.provider,
        stops: orderedStops,
      });
      if (suggestions.length >= 10) return suggestions;
    }
  }
  return suggestions;
};

const getSuggestions = async () => {
  try {
    return { message: await listSuggestions(), status: 200 };
  } catch (error) {
    if (error instanceof DomainError)
      return { message: error.message, status: error.status };
    throw error;
  }
};

const createSharedTrip = async (body: unknown, userId?: string) => {
  const schema = z
    .object({
      requestIds: z.array(z.string().uuid()).length(2),
      vehicleId: z.string().uuid(),
      driverId: z.string().uuid(),
    })
    .strict();
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    return {
      message: "Selecione duas solicitações, um veículo e um motorista",
      status: 400,
    };
  const candidate = (await listSuggestions()).find(
    (suggestion) =>
      suggestion.requests
        .map((request) => request.id)
        .sort()
        .join(":") === parsed.data.requestIds.slice().sort().join(":"),
  );
  if (!candidate)
    return {
      message:
        "A combinação não está mais dentro dos critérios. Atualize as sugestões.",
      status: 409,
    };
  if (!userId) return { message: "Autenticação necessária", status: 401 };
  try {
    const message = await sharedTripModel.create(
      {
        requestIds: parsed.data.requestIds,
        vehicleId: parsed.data.vehicleId,
        driverId: parsed.data.driverId,
        departureAt: new Date(
          Math.min(
            ...candidate.requests.map((request) =>
              new Date(request.departureAt).getTime(),
            ),
          ),
        ),
        returnAt: new Date(
          Math.max(
            ...candidate.requests.map((request) =>
              new Date(request.returnAt).getTime(),
            ),
          ),
        ),
        passengers: candidate.totalPassengers,
        distanceMeters: candidate.sharedDistanceMeters,
        durationSeconds: Math.round(candidate.sharedDurationSeconds),
        geometry: candidate.geometry,
        provider: candidate.provider,
        stops: candidate.stops,
      },
      userId,
    );
    return { message, status: 201 };
  } catch (error) {
    if (error instanceof DomainError)
      return { message: error.message, status: error.status };
    throw error;
  }
};

export default { getSuggestions, createSharedTrip };

export interface GeoPoint {
  lat: number
  lng: number
}

/** Centro de Aracaju/SE: vista inicial do mapa antes de enquadrar a rota. */
export const ARACAJU_CENTER: GeoPoint = { lat: -10.9472, lng: -37.0731 }

/**
 * Distância aproximada entre dois pontos, na mesma unidade para todos os trechos.
 * Corrige a longitude pelo cosseno da latitude; numa cidade isso basta para
 * repartir o trajeto, sem precisar da fórmula de haversine.
 */
function segmentLength(start: GeoPoint, end: GeoPoint): number {
  const meanLat = ((start.lat + end.lat) / 2) * (Math.PI / 180)
  return Math.hypot(end.lat - start.lat, (end.lng - start.lng) * Math.cos(meanLat))
}

/** Ponto a uma fração `progress` (0 a 1) do comprimento total do trajeto. */
export function getPointAlongRoute(
  points: GeoPoint[],
  progress: number,
): GeoPoint | null {
  const first = points[0]
  const last = points[points.length - 1]
  if (!first || !last) return null
  // Nas pontas devolve o ponto exato, sem o erro de arredondamento da soma.
  if (progress <= 0) return first
  if (progress >= 1) return last

  const segments = points.slice(1).map((end, index) => {
    const start = points[index] ?? first
    return { start, end, length: segmentLength(start, end) }
  })
  const total = segments.reduce((sum, segment) => sum + segment.length, 0)
  let remaining = progress * total

  for (const { start, end, length } of segments) {
    if (remaining <= length) {
      const ratio = length === 0 ? 0 : remaining / length
      return {
        lat: start.lat + (end.lat - start.lat) * ratio,
        lng: start.lng + (end.lng - start.lng) * ratio,
      }
    }
    remaining -= length
  }

  return last
}

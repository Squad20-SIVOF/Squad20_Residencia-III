/** Última medição real do aparelho do motorista, no contrato da API. */
export interface TripLocation {
  latitude: number
  longitude: number
  precisao_m: number
  medido_em: string
}

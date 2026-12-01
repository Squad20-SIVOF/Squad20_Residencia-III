import type { WeeklyTrips } from '../types'
import { api } from '@/service/api'

/** Consulta viagens finalizadas, agregadas por dia no backend. */
export async function getWeeklyTrips(): Promise<WeeklyTrips> {
  const response = await api<{
    message: { dias: { data: string; viagens: number }[]; semana_anterior: number }
  }>('/viagens/historico?dias=7')
  return {
    days: response.message.dias.map(({ data, viagens }) => ({
      date: data,
      trips: viagens,
    })),
    previousWeekTotal: response.message.semana_anterior,
    dailyGoal: null,
  }
}

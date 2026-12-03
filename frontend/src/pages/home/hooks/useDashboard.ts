import { useCallback } from 'react'
import { useAsync } from '@/hooks/useAsync'
import { getDashboardData } from '../services/dashboardService'

export function useDashboard(permissions: string[]) {
  return useAsync(useCallback(() => getDashboardData(permissions), [permissions]))
}

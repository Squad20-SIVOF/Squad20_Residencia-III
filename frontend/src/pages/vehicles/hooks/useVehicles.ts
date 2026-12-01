import { useAsync } from '@/hooks/useAsync'
import { getVehicles } from '../services/vehicleService'

const noVehicles = async () => []

export function useVehicles(enabled = true) {
  return useAsync(enabled ? getVehicles : noVehicles)
}

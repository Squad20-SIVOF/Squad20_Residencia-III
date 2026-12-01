import { useCallback } from 'react'
import { useAsync } from '@/hooks/useAsync'
import {
  svoAssignmentExampleDrivers,
  svoAssignmentExampleVehicles,
} from '../data/assignmentExamples'
import { svoAssignmentExamples } from '../../atendimento-svo/data/svoExamples'
import {
  getAssignmentRequest,
  getAvailableDrivers,
  getAvailableVehicles,
} from '../services/assignmentService'

/** Solicitação, veículos e motoristas da tela de atribuição, cada um com seu estado. */
export function useTripAssignment(requestId: string, isSvo: boolean) {
  const example = isSvo
    ? svoAssignmentExamples.find((item) => item.id === requestId)
    : undefined
  const loadRequest = useCallback(
    () => (example ? Promise.resolve(example) : getAssignmentRequest(requestId, isSvo)),
    [example, requestId, isSvo],
  )
  const loadVehicles = useCallback(async () => {
    if (example) return svoAssignmentExampleVehicles
    const vehicles = await getAvailableVehicles()
    return isSvo ? vehicles.filter((vehicle) => vehicle.fleet === 'SVO') : vehicles
  }, [example, isSvo])
  const loadDrivers = useCallback(async () => {
    if (example) return svoAssignmentExampleDrivers
    const drivers = await getAvailableDrivers()
    return isSvo
      ? drivers.filter((driver) => driver.isWildcard || driver.fleet === 'SVO')
      : drivers
  }, [example, isSvo])
  return {
    example,
    request: useAsync(loadRequest),
    vehicles: useAsync(loadVehicles),
    drivers: useAsync(loadDrivers),
  }
}

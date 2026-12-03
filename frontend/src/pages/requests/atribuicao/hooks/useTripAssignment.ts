import { useCallback } from 'react'
import { useAsync, type AsyncResult } from '@/hooks/useAsync'
import {
  svoAssignmentExampleDrivers,
  svoAssignmentExampleVehicles,
} from '../data/assignmentExamples'
import { svoAssignmentExamples } from '../../atendimento-svo/data/svoExamples'
import type { AssignmentResources } from '../../types'
import {
  getAssignmentRequest,
  getAvailableDrivers,
  getAvailableVehicles,
  getActiveQrLinks,
  getSvoAssignmentResources,
} from '../services/assignmentService'

const loadNoResources = async (): Promise<AssignmentResources> => ({
  vehicles: [],
  drivers: [],
})

function resourceColumn<K extends keyof AssignmentResources>(
  resources: AsyncResult<AssignmentResources>,
  key: K,
): AsyncResult<AssignmentResources[K]> {
  return resources.status === 'success'
    ? { ...resources, data: resources.data[key] }
    : resources
}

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
    return isSvo ? [] : getAvailableVehicles()
  }, [example, isSvo])
  const loadDrivers = useCallback(async () => {
    if (example) return svoAssignmentExampleDrivers
    return isSvo ? [] : getAvailableDrivers()
  }, [example, isSvo])
  const loadQrLinks = useCallback(
    () => (example ? Promise.resolve([]) : getActiveQrLinks()),
    [example],
  )
  const realSvo = isSvo && !example
  const resources = useAsync(realSvo ? getSvoAssignmentResources : loadNoResources)
  const request = useAsync(loadRequest)
  const vehicles = useAsync<AssignmentResources['vehicles']>(loadVehicles)
  const drivers = useAsync<AssignmentResources['drivers']>(loadDrivers)
  const qrLinks = useAsync(loadQrLinks)
  return {
    example,
    request,
    vehicles: realSvo ? resourceColumn(resources, 'vehicles') : vehicles,
    drivers: realSvo ? resourceColumn(resources, 'drivers') : drivers,
    qrLinks,
  }
}

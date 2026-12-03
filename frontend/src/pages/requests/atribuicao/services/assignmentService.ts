import { getDrivers } from '@/pages/drivers/services/driverService'
import { getSvoAttendance } from '@/pages/requests/atendimento-svo/services/svoApi'
import type { Driver } from '@/pages/drivers/types'
import { getVehicles } from '@/pages/vehicles/services/vehicleService'
import type { Vehicle } from '@/pages/vehicles/types'
import type {
  AssignmentRequestSummary,
  AssignmentResources,
  AssignmentQrLink,
  TripAssignment,
} from '../../types'
import { isDriverAvailable, isVehicleAvailable } from '../../utils/assignmentRules'
import { getRequestDetails } from '../../services/requestApi'

import { api } from '@/service/api'

interface SvoResourcesResponse {
  veiculos: {
    id: string
    marca: string | null
    modelo: string
    placa: string
    capacidade_maxima: number
  }[]
  motoristas: {
    id: string
    nome: string
    cnh: string
    categoria: Driver['cnhCategory']
    validade_cnh: string
    cpf_mascarado: string | null
  }[]
}

export async function getSvoAssignmentResources(): Promise<AssignmentResources> {
  const { message } = await api<{ message: SvoResourcesResponse }>('/svo/recursos')
  return {
    vehicles: message.veiculos.map((row) => ({
      id: row.id,
      ...(row.marca ? { brand: row.marca } : {}),
      model: row.modelo,
      plate: row.placa,
      maxCapacity: row.capacidade_maxima,
    })),
    drivers: message.motoristas.map((row) => ({
      id: row.id,
      name: row.nome,
      cnh: row.cnh,
      cnhCategory: row.categoria,
      cnhExpiry: row.validade_cnh,
      maskedCpf: row.cpf_mascarado,
    })),
  }
}

/** GET /solicitacoes/:id, reduzido ao que a tela de atribuição mostra. */
export async function getAssignmentRequest(
  id: string,
  isSvo = false,
): Promise<AssignmentRequestSummary> {
  if (isSvo) {
    const attendance = await getSvoAttendance(id)
    return {
      id: attendance.id,
      code: attendance.id.slice(0, 8),
      sector: 'SVO',
      origin: attendance.endereco_ocorrencia,
      destination: null,
      cargo: null,
      stops: null,
    }
  }
  const request = await getRequestDetails(id)
  return {
    id: request.id,
    code: request.id.slice(0, 8),
    sector: request.setor_nome ?? null,
    origin: request.origem ?? null,
    destination: request.destino ?? null,
    cargo: request.categoria || null,
    stops: null,
    passengers: request.numero_passageiros ?? null,
    preferredVehicle: request.veiculo_preferencial
      ? {
          model: [request.veiculo_preferencial.marca, request.veiculo_preferencial.modelo]
            .filter(Boolean)
            .join(' '),
          plate: request.veiculo_preferencial.placa,
          capacity: request.veiculo_preferencial.capacidade_maxima,
          available: request.veiculo_preferencial.disponivel,
        }
      : null,
  }
}

export async function getAvailableVehicles(): Promise<Vehicle[]> {
  return (await getVehicles()).filter(isVehicleAvailable)
}

export async function getAvailableDrivers(): Promise<Driver[]> {
  return (await getDrivers()).filter((driver) => isDriverAvailable(driver))
}

export async function getActiveQrLinks(): Promise<AssignmentQrLink[]> {
  const { message } = await api<{
    message: {
      motorista_id: string
      motorista_nome: string
      veiculo_id: string
      veiculo_modelo: string
      veiculo_placa: string
      vinculado_em: string
    }[]
  }>('/vehicles/vinculos-qr-ativos')
  return message.map((row) => ({
    motoristaId: row.motorista_id,
    motoristaNome: row.motorista_nome,
    veiculoId: row.veiculo_id,
    veiculoModelo: row.veiculo_modelo,
    veiculoPlaca: row.veiculo_placa,
    vinculadoEm: row.vinculado_em,
  }))
}

/** Aprova e agenda a solicitação na mesma transação do backend. */
export async function saveAssignment(assignment: TripAssignment): Promise<void> {
  await api(`/solicitacoes/${encodeURIComponent(assignment.requestId)}/aprovar`, {
    method: 'PATCH',
    body: JSON.stringify({
      veiculo_id: assignment.vehicleId,
      motorista_id: assignment.driverId,
      ...(assignment.returnAt ? { data_retorno_prevista: assignment.returnAt } : {}),
    }),
  })
}

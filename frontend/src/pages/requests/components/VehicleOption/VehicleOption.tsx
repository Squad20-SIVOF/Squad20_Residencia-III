import type { AssignmentVehicle } from '../../types'
import {
  getRequiredCnh,
  getVehicleKind,
  getVehicleName,
} from '../../utils/assignmentRules'
import { MercosulPlate } from '../MercosulPlate'
import { ResourceOption } from '../ResourceOption'
import styles from './VehicleOption.module.scss'

export interface VehicleOptionProps {
  vehicle: AssignmentVehicle
  specifications?: string | undefined
  isSelected: boolean
  onSelect: (vehicleId: string) => void
  qrLinkedDriver?: string
}

export function VehicleOption({
  vehicle,
  specifications,
  isSelected,
  onSelect,
  qrLinkedDriver,
}: VehicleOptionProps) {
  return (
    <ResourceOption
      name="vehicle"
      value={vehicle.id}
      title={getVehicleName(vehicle)}
      isSelected={isSelected}
      selectedLabel="Selecionado"
      onSelect={onSelect}
    >
      <MercosulPlate plate={vehicle.plate} />
      <span className={styles.specs}>
        {specifications ??
          `${getVehicleKind(vehicle.maxCapacity)} · Capacidade: ${vehicle.maxCapacity} lugares · CNH ${getRequiredCnh(vehicle.maxCapacity)}`}
      </span>
      {qrLinkedDriver && (
        <span className={styles.qrLink}>Vinculado por QR a {qrLinkedDriver}</span>
      )}
    </ResourceOption>
  )
}

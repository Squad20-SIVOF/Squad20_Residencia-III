import { CnhExpiry } from '@/pages/drivers/components/CnhExpiry'
import type { AssignmentDriver } from '../../types'
import { maskCpfPartially } from '../../utils/assignmentRules'
import { ResourceOption } from '../ResourceOption'
import styles from './DriverOption.module.scss'

export interface DriverOptionProps {
  driver: AssignmentDriver
  isSelected: boolean
  onSelect: (driverId: string) => void
  qrLinkedVehicle?: string
}

export function DriverOption({
  driver,
  isSelected,
  onSelect,
  qrLinkedVehicle,
}: DriverOptionProps) {
  return (
    <ResourceOption
      name="driver"
      value={driver.id}
      title={driver.name}
      isSelected={isSelected}
      selectedLabel="Selecionada"
      onSelect={onSelect}
      layout="stacked"
      aside={
        <span className={styles.expiry}>
          <span className={styles.hidden}>Validade da CNH: </span>
          <CnhExpiry expiry={driver.cnhExpiry} format="date" />
        </span>
      }
    >
      <span>CPF {driver.maskedCpf ?? maskCpfPartially(driver.cpf ?? '')}</span>
      <span>
        CNH {driver.cnh} · Categoria {driver.cnhCategory}
      </span>
      {qrLinkedVehicle && (
        <span className={styles.qrLink}>Vinculado por QR a {qrLinkedVehicle}</span>
      )}
    </ResourceOption>
  )
}

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { SelectField } from '@/components/SelectField'
import type { SelectOption } from '@/components/SelectField'
import styles from './DriverVehiclesField.module.scss'

export interface DriverVehiclesFieldProps {
  value: string[]
  options: string[]
  onChange: (plates: string[]) => void
}

export function DriverVehiclesField({
  value,
  options,
  onChange,
}: DriverVehiclesFieldProps) {
  const [selected, setSelected] = useState('')

  const selectOptions: SelectOption<string>[] = [
    { value: '', label: 'Selecione...' },
    ...options
      .filter((plate) => !value.includes(plate))
      .map((plate) => ({ value: plate, label: plate })),
  ]

  function handleAdd() {
    if (!selected || value.includes(selected)) return
    onChange([...value, selected])
    setSelected('')
  }

  return (
    <div className={styles.field}>
      <p className={styles.label}>Veículo(s) vinculado(s)</p>

      <div className={styles.addSelect}>
        <SelectField
          label="Escolher veículo"
          isLabelHidden
          value={selected}
          options={selectOptions}
          onChange={setSelected}
        />
        <Button
          variant="secondary"
          iconStart={<Plus size={16} />}
          onClick={handleAdd}
          disabled={!selected}
        >
          Adicionar
        </Button>
      </div>

      {value.length > 0 && (
        <div className={styles.chipsContainer}>
          {value.map((plate) => (
            <Badge key={plate} variant="info" className={styles.chip}>
              {plate}
              <button
                type="button"
                className={styles.remove}
                aria-label={`Remover ${plate}`}
                onClick={() => onChange(value.filter((item) => item !== plate))}
              >
                x
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}

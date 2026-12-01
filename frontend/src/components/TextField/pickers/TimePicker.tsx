import { useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Clock } from 'lucide-react'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import pickerStyles from './CalendarPicker.module.scss'
import styles from './TimePicker.module.scss'

const twoDigits = (value: number) => String(value).padStart(2, '0')
const isValidPart = (value: string, limit: number) =>
  /^\d{1,2}$/.test(value) && Number(value) < limit

interface TimePickerProps {
  label: string
  value: string
  disabled?: boolean | undefined
  onChange: (value: string) => void
}

export function TimePicker({ label, value, disabled, onChange }: TimePickerProps) {
  const [open, setOpen] = useState(false)
  const [hour, setHour] = useState('')
  const [minute, setMinute] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const fieldLabel = label.replace(/ \*$/, '')
  const valid = isValidPart(hour, 24) && isValidPart(minute, 60)

  function close() {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  function confirm() {
    if (!valid) return
    onChange(`${twoDigits(Number(hour))}:${twoDigits(Number(minute))}`)
    close()
  }

  const parts = [
    { name: 'Hora', draft: hour, limit: 24, setValue: setHour },
    { name: 'Minutos', draft: minute, limit: 60, setValue: setMinute },
  ]

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={pickerStyles.trigger}
        aria-label={`Abrir seletor de horário: ${fieldLabel}`}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => {
          const current = new Date()
          const [existingHour, existingMinute] = value.split(':')
          setHour(
            existingHour && isValidPart(existingHour, 24)
              ? twoDigits(Number(existingHour))
              : twoDigits(current.getHours()),
          )
          setMinute(
            existingMinute && isValidPart(existingMinute, 60)
              ? twoDigits(Number(existingMinute))
              : twoDigits(current.getMinutes()),
          )
          setOpen(true)
        }}
      >
        <Clock size={16} aria-hidden="true" />
      </button>
      {open && (
        <ConfirmDialog
          isOpen
          title={fieldLabel}
          description="Escolha a hora e os minutos."
          className={pickerStyles.dialog}
          onCancel={close}
          onConfirm={confirm}
          footer={
            <footer className={pickerStyles.footer}>
              <Button variant="secondary" onClick={close}>
                Fechar
              </Button>
              <Button disabled={!valid} onClick={confirm}>
                Aplicar
              </Button>
            </footer>
          }
        >
          <div className={styles.parts}>
            {parts.map(({ name, draft, limit, setValue }) => {
              const adjust = (offset: number) => {
                const current = isValidPart(draft, limit) ? Number(draft) : 0
                setValue(twoDigits((current + offset + limit) % limit))
              }
              return (
                <div key={name} className={styles.part}>
                  <Button
                    variant="secondary"
                    aria-label={`Aumentar ${name.toLowerCase()}`}
                    onClick={() => adjust(1)}
                  >
                    <ChevronUp size={18} aria-hidden="true" />
                  </Button>
                  <label>
                    {name}
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={draft}
                      onFocus={(event) => event.target.select()}
                      onChange={(event) =>
                        setValue(event.target.value.replace(/\D/g, '').slice(0, 2))
                      }
                      onBlur={() => {
                        if (isValidPart(draft, limit)) setValue(twoDigits(Number(draft)))
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                          event.preventDefault()
                          adjust(event.key === 'ArrowUp' ? 1 : -1)
                        } else if (event.key === 'Enter') {
                          event.preventDefault()
                          confirm()
                        }
                      }}
                    />
                  </label>
                  <Button
                    variant="secondary"
                    aria-label={`Diminuir ${name.toLowerCase()}`}
                    onClick={() => adjust(-1)}
                  >
                    <ChevronDown size={18} aria-hidden="true" />
                  </Button>
                </div>
              )
            })}
          </div>
          <fieldset className={styles.shortcuts}>
            <legend>Minutos rápidos</legend>
            <div className={styles.shortcutGrid}>
              {['00', '15', '30', '45'].map((option) => (
                <Button
                  key={option}
                  variant="secondary"
                  className={styles.shortcut}
                  aria-pressed={minute === option}
                  onClick={() => setMinute(option)}
                >
                  {option}
                </Button>
              ))}
            </div>
          </fieldset>
        </ConfirmDialog>
      )}
    </>
  )
}

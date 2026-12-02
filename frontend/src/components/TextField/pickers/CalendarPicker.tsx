import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import styles from './CalendarPicker.module.scss'

const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long' })
const dayFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' })
const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const arrowOffsets: Record<string, number> = {
  ArrowUp: -7,
  ArrowDown: 7,
  ArrowLeft: -1,
  ArrowRight: 1,
}

function calendarDate(year: number, month: number, day: number) {
  const date = new Date(0)
  date.setFullYear(year, month, day)
  date.setHours(12, 0, 0, 0)
  return date
}

function dateValue(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

const months = Array.from({ length: 12 }, (_, month) =>
  monthFormat.format(calendarDate(2024, month, 1)),
)

export type CalendarFormat = 'date' | 'datetime-local' | 'month' | 'br'

function datePart(value: string, format: CalendarFormat) {
  if (format === 'br') return value.split('/').reverse().join('-')
  if (format === 'month') return `${value}-01`
  return value.split('T')[0] ?? ''
}

export function CalendarPicker({
  label,
  value,
  format,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string
  value: string
  format: CalendarFormat
  min?: string | undefined
  max?: string | undefined
  disabled?: boolean | undefined
  onChange: (value: string) => void
}) {
  const [active, setActive] = useState<Date | null>(null)
  const [yearText, setYearText] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const activeDay = useRef<HTMLButtonElement>(null)
  const moveFocus = useRef(false)
  const [today, setToday] = useState(() => new Date())
  const year = active?.getFullYear() ?? today.getFullYear()
  const month = active?.getMonth() ?? today.getMonth()
  const selectedDay = datePart(value, format)
  const monthOnly = format === 'month'
  const selection = monthOnly ? dateValue(calendarDate(year, month, 1)) : selectedDay
  const minDate = min && datePart(min, format)
  const maxDate = max && datePart(max, format)
  const allowed = (date: string) =>
    (!minDate || date >= minDate) && (!maxDate || date <= maxDate)

  useLayoutEffect(() => {
    if (active && moveFocus.current) {
      activeDay.current?.focus()
      moveFocus.current = false
    }
  }, [active])

  function move(date: Date, focus = false) {
    if (date.getFullYear() < 1 || date.getFullYear() > 9999) return
    const iso = dateValue(date)
    const boundary =
      minDate && iso < minDate ? minDate : maxDate && iso > maxDate ? maxDate : undefined
    const day =
      boundary && boundary.slice(0, 7) === iso.slice(0, 7)
        ? new Date(`${boundary}T12:00:00`)
        : date
    moveFocus.current = focus
    setActive(day)
    setYearText(String(day.getFullYear()))
  }

  function close() {
    setActive(null)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  function select(date: Date) {
    const iso = dateValue(date)
    if (format === 'br') onChange(iso.split('-').reverse().join('/'))
    else if (monthOnly) onChange(iso.slice(0, 7))
    else if (format === 'datetime-local') {
      const time =
        value.split('T')[1] ||
        `${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`
      onChange(`${iso}T${time}`)
    } else onChange(iso)
    close()
  }

  function navigateDay(event: KeyboardEvent<HTMLButtonElement>, day: number) {
    const offset = arrowOffsets[event.key]
    if (offset === undefined) return
    event.preventDefault()
    const next = calendarDate(year, month, day + offset)
    if (allowed(dateValue(next))) move(next, true)
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={`Abrir calendário de ${label.replace(/ \*$/, '').toLowerCase()}`}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => {
          const currentDate = new Date()
          const selected = new Date(`${selectedDay}T12:00:00`)
          const initial = Number.isNaN(selected.getTime()) ? currentDate : selected
          const iso = dateValue(initial)
          const boundary =
            minDate && iso < minDate
              ? minDate
              : maxDate && iso > maxDate
                ? maxDate
                : undefined
          setToday(currentDate)
          move(boundary ? new Date(`${boundary}T12:00:00`) : initial)
        }}
      >
        <CalendarDays size={16} aria-hidden="true" />
      </button>
      {active && (
        <ConfirmDialog
          isOpen
          title={label.replace(/ \*$/, '')}
          description={
            monthOnly
              ? 'Selecione o mês e o ano.'
              : 'Selecione um dia. Use as setas do teclado para navegar pelas datas.'
          }
          className={styles.dialog}
          onCancel={close}
          onConfirm={close}
          footer={
            <footer className={styles.footer}>
              <Button variant="secondary" onClick={close}>
                Fechar
              </Button>
              {monthOnly ? (
                <Button
                  disabled={!allowed(selection)}
                  onClick={() => select(calendarDate(year, month, 1))}
                >
                  Aplicar
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  disabled={!allowed(dateValue(today))}
                  onClick={() => select(today)}
                >
                  Hoje
                </Button>
              )}
            </footer>
          }
        >
          <div className={styles.navigation}>
            <Button
              variant="secondary"
              className={styles.arrow}
              aria-label="Mês anterior"
              disabled={year === 1 && month === 0}
              onClick={() => move(calendarDate(year, month - 1, 1))}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </Button>
            <select
              aria-label="Mês"
              value={month}
              onChange={(event) =>
                move(calendarDate(year, Number(event.target.value), 1))
              }
            >
              {months.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </select>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={9999}
              aria-label="Ano"
              value={yearText}
              onChange={(event) => {
                const next = event.target.value
                setYearText(next)
                if (/^\d{4}$/.test(next) && Number(next) > 0)
                  move(calendarDate(Number(next), month, 1))
              }}
              onBlur={() => {
                if (
                  /^\d{1,4}$/.test(yearText) &&
                  Number(yearText) > 0 &&
                  Number(yearText) !== year
                )
                  move(calendarDate(Number(yearText), month, 1))
                else setYearText(String(year))
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.blur()
                }
              }}
            />
            <Button
              variant="secondary"
              className={styles.arrow}
              aria-label="Próximo mês"
              disabled={year === 9999 && month === 11}
              onClick={() => move(calendarDate(year, month + 1, 1))}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </Button>
          </div>
          {!monthOnly && (
            <fieldset
              className={styles.dayGroup}
              aria-label={`Dias de ${months[month]} de ${year}`}
            >
              <div className={styles.days}>
                {weekdays.map((name) => (
                  <span key={name} aria-hidden="true">
                    {name}
                  </span>
                ))}
                {Array.from(
                  { length: calendarDate(year, month + 1, 0).getDate() },
                  (_, index) => {
                    const day = index + 1
                    const date = calendarDate(year, month, day)
                    const isActive = active.getDate() === day
                    return (
                      <button
                        key={day}
                        ref={isActive ? activeDay : undefined}
                        type="button"
                        tabIndex={isActive ? 0 : -1}
                        aria-label={dayFormat.format(date)}
                        aria-current={
                          dateValue(date) === dateValue(today) ? 'date' : undefined
                        }
                        aria-pressed={dateValue(date) === selectedDay}
                        disabled={!allowed(dateValue(date))}
                        style={
                          day === 1 ? { gridColumnStart: date.getDay() + 1 } : undefined
                        }
                        onClick={() => select(date)}
                        onKeyDown={(event) => navigateDay(event, day)}
                      >
                        {day}
                      </button>
                    )
                  },
                )}
              </div>
            </fieldset>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}

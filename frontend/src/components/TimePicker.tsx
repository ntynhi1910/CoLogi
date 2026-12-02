import { useEffect, useRef, useState, type MouseEvent } from 'react'
import './TimePicker.css'

/**
 * Shared 24-hour time picker (HH:mm).
 *
 * Works as a controlled field (`value` + `onChange`) or inside forms read
 * through FormData (`name` + `defaultValue`). A visually hidden input carries
 * `name`/`required` so native form submission and validation still work.
 */
export interface TimePickerProps {
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  name?: string
  required?: boolean
  disabled?: boolean
  /** Earliest allowed time (HH:mm). */
  min?: string
  /** Latest allowed time (HH:mm). */
  max?: string
  /** When true, the chosen time must be strictly after `min` / before `max`. */
  strict?: boolean
  /** Shown when `min` is expected but not chosen yet (e.g. end before start). */
  missingMinMessage?: string
  minMessage?: string
  maxMessage?: string
  /** Popup heading. */
  title?: string
  /** Accessible name of the trigger button. */
  ariaLabel?: string
  className?: string
}

const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'))

function hhmm(value: string | undefined) {
  return value ? value.slice(0, 5) : ''
}

export default function TimePicker({
  value,
  defaultValue,
  onChange,
  name,
  required = false,
  disabled = false,
  min,
  max,
  strict = false,
  missingMinMessage,
  minMessage,
  maxMessage,
  title = 'Chọn giờ',
  ariaLabel,
  className = '',
}: TimePickerProps) {
  const controlled = value !== undefined
  const [innerValue, setInnerValue] = useState(hhmm(defaultValue))
  const current = controlled ? hhmm(value) : innerValue

  const [isOpen, setIsOpen] = useState(false)
  const [selectedHour, setSelectedHour] = useState('08')
  const [selectedMinute, setSelectedMinute] = useState('00')
  const [error, setError] = useState('')

  const root = useRef<HTMLDivElement>(null)
  const hourList = useRef<HTMLDivElement>(null)
  const minuteList = useRef<HTMLDivElement>(null)

  // Auto-hide validation message.
  useEffect(() => {
    if (!error) return
    const id = window.setTimeout(() => setError(''), 3000)
    return () => window.clearTimeout(id)
  }, [error])

  // Close on outside click / Escape.
  useEffect(() => {
    if (!isOpen) return

    function onPointer(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)

    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [isOpen])

  // Bring the selected hour/minute into view when the popup opens.
  useEffect(() => {
    if (!isOpen) return

    for (const list of [hourList.current, minuteList.current]) {
      const selected = list?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (list && selected) {
        list.scrollTop = selected.offsetTop - list.clientHeight / 2 + selected.clientHeight / 2
      }
    }
    // Only when opening; scrolling on every click would fight the user.
  }, [isOpen])

  function toggle() {
    if (disabled) return

    if (!isOpen) {
      const [hour = '08', minute = '00'] = current ? current.split(':') : []
      setSelectedHour(hour)
      setSelectedMinute(minute)
    }

    setIsOpen(open => !open)
  }

  function commit(next: string) {
    if (!controlled) setInnerValue(next)
    onChange?.(next)
  }

  function confirm() {
    const selected = `${selectedHour}:${selectedMinute}`
    const low = hhmm(min)
    const high = hhmm(max)

    if (missingMinMessage && !low) {
      setError(missingMinMessage)
      return
    }

    if (low && (strict ? selected <= low : selected < low)) {
      setError(minMessage ?? `Giờ phải ${strict ? 'sau' : 'từ'} ${low}.`)
      return
    }

    if (high && (strict ? selected >= high : selected > high)) {
      setError(maxMessage ?? `Giờ phải ${strict ? 'trước' : 'không muộn hơn'} ${high}.`)
      return
    }

    setError('')
    commit(selected)
    setIsOpen(false)
  }

  // Inside a <label>, a click on empty popup space would be forwarded to the
  // trigger and close the popup; cancelling the default stops that.
  function keepOpen(event: MouseEvent) {
    event.preventDefault()
  }

  return (
    <div
      ref={root}
      className={`ct-time ${isOpen ? 'is-open' : ''} ${className}`.trim()}
      data-disabled={disabled || undefined}
    >
      <button
        type="button"
        className="ct-time-trigger"
        onClick={toggle}
        disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`${ariaLabel ?? title}: ${current || 'Chưa chọn giờ'}`}
      >
        <span className={current ? 'ct-time-value' : 'ct-time-placeholder'}>
          {current || '--:--'}
        </span>
        <svg
          className="ct-time-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </button>

      {(name || required) && (
        <input
          className="ct-time-native"
          name={name}
          value={current}
          required={required}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          // Kept editable (not readOnly) so `required` still validates.
          onChange={() => undefined}
          onFocus={() => {
            if (!isOpen) toggle()
          }}
        />
      )}

      {isOpen && (
        <div
          className="ct-time-picker"
          role="dialog"
          aria-label={title}
          onClick={keepOpen}
        >
          <div className="ct-time-heading">
            <strong>{title}</strong>
            <span>Định dạng 24 giờ</span>
          </div>

          <div className="ct-time-preview">
            {selectedHour}:{selectedMinute}
          </div>

          <div className="ct-time-columns">
            <div className="ct-time-column">
              <span className="ct-time-column-label">GIỜ</span>
              <div className="ct-time-scroll" ref={hourList}>
                {hours.map(hour => (
                  <button
                    type="button"
                    key={hour}
                    className={selectedHour === hour ? 'ct-time-option selected' : 'ct-time-option'}
                    onClick={() => setSelectedHour(hour)}
                    aria-pressed={selectedHour === hour}
                  >
                    {hour}
                  </button>
                ))}
              </div>
            </div>

            <div className="ct-time-column">
              <span className="ct-time-column-label">PHÚT</span>
              <div className="ct-time-scroll" ref={minuteList}>
                {minutes.map(minute => (
                  <button
                    type="button"
                    key={minute}
                    className={selectedMinute === minute ? 'ct-time-option selected' : 'ct-time-option'}
                    onClick={() => setSelectedMinute(minute)}
                    aria-pressed={selectedMinute === minute}
                  >
                    {minute}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="ct-time-actions">
            <button type="button" className="ct-time-cancel" onClick={() => setIsOpen(false)}>
              Hủy
            </button>
            <button type="button" className="ct-time-confirm" onClick={confirm}>
              Xác nhận
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="ct-time-error" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}

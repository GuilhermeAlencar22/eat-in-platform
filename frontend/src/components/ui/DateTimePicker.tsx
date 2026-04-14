'use client'

import { useState, useRef, useEffect } from 'react'
import { DayPicker } from 'react-day-picker'
import { ptBR } from 'date-fns/locale'
import { format } from 'date-fns'
import { CalendarDays, Clock, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DateTimePickerProps {
  value: string
  onChange: (iso: string) => void
  placeholder?: string
  className?: string
}

function parseIso(iso: string): { date: Date | undefined; time: string } {
  if (!iso) return { date: undefined, time: '00:00' }
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: d, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

function buildIso(date: Date | undefined, time: string): string {
  if (!date) return ''
  const [h, m] = time.split(':').map(Number)
  const d = new Date(date)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

export function DateTimePicker({ value, onChange, placeholder = 'Selecionar data e hora', className }: DateTimePickerProps) {
  const { date: initDate, time: initTime } = parseIso(value)
  const [open, setOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(initDate)
  const [time, setTime] = useState(initTime)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const { date, time: t } = parseIso(value)
    setSelectedDate(date)
    setTime(t)
  }, [value])

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  function handleDaySelect(day: Date | undefined) {
    setSelectedDate(day)
    if (day) onChange(buildIso(day, time))
  }

  function handleTimeChange(t: string) {
    setTime(t)
    if (selectedDate) onChange(buildIso(selectedDate, t))
  }

  const displayValue = selectedDate
    ? `${format(selectedDate, 'dd/MM/yyyy', { locale: ptBR })} às ${time}`
    : ''

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'w-full flex items-center gap-2 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-left bg-white focus:outline-none focus:ring-2 focus:ring-gray-900 transition-all',
          !displayValue && 'text-gray-400'
        )}
      >
        <CalendarDays size={15} className="text-gray-400 flex-shrink-0" />
        <span className="flex-1">{displayValue || placeholder}</span>
      </button>

      {open && (
        <div className="absolute z-50 mt-1 left-0 bg-white border border-gray-200 rounded-2xl shadow-xl p-3 w-72">
          <DayPicker
            mode="single"
            selected={selectedDate}
            onSelect={handleDaySelect}
            locale={ptBR}
            showOutsideDays
            classNames={{
              root: 'text-sm w-full',
              months: 'w-full',
              month: 'w-full',
              month_caption: 'flex justify-between items-center px-1 mb-2',
              caption_label: 'text-sm font-semibold text-gray-900 capitalize',
              nav: 'flex gap-1',
              button_previous: 'p-1 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors',
              button_next: 'p-1 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors',
              month_grid: 'w-full border-collapse',
              weekdays: 'flex mb-1',
              weekday: 'flex-1 text-center text-[11px] font-medium text-gray-400 py-1',
              week: 'flex w-full',
              day: 'flex-1 flex items-center justify-center p-0',
              day_button: 'w-8 h-8 mx-auto flex items-center justify-center rounded-xl text-sm hover:bg-gray-100 transition-colors cursor-pointer focus:outline-none',
              selected: 'bg-gray-900 text-white rounded-xl hover:bg-gray-800',
              today: 'font-bold',
              outside: 'text-gray-300',
              disabled: 'text-gray-200 cursor-default',
            }}
            components={{
              Chevron: (props) =>
                props.orientation === 'left'
                  ? <ChevronLeft size={14} />
                  : <ChevronRight size={14} />,
            }}
          />

          <div className="mt-2 pt-2 border-t border-gray-100 flex items-center gap-2">
            <Clock size={14} className="text-gray-400 flex-shrink-0" />
            <span className="text-xs text-gray-500">Horário</span>
            <input
              type="time"
              value={time}
              onChange={(e) => handleTimeChange(e.target.value)}
              className="flex-1 border border-gray-200 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
            />
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            disabled={!selectedDate}
            className="mt-2 w-full bg-gray-900 text-white text-sm font-semibold py-2 rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-40"
          >
            Confirmar
          </button>
        </div>
      )}
    </div>
  )
}

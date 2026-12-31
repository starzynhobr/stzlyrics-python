import type { ReactNode } from 'react'

export const Heading = ({ children }: { children: ReactNode }) => <h2 className="font-poster text-4xl leading-normal">{children}</h2>

export function Choice({ on, onPick, children, className = '' }: { on: boolean; onPick: () => void; children: ReactNode; className?: string }) {
  return (
    <button aria-pressed={on} onClick={onPick} className={`hoverable min-h-11 px-3 font-semibold ${on ? 'bg-ink text-paper' : ''} ${className}`}>
      {children}
    </button>
  )
}

export function Slider({ label, hint, value, min, max, step, text, onChange }: {
  label: string; hint?: string; value: number; min: number; max: number; step: number; text: string; onChange: (value: number) => void
}) {
  return (
    <label className="block">
      <span className="flex flex-wrap justify-between gap-x-2 font-semibold"><span>{label}</span><output>{text}</output></span>
      <input className="slider" type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(+event.target.value)} />
      {hint && <span className="block text-sm">{hint}</span>}
    </label>
  )
}

export function Toggle({ label, hint, on, disabled, onChange }: { label: string; hint?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className="flex min-h-16 w-full items-center justify-between gap-4 border-t-2 border-ink py-2 text-left disabled:opacity-60">
      <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm">{hint}</span>}</span>
      <span aria-hidden className={`flex h-8 w-15 flex-none border-3 border-ink p-[3px] ${on ? 'justify-end bg-ink' : ''}`}>
        <i className={`size-5 ${on ? 'bg-paper' : 'bg-ink'}`} />
      </span>
    </button>
  )
}

export function Select({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 font-semibold">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-12 min-w-48 bg-ink px-3 text-paper">
        {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  )
}

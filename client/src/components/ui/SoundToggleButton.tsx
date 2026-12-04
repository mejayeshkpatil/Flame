import { useState, useEffect } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { soundEngine } from '../../services/soundEngine'

interface Props {
  compact?: boolean
  className?: string
}

export default function SoundToggleButton({ compact = false, className = '' }: Props) {
  const [enabled, setEnabled] = useState(() => soundEngine.isEnabled())

  useEffect(() => soundEngine.subscribe(setEnabled), [])

  const handleToggle = () => {
    const next = soundEngine.toggle()
    if (next) {
      soundEngine.play('studentSuccess')
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={enabled ? 'Mute operational sounds' : 'Enable operational sounds'}
      aria-label={enabled ? 'Mute sounds' : 'Enable sounds'}
      className={`inline-flex items-center gap-1.5 rounded-xl border transition-all active:scale-95 ${
        enabled
          ? 'bg-orange-500/15 border-orange-500/35 text-orange-300 hover:bg-orange-500/25'
          : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300'
      } ${compact ? 'p-2' : 'px-3 py-2 text-xs font-bold'} ${className}`}
    >
      {enabled ? <Volume2 size={compact ? 16 : 15} /> : <VolumeX size={compact ? 16 : 15} />}
      {!compact && <span>{enabled ? 'Sounds On' : 'Muted'}</span>}
    </button>
  )
}

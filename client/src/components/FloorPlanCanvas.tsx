import { useRef, useState } from 'react'
import { Table } from '../types'
import { Users, Flame, Clock, CheckCircle2, Sparkles, Move } from 'lucide-react'

interface FloorPlanCanvasProps {
  tables: Table[]
  selectedTableId?: string | null
  editable?: boolean
  currencySymbol?: string
  onSelectTable?: (table: Table) => void
  onChangePositions?: (tables: Table[]) => void
}

const STATUS_STYLES: Record<string, { bg: string; border: string; badge: string; label: string }> = {
  AVAILABLE: {
    bg: 'bg-emerald-950/75 hover:bg-emerald-900/80',
    border: 'border-emerald-500/60',
    badge: 'bg-emerald-500/20 text-emerald-300',
    label: 'Available',
  },
  OCCUPIED: {
    bg: 'bg-red-950/80 hover:bg-red-900/80',
    border: 'border-red-500/70',
    badge: 'bg-red-500/25 text-red-200',
    label: 'Occupied',
  },
  RESERVED: {
    bg: 'bg-amber-950/80 hover:bg-amber-900/80',
    border: 'border-amber-500/70',
    badge: 'bg-amber-500/20 text-amber-200',
    label: 'Reserved',
  },
  MAINTENANCE: {
    bg: 'bg-zinc-900/90',
    border: 'border-zinc-600/60',
    badge: 'bg-zinc-700 text-zinc-300',
    label: 'Closed',
  },
}

export default function FloorPlanCanvas({
  tables,
  selectedTableId,
  editable = false,
  currencySymbol = '£',
  onSelectTable,
  onChangePositions,
}: FloorPlanCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const dragOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 })
  const didDrag = useRef(false)

  const handlePointerDown = (e: React.PointerEvent, table: Table) => {
    if (!editable || !containerRef.current) return
    e.stopPropagation()
    const rect = containerRef.current.getBoundingClientRect()
    const currentX = ((table.posX ?? 10) / 100) * rect.width
    const currentY = ((table.posY ?? 10) / 100) * rect.height
    dragOffset.current = {
      dx: e.clientX - rect.left - currentX,
      dy: e.clientY - rect.top - currentY,
    }
    didDrag.current = false
    setDraggingId(table.id)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!editable || !draggingId || !containerRef.current || !onChangePositions) return
    const rect = containerRef.current.getBoundingClientRect()
    const rawX = ((e.clientX - rect.left - dragOffset.current.dx) / rect.width) * 100
    const rawY = ((e.clientY - rect.top - dragOffset.current.dy) / rect.height) * 100
    const posX = Math.max(2, Math.min(84, Math.round(rawX)))
    const posY = Math.max(4, Math.min(80, Math.round(rawY)))
    didDrag.current = true
    onChangePositions(
      tables.map((t) => (t.id === draggingId ? { ...t, posX, posY } : t))
    )
  }

  const handlePointerUp = () => {
    setDraggingId(null)
  }

  return (
    <div className="space-y-3">
      {/* Zone & Status Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300 bg-zinc-900/90 border border-zinc-800 rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4">
          {Object.entries(STATUS_STYLES).map(([k, cfg]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-full border ${cfg.border} ${cfg.bg}`} />
              <span>{cfg.label}</span>
            </span>
          ))}
        </div>
        {editable && (
          <span className="text-orange-400 font-medium flex items-center gap-1">
            <Move size={13} /> Drag any table to place it on the floor
          </span>
        )}
      </div>

      {/* Interactive Floor Canvas */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative w-full h-[520px] sm:h-[560px] rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden select-none shadow-inner"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.06) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      >
        {/* Floor Zone Guides */}
        <div className="absolute top-2 left-3 right-3 flex justify-between pointer-events-none text-[10px] uppercase tracking-widest text-zinc-500 font-bold">
          <span>Wind Street Window</span>
          <span>Main Dining Hall</span>
          <span>Patio & Booths</span>
        </div>

        {/* Open Grill & Counter Landmark */}
        <div className="hidden sm:flex absolute bottom-3 left-1/2 -translate-x-1/2 px-5 py-1.5 rounded-full bg-gradient-to-r from-red-950/90 via-orange-950/90 to-red-950/90 border border-orange-500/30 text-[11px] font-bold text-orange-300 items-center gap-2 pointer-events-none shadow-lg">
          <Flame size={14} className="text-orange-400" />
          OPEN FLAME GRILL & CASHIER COUNTER
        </div>

        {/* Tables */}
        {tables.map((table, idx) => {
          const st = STATUS_STYLES[table.status] || STATUS_STYLES.AVAILABLE
          const isSelected = selectedTableId === table.id
          const x = table.posX ?? (8 + (idx % 4) * 22)
          const y = table.posY ?? (12 + Math.floor(idx / 4) * 28)
          const isRound = table.shape === 'ROUND'
          const isRect = table.shape === 'RECT'

          return (
            <div
              key={table.id}
              onPointerDown={(e) => handlePointerDown(e, table)}
              onClick={() => {
                if (didDrag.current) {
                  didDrag.current = false
                  return
                }
                onSelectTable?.(table)
              }}
              style={{
                left: `${x}%`,
                top: `${y}%`,
                touchAction: editable ? 'none' : 'manipulation',
              }}
              className={`absolute transition-shadow duration-150 flex flex-col items-center justify-center p-2 border-2 cursor-pointer ${
                isRound
                  ? 'w-24 h-24 sm:w-28 sm:h-28 rounded-full'
                  : isRect
                  ? 'w-32 h-24 sm:w-36 sm:h-24 rounded-2xl'
                  : 'w-24 h-24 sm:w-28 sm:h-24 rounded-2xl'
              } ${st.bg} ${
                isSelected
                  ? 'border-orange-400 ring-4 ring-orange-500/35 shadow-xl shadow-orange-500/20 scale-105 z-20'
                  : `${st.border} hover:scale-105 z-10`
              } ${draggingId === table.id ? 'opacity-90 scale-110 z-30 shadow-2xl' : ''}`}
            >
              <div className="flex items-center gap-1">
                <span className="text-lg sm:text-xl font-black text-white">T{table.number}</span>
                {isSelected && <CheckCircle2 size={15} className="text-orange-400" />}
              </div>

              <div className="flex items-center gap-1 text-[11px] text-zinc-300">
                <Users size={11} />
                <span>{table.capacity}</span>
                {table.zone && <span className="hidden sm:inline opacity-60">· {table.zone}</span>}
              </div>

              {table.activeOrder ? (
                <div className="mt-1 px-2 py-0.5 rounded-full bg-black/50 border border-white/10 text-[10px] font-bold text-amber-300 flex items-center gap-1">
                  <Clock size={9} />
                  {currencySymbol}{table.activeOrder.total.toFixed(2)}
                </div>
              ) : (
                <span className={`mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${st.badge}`}>
                  {st.label}
                </span>
              )}
            </div>
          )
        })}

        {tables.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-zinc-500 gap-2">
            <Sparkles size={28} />
            <p className="text-sm">No tables placed on floor plan yet</p>
          </div>
        )}
      </div>
    </div>
  )
}

import { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Printer, Usb, X, CheckCircle2, FileText } from 'lucide-react'
import { Order } from '../types'
import { useThermalPrinter } from '../hooks/useThermalPrinter'
import toast from 'react-hot-toast'

const GOOGLE_REVIEW_URL = 'https://share.google/L0aFxDnqRH7RYVSm7'

type PrintFormat = '80mm' | '58mm' | 'kot' | 'a4'

interface Props {
  order: Order
  currencySymbol?: string
  autoPrint?: boolean
  initialFormat?: PrintFormat
  onClose: () => void
}

export function resolveOrderItemModifierNames(item: any): string[] {
  const mods = item?.selectedModifiers
  if (!mods || typeof mods !== 'object') return []
  const labels: string[] = []
  for (const [modId, optIds] of Object.entries(mods)) {
    const group = item?.menuItem?.modifiers?.find((m: any) => m.id === modId)
    if (Array.isArray(optIds)) {
      for (const optId of optIds) {
        const opt = group?.options?.find((o: any) => o.id === optId)
        labels.push(opt ? opt.name : String(optId))
      }
    }
  }
  return labels
}

function buildEscPosText(order: Order, format: PrintFormat, currencySymbol: string): Uint8Array {
  const w = format === '58mm' ? 32 : 42
  const center = (s: string) => {
    const pad = Math.max(0, Math.floor((w - s.length) / 2))
    return ' '.repeat(pad) + s
  }
  const lines: string[] = [
    '',
    center('FLAME KEBAB HOUSE'),
    center('11 Wind Street, Swansea SA1 1DP'),
    center('Tel: 07393 063941'),
    '='.repeat(w),
    `ORDER #${order.orderNumber} (${order.type})`,
    order.table ? `TABLE: ${order.table.number} (${order.table.zone || 'Floor'})` : '',
    order.customerName ? `GUEST: ${order.customerName}` : '',
    `TIME: ${new Date(order.createdAt).toLocaleString('en-GB')}`,
    '-'.repeat(w),
  ].filter(Boolean)

  for (const item of order.items || []) {
    const mods = resolveOrderItemModifierNames(item)
    if (format === 'kot') {
      lines.push(`${item.quantity}x ${item.menuItem?.name || 'Item'}`)
    } else {
      const priceStr = `${currencySymbol}${(item.price * item.quantity).toFixed(2)}`
      const title = `${item.quantity}x ${item.menuItem?.name || 'Item'}`
      const space = Math.max(1, w - title.length - priceStr.length)
      lines.push(`${title}${' '.repeat(space)}${priceStr}`)
    }
    for (const m of mods) {
      lines.push(`   + ${m}`)
    }
    if (item.notes) lines.push(`   * ${item.notes}`)
  }

  if (format !== 'kot') {
    lines.push('-'.repeat(w))
    lines.push(`Subtotal: ${currencySymbol}${order.subtotal.toFixed(2)}`)
    if (order.discount > 0) {
      lines.push(`Discount (${order.discountPercent || 0}%): -${currencySymbol}${order.discount.toFixed(2)}`)
    }
    lines.push(`TOTAL: ${currencySymbol}${order.total.toFixed(2)}`)
    lines.push(`Payment: ${order.paymentStatus} ${order.paymentMethod || ''}`)
    if (order.changeDue) {
      lines.push(`Change Due: ${currencySymbol}${order.changeDue.toFixed(2)}`)
    }
  }

  lines.push('='.repeat(w), center('Fresh. Tasty. Flame.'), '', '', '')
  const body = new TextEncoder().encode(lines.join('\n'))
  return new Uint8Array([0x1B, 0x40, ...body, 0x1D, 0x56, 0x00])
}

export default function BrandedReceiptModal({
  order,
  currencySymbol = '£',
  autoPrint = false,
  initialFormat = '80mm',
  onClose,
}: Props) {
  const [format, setFormat] = useState<PrintFormat>(initialFormat)
  const { device, connectPrinter, printRaw, isSupported } = useThermalPrinter()

  useEffect(() => {
    if (autoPrint) {
      const t = setTimeout(() => window.print(), 250)
      return () => clearTimeout(t)
    }
  }, [autoPrint])

  const handleBrowserPrint = (chosenFormat?: PrintFormat) => {
    if (chosenFormat) setFormat(chosenFormat)
    setTimeout(() => window.print(), 60)
  }

  const handleUsbPrint = async () => {
    let activeDevice = device
    if (!activeDevice) {
      activeDevice = await connectPrinter()
    }
    if (!activeDevice) return
    const ok = await printRaw(buildEscPosText(order, format, currencySymbol))
    if (ok) toast.success('Sent to USB Thermal Printer!')
  }

  const widthClass =
    format === '58mm'
      ? 'max-w-[240px] flame-print-58'
      : format === 'kot'
      ? 'max-w-[310px] flame-print-kot'
      : format === 'a4'
      ? 'max-w-lg flame-print-a4'
      : 'max-w-[320px] flame-print-80'

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 w-full max-w-xl shadow-2xl space-y-4 my-4">
        {/* Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-400 font-black">
            <CheckCircle2 size={20} />
            <span>Branded Bill · #{order.orderNumber}</span>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300">
            <X size={18} />
          </button>
        </div>

        {/* Printer Size & Format Selector */}
        <div className="grid grid-cols-4 gap-1.5 bg-zinc-950 p-1.5 rounded-2xl border border-zinc-800">
          {[
            { id: '80mm', label: '80mm Thermal' },
            { id: '58mm', label: '58mm Mini' },
            { id: 'kot', label: 'Short KOT' },
            { id: 'a4', label: 'Full Bill' },
          ].map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFormat(opt.id as PrintFormat)}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all ${
                format === opt.id
                  ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white shadow'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Printable Branded Receipt Preview */}
        <div className="bg-zinc-950/90 rounded-2xl p-4 flex justify-center overflow-x-auto border border-zinc-800 max-h-[56vh] overflow-y-auto">
          <div className={`flame-print-root bg-white text-zinc-900 rounded-xl p-4 w-full shadow-lg font-sans ${widthClass}`}>
            {/* Flame Header */}
            <div className="text-center border-b-2 border-dashed border-zinc-300 pb-3 mb-3">
              {format !== 'kot' && (
                <div className="inline-flex items-center justify-center bg-zinc-950 rounded-2xl p-1.5 mb-1.5">
                  <img
                    src="/images/flame-logo.png"
                    alt="Flame Kebab House"
                    className="w-14 h-14 object-contain"
                  />
                </div>
              )}
              <h3 className="font-black text-base tracking-tight text-zinc-950">FLAME KEBAB HOUSE</h3>
              {format !== 'kot' && (
                <>
                  <p className="text-[11px] text-zinc-600 font-medium">11 Wind Street, Swansea SA1 1DP</p>
                  <p className="text-[11px] text-zinc-600">Tel: 07393 063941 · flamekebabhouse.co.uk</p>
                </>
              )}
              <div className="mt-2 inline-block px-3 py-0.5 rounded bg-zinc-900 text-white font-black text-xs">
                {format === 'kot' ? `KITCHEN TICKET #${order.orderNumber}` : `ORDER #${order.orderNumber}`}
              </div>
            </div>

            {/* Meta Info */}
            <div className="text-[11px] space-y-1 border-b border-dashed border-zinc-300 pb-2.5 mb-2.5">
              <div className="flex justify-between">
                <span className="text-zinc-500">Service:</span>
                <span className="font-bold">
                  {order.type.replace('_', '-')}
                  {order.table ? ` · Table ${order.table.number}` : ''}
                </span>
              </div>
              {order.customerName && (
                <div className="flex justify-between">
                  <span className="text-zinc-500">Customer:</span>
                  <span className="font-bold">{order.customerName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-zinc-500">Time:</span>
                <span>{new Date(order.createdAt).toLocaleString('en-GB')}</span>
              </div>
              {order.cashier?.name && format !== 'kot' && (
                <div className="flex justify-between">
                  <span className="text-zinc-500">Cashier:</span>
                  <span>{order.cashier.name}</span>
                </div>
              )}
            </div>

            {/* Items */}
            <div className="space-y-2 border-b border-dashed border-zinc-300 pb-2.5 mb-2.5">
              {(order.items || []).map((item, idx) => {
                const modNames = resolveOrderItemModifierNames(item)
                return (
                  <div key={item.id || idx} className={format === 'kot' ? 'text-sm' : 'text-xs'}>
                    <div className="flex justify-between items-start gap-2 font-bold">
                      <span>{item.quantity}x {item.menuItem?.name || 'Item'}</span>
                      {format !== 'kot' && (
                        <span className="shrink-0">{currencySymbol}{(item.price * item.quantity).toFixed(2)}</span>
                      )}
                    </div>
                    {modNames.length > 0 && (
                      <p className="text-[11px] text-zinc-600 pl-3 font-medium">
                        + {modNames.join(', ')}
                      </p>
                    )}
                    {item.notes && (
                      <p className="text-[11px] text-zinc-700 pl-3 italic">* {item.notes}</p>
                    )}
                  </div>
                )
              })}
            </div>

            {order.notes && (
              <div className="text-xs bg-zinc-100 rounded p-2 mb-2.5 font-semibold border border-zinc-200">
                NOTE: {order.notes}
              </div>
            )}

            {/* Totals (hidden in Short KOT mode) */}
            {format !== 'kot' && (
              <>
                <div className="text-xs space-y-1 border-b border-dashed border-zinc-300 pb-2.5 mb-3">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span>{currencySymbol}{order.subtotal.toFixed(2)}</span>
                  </div>
                  {order.discount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>
                        {order.discountReason === 'STUDENT_QR'
                          ? `Student QR (${order.discountPercent || 0}%)`
                          : order.discountReason?.startsWith('OFFER:')
                          ? `Offer ${order.discountReason.replace('OFFER:', '')}`
                          : `Discount (${order.discountPercent || 0}%)`}
                      </span>
                      <span>-{currencySymbol}{order.discount.toFixed(2)}</span>
                    </div>
                  )}
                  {order.tax > 0 && (
                    <div className="flex justify-between text-zinc-600">
                      <span>Tax</span>
                      <span>{currencySymbol}{order.tax.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-black text-zinc-950 pt-1">
                    <span>TOTAL</span>
                    <span>{currencySymbol}{order.total.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-zinc-600 pt-0.5">
                    <span>Payment:</span>
                    <span className="font-bold">
                      {order.paymentStatus} {order.paymentMethod ? `(${order.paymentMethod})` : ''}
                    </span>
                  </div>
                  {order.changeDue ? (
                    <div className="flex justify-between text-xs font-bold text-emerald-700">
                      <span>Change Due</span>
                      <span>{currencySymbol}{order.changeDue.toFixed(2)}</span>
                    </div>
                  ) : null}
                </div>

                {/* Branded Footer + 5-Star Google Review QR */}
                <div className="text-center space-y-1.5 pt-1">
                  <div className="inline-block p-1.5 bg-white border border-zinc-300 rounded-lg">
                    <QRCodeSVG value={GOOGLE_REVIEW_URL} size={64} level="L" />
                  </div>
                  <p className="text-[10px] font-bold text-zinc-800">Enjoyed your meal? Scan for 5★ Google Review!</p>
                  <p className="text-[10px] text-zinc-500 font-semibold">FRESH · TASTY · FLAME</p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Instant Print Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleBrowserPrint()}
            className="py-3 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-lg active:scale-95"
          >
            <Printer size={16} /> Instant Print ({format.toUpperCase()})
          </button>

          <button
            type="button"
            onClick={() => handleBrowserPrint('kot')}
            className="py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-zinc-700 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 active:scale-95"
          >
            <FileText size={16} /> Print Short KOT
          </button>

          <button
            type="button"
            onClick={handleUsbPrint}
            disabled={!isSupported}
            title={isSupported ? 'Send direct ESC/POS commands over USB' : 'Use Chrome/Edge WebUSB or Instant Print'}
            className="py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-45 text-emerald-300 border border-zinc-700 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 active:scale-95"
          >
            <Usb size={16} /> {device ? 'Print USB POS' : 'USB Thermal'}
          </button>
        </div>
      </div>
    </div>
  )
}

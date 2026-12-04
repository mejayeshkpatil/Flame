interface ReceiptData {
  businessName: string
  address: string
  phone: string
  orderNumber: number
  tableNumber?: string
  orderType?: string
  cashierName?: string
  items: Array<{
    name: string
    quantity: number
    price: number
    modifiers?: string[]
    notes?: string
  }>
  subtotal: number
  tax: number
  serviceCharge: number
  discount: number
  total: number
  paymentMethod?: string
  paymentStatus?: string
  date: string
  customerName?: string
  footer?: string
}

function padCenter(text: string, width: number): string {
  const padding = Math.max(0, width - text.length)
  const left = Math.floor(padding / 2)
  const right = padding - left
  return ' '.repeat(left) + text + ' '.repeat(right)
}

export function generateEscPosReceipt(data: ReceiptData): Uint8Array {
  const WIDTH = 32
  const LF = '\n'
  const lines: string[] = []

  lines.push('')
  lines.push(padCenter(data.businessName.toUpperCase(), WIDTH))
  lines.push(padCenter(data.address, WIDTH))
  lines.push(padCenter(`Tel: ${data.phone}`, WIDTH))
  lines.push('='.repeat(WIDTH))

  lines.push(`Order #${data.orderNumber} (${data.orderType || 'POS'})`)
  if (data.tableNumber) lines.push(`Table: ${data.tableNumber}`)
  if (data.customerName) lines.push(`Customer: ${data.customerName}`)
  lines.push(`Date: ${data.date}`)
  if (data.cashierName) lines.push(`Cashier: ${data.cashierName}`)
  lines.push('-'.repeat(WIDTH))

  lines.push('QTY ITEM                  TOTAL')
  lines.push('-'.repeat(WIDTH))

  for (const item of data.items) {
    const name = item.name.substring(0, 18)
    const qty = `${item.quantity}x`.padEnd(4)
    const lineTotal = `GBP${(item.price * item.quantity).toFixed(2)}`
    lines.push(`${qty}${name.padEnd(18)} ${lineTotal.padStart(8)}`)
    if (item.modifiers && item.modifiers.length > 0) {
      for (const mod of item.modifiers) {
        lines.push(`    + ${String(mod).substring(0, 24)}`)
      }
    }
    if (item.notes) {
      lines.push(`    * ${item.notes.substring(0, 24)}`)
    }
  }

  lines.push('-'.repeat(WIDTH))

  const fmtAmount = (label: string, amount: number) =>
    `${label.padEnd(19)} GBP${amount.toFixed(2).padStart(8)}`

  lines.push(fmtAmount('Subtotal', data.subtotal))
  if (data.discount > 0) {
    lines.push(`${'Discount'.padEnd(18)} -GBP${data.discount.toFixed(2).padStart(8)}`)
  }
  if (data.tax > 0) {
    lines.push(fmtAmount('Tax', data.tax))
  }
  if (data.serviceCharge > 0) {
    lines.push(fmtAmount('Service', data.serviceCharge))
  }
  lines.push('='.repeat(WIDTH))
  lines.push(fmtAmount('TOTAL', data.total))
  lines.push('='.repeat(WIDTH))

  if (data.paymentMethod) {
    lines.push(`Payment: ${data.paymentMethod} (${data.paymentStatus || 'PAID'})`)
  } else if (data.paymentStatus) {
    lines.push(padCenter(data.paymentStatus, WIDTH))
  }

  lines.push('')
  lines.push(padCenter(data.footer || 'Fresh. Tasty. Flame.', WIDTH))
  lines.push(padCenter('Thank you for your order!', WIDTH))
  lines.push('')
  lines.push('')
  lines.push('')

  const text = lines.join(LF)
  const encoder = new TextEncoder()
  const textBytes = encoder.encode(text)

  const ESC = 0x1B
  const GS = 0x1D
  const LF_BYTE = 0x0A

  const commands: number[] = [
    ESC, 0x40,
    ESC, 0x61, 0x01,
    ESC, 0x21, 0x30,
    ...textBytes.slice(0, 40),
    LF_BYTE,
    ESC, 0x61, 0x00,
    ESC, 0x21, 0x00,
    ...textBytes.slice(40),
    GS, 0x56, 0x00,
  ]

  return new Uint8Array(commands)
}

export function generateReceiptData(order: any, business: any): ReceiptData {
  return {
    businessName: business?.name || 'Flame Kebab House',
    address: '11 Wind Street, Swansea SA1 1DP',
    phone: '07393 063941',
    orderNumber: order.orderNumber,
    tableNumber: order.table?.number,
    orderType: order.type,
    cashierName: order.cashier?.name,
    items: (order.items || []).map((item: any) => {
      const modLabels: string[] = []
      if (item.selectedModifiers && typeof item.selectedModifiers === 'object') {
        for (const [modId, optIds] of Object.entries(item.selectedModifiers)) {
          const mod = item.menuItem?.modifiers?.find((m: any) => m.id === modId)
          if (Array.isArray(optIds)) {
            for (const optId of optIds) {
              const opt = mod?.options?.find((o: any) => o.id === optId)
              modLabels.push(opt ? opt.name : String(optId))
            }
          }
        }
      }
      return {
        name: item.menuItem?.name || 'Item',
        quantity: item.quantity,
        price: item.price,
        modifiers: modLabels,
        notes: item.notes || undefined,
      }
    }),
    subtotal: order.subtotal,
    tax: order.tax,
    serviceCharge: order.serviceCharge,
    discount: order.discount,
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    date: new Date(order.createdAt).toLocaleString('en-GB'),
    customerName: order.customerName,
    footer: 'Fresh. Tasty. Flame.',
  }
}

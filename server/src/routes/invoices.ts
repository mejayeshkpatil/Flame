import { Router, Response } from 'express'
import { PrismaClient } from '@prisma/client'
import { authenticate } from '../middleware/auth'
import { AuthRequest } from '../types'

const router = Router()

// Generate invoice data for an order
router.get('/orders/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, businessId: req.user!.businessId },
      include: {
        items: { include: { menuItem: true } },
        table: true,
        cashier: { select: { id: true, name: true } },
      },
    })
    if (!order) return res.status(404).json({ error: 'Order not found' })

    const business = await prisma.business.findUnique({ where: { id: order.businessId } })

    const invoice = {
      header: {
        businessName: business?.name || 'Flame Kebab House',
        businessLogo: business?.logo || '/images/flame-logo.png',
        taxNumber: '',
        address: '11 Wind Street, Swansea SA1 1DP',
        phone: '07393 063941',
      },
      order: {
        number: order.orderNumber,
        date: order.createdAt,
        type: order.type,
        status: order.status,
        table: order.table?.number || null,
        cashier: order.cashier?.name || null,
      },
      items: order.items.map(item => ({
        name: item.menuItem.name,
        quantity: item.quantity,
        price: item.price,
        total: item.price * item.quantity,
        modifiers: item.selectedModifiers || {},
      })),
      summary: {
        subtotal: order.subtotal,
        tax: order.tax,
        serviceCharge: order.serviceCharge,
        discount: order.discount,
        total: order.total,
        paid: order.paymentStatus === 'PAID' ? order.total : 0,
        due: order.paymentStatus === 'PAID' ? 0 : order.total,
      },
      payment: {
        method: order.paymentMethod || null,
        status: order.paymentStatus,
      },
      footer: {
        thankYou: 'Thank you for dining with Flame Kebab House!',
        thankYouEn: 'Fresh. Tasty. Flame. | 11 Wind Street, Swansea',
      },
    }

    res.json(invoice)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Generate invoice as plain text (for thermal printer)
router.get('/orders/:id/print', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, businessId: req.user!.businessId },
      include: {
        items: { include: { menuItem: true } },
        table: true,
      },
    })
    if (!order) return res.status(404).json({ error: 'Order not found' })

    const business = await prisma.business.findUnique({ where: { id: order.businessId } })
    const businessName = business?.name || 'Flame Kebab House'
    const currency = business?.currency === 'GBP' ? '£' : business?.currency || '£'

    let print = ''
    print += `${'='.repeat(32)}\n`
    print += `  ${businessName.toUpperCase()}\n`
    print += `  11 Wind Street, Swansea SA1 1DP\n`
    print += `  Tel: 07393 063941\n`
    print += `${'='.repeat(32)}\n`
    print += `Order #${order.orderNumber}\n`
    print += `Date: ${new Date(order.createdAt).toLocaleString('en-GB')}\n`
    if (order.table) print += `Table: ${order.table.number}\n`
    print += `${'-'.repeat(32)}\n`

    for (const item of order.items) {
      const name = item.menuItem.name
      print += `${item.quantity}x ${name}\n`
      print += `   @ ${currency}${item.price.toFixed(2)} = ${currency}${(item.price * item.quantity).toFixed(2)}\n`
    }

    print += `${'-'.repeat(32)}\n`
    print += `Subtotal:       ${currency}${order.subtotal.toFixed(2)}\n`
    if (order.discount > 0) print += `Discount:      -${currency}${order.discount.toFixed(2)}\n`
    if (order.tax > 0) print += `Tax:            ${currency}${order.tax.toFixed(2)}\n`
    if (order.serviceCharge > 0) print += `Service:        ${currency}${order.serviceCharge.toFixed(2)}\n`
    print += `${'='.repeat(32)}\n`
    print += `TOTAL:          ${currency}${order.total.toFixed(2)}\n`
    print += `Status:         ${order.paymentStatus}\n`
    print += `${'='.repeat(32)}\n`
    print += `\nThank you for choosing ${businessName}!\n`
    print += `Fresh. Tasty. Flame.\n`
    print += `\n${'='.repeat(32)}\n`

    res.type('text/plain; charset=utf-8').send(print)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

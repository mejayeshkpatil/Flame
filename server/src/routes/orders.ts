import { Router, Response } from 'express'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import { Server as SocketIOServer } from 'socket.io'
import { authenticate, requireRole } from '../middleware/auth'
import { AuthPayload, AuthRequest } from '../types'
import { extractStudentQrToken } from './students'

const router = Router()

const ORDER_INCLUDE = {
  items: {
    include: {
      menuItem: {
        include: {
          modifiers: { include: { options: true } },
        },
      },
    },
  },
  table: true,
  cashier: { select: { id: true, name: true } },
  studentMember: true,
}

async function emitTableUpdate(prisma: PrismaClient, io: SocketIOServer | undefined, businessId: string, tableId: string) {
  if (!io || !tableId) return
  try {
    const table = await prisma.table.findUnique({ where: { id: tableId } })
    if (table) {
      io.to(`business:${businessId}`).emit('table:updated', table)
    }
  } catch { /* ignore */ }
}

function generateOrderNumber(): number {
  return parseInt(Date.now().toString().slice(-6)) + Math.floor(Math.random() * 100)
}

async function resolveOrderItems(prisma: PrismaClient, items: any[]) {
  let subtotal = 0
  const orderItemsData = []

  for (const item of items) {
    const menuItem: any = await prisma.menuItem.findUnique({
      where: { id: item.menuItemId },
      include: { modifiers: { include: { options: true } } },
    })
    if (!menuItem || !menuItem.isAvailable) {
      throw Object.assign(new Error(`Item ${item.menuItemId} not available`), { statusCode: 400 })
    }

    let modifiersExtra = 0
    const selectedModifiers = item.selectedModifiers || {}
    if (Array.isArray(menuItem.modifiers) && selectedModifiers && typeof selectedModifiers === 'object') {
      for (const [modifierId, optionIds] of Object.entries(selectedModifiers)) {
        const mod = menuItem.modifiers.find((m: any) => m.id === modifierId)
        if (mod && Array.isArray(optionIds)) {
          for (const optId of optionIds) {
            const opt = mod.options?.find((o: any) => o.id === optId)
            if (opt) modifiersExtra += Number(opt.price || 0)
          }
        }
      }
    }

    const basePrice = menuItem.discountPrice || menuItem.price
    const unitPrice = Number((basePrice + modifiersExtra).toFixed(2))
    const qty = Math.max(1, Number(item.quantity) || 1)
    subtotal += unitPrice * qty
    orderItemsData.push({
      menuItemId: item.menuItemId,
      quantity: qty,
      price: unitPrice,
      notes: item.notes || null,
      selectedModifiers,
      sortOrder: item.sortOrder || 0,
    })
  }

  return { subtotal: Number(subtotal.toFixed(2)), orderItemsData }
}

/**
 * POST /api/orders
 * Create a new order (public for online ordering, authenticated for staff).
 * Emits socket event 'order:new' to business room.
 * @body {items, tableId?, customerName?, customerPhone?, type?, notes?, businessId?}
 * @returns 201 {Order}
 * @throws 400 if item not available or businessId missing
 */
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')

    if (!req.user && req.headers.authorization?.startsWith('Bearer ') && process.env.JWT_SECRET) {
      try {
        req.user = jwt.verify(req.headers.authorization.split(' ')[1], process.env.JWT_SECRET) as AuthPayload
      } catch {
        // Invalid/expired token falls back to guest checkout
      }
    }
    const {
      items,
      tableId,
      customerName,
      customerPhone,
      type,
      notes,
      studentQrToken,
      studentMemberId,
      promoCode,
      paymentStatus: requestedPaymentStatus,
      paymentMethod: requestedPaymentMethod,
      amountTendered: requestedAmountTendered,
      manualDiscountPercent,
    } = req.body

    const businessId = req.user?.businessId || req.body.businessId
    if (!businessId) return res.status(400).json({ error: 'businessId required' })
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Order items required' })
    }

    let resolved
    try {
      resolved = await resolveOrderItems(prisma, items)
    } catch (e: any) {
      if (e?.statusCode === 400) return res.status(400).json({ error: e.message })
      throw e
    }
    const { subtotal, orderItemsData } = resolved

    const settings = await prisma.business.findUnique({ where: { id: businessId } })

    // Verify Student Membership QR discount, Offer Promo Code, or manual discount
    let appliedStudent: any = null
    let discount = 0
    let discountPercent = 0
    let discountReason: string | null = null

    if (studentQrToken || studentMemberId) {
      const cleanToken = studentQrToken ? extractStudentQrToken(String(studentQrToken)) : null
      const student = await prisma.studentMember.findFirst({
        where: {
          businessId,
          ...(cleanToken ? { qrToken: cleanToken } : { id: String(studentMemberId) }),
        },
      })
      if (!student) {
        return res.status(404).json({ error: 'Invalid student membership QR code' })
      }
      if (!settings?.studentProgramEnabled) {
        return res.status(400).json({ error: 'Student membership program is disabled' })
      }
      if (student.status !== 'ACTIVE' || (student.expiresAt && student.expiresAt < new Date())) {
        return res.status(403).json({ error: 'Student membership pass is inactive or expired' })
      }
      appliedStudent = student
      discountPercent = student.discountPercent
      discountReason = 'STUDENT_QR'
      discount = Number(((subtotal * discountPercent) / 100).toFixed(2))
    } else if (promoCode && String(promoCode).trim()) {
      const cleanPromo = String(promoCode).trim().toUpperCase()
      const offer = await prisma.offer.findFirst({
        where: { businessId, promoCode: cleanPromo, isActive: true },
      })
      if (!offer || (offer.validUntil && offer.validUntil < new Date())) {
        return res.status(404).json({ error: 'Invalid or expired offer promo code' })
      }
      if (offer.minOrder > 0 && subtotal < offer.minOrder) {
        return res.status(400).json({ error: `Minimum spend £${offer.minOrder.toFixed(2)} required for ${cleanPromo}` })
      }
      discount =
        offer.discountType === 'FIXED'
          ? Number(Math.min(subtotal, offer.discountValue).toFixed(2))
          : Number(((subtotal * offer.discountValue) / 100).toFixed(2))
      discountPercent =
        offer.discountType === 'PERCENT'
          ? offer.discountValue
          : subtotal > 0
            ? Number(((discount / subtotal) * 100).toFixed(1))
            : 0
      discountReason = `OFFER:${cleanPromo}`
    } else if (req.user && manualDiscountPercent && Number(manualDiscountPercent) > 0) {
      discountPercent = Math.min(100, Math.max(0, Number(manualDiscountPercent)))
      discountReason = 'MANUAL'
      discount = Number(((subtotal * discountPercent) / 100).toFixed(2))
    }

    const discountedSubtotal = Math.max(0, subtotal - discount)
    const orderType = type || 'DINE_IN'
    const tax = Number((discountedSubtotal * (settings ? settings.taxRate / 100 : 0.15)).toFixed(2))
    const serviceCharge = orderType === 'DINE_IN'
      ? Number((discountedSubtotal * (settings ? settings.serviceChargeRate / 100 : 0.1)).toFixed(2))
      : 0
    const total = Number((discountedSubtotal + tax + serviceCharge).toFixed(2))

    const isStaff = Boolean(req.user)
    const finalPaymentStatus = isStaff && requestedPaymentStatus === 'PAID' ? 'PAID' : 'UNPAID'
    const finalPaymentMethod = isStaff && requestedPaymentMethod ? requestedPaymentMethod : (requestedPaymentMethod || null)
    const parsedTendered = isStaff && requestedAmountTendered !== undefined && requestedAmountTendered !== null
      ? Number(requestedAmountTendered)
      : null
    const changeDue = parsedTendered !== null && finalPaymentMethod === 'CASH'
      ? Number(Math.max(0, parsedTendered - total).toFixed(2))
      : null

    const orderNumber = generateOrderNumber()

    // Update table status if dine-in before creating order so included table reflects OCCUPIED
    if (tableId) {
      await prisma.table.update({
        where: { id: tableId },
        data: { status: 'OCCUPIED' },
      })
    }

    const order = await prisma.order.create({
      data: {
        businessId,
        orderNumber,
        tableId: tableId || null,
        customerName: customerName || appliedStudent?.fullName || null,
        customerPhone: customerPhone || appliedStudent?.phone || null,
        type: orderType,
        paymentStatus: finalPaymentStatus,
        paymentMethod: finalPaymentMethod,
        amountTendered: parsedTendered,
        changeDue,
        subtotal,
        tax,
        serviceCharge,
        discount,
        discountPercent,
        discountReason,
        studentMemberId: appliedStudent?.id || null,
        total,
        notes: notes || null,
        isOnlineOrder: !req.user,
        cashierId: req.user?.userId || null,
        items: { create: orderItemsData },
      },
      include: ORDER_INCLUDE,
    })

    if (appliedStudent) {
      await prisma.studentMember.update({
        where: { id: appliedStudent.id },
        data: {
          totalOrders: { increment: 1 },
          totalSaved: { increment: discount },
        },
      })
    }

    // Emit socket event for kitchen display, POS, and live floor plan
    io.to(`business:${businessId}`).emit('order:new', order)
    if (tableId) {
      await emitTableUpdate(prisma, io, businessId, tableId)
    }

    res.status(201).json(order)
  } catch (error) {
    console.error('Create order error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * GET /api/orders
 * Get orders with optional filters (status, type, date range).
 * @query {status?, type?, dateFrom?, dateTo?, limit?}
 * @returns {Order[]}
 */
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { status, type, dateFrom, dateTo, limit } = req.query

    const where: any = { businessId: req.user!.businessId }
    if (status) {
      const statuses = (status as string).split(',').map(s => s.trim()).filter(Boolean)
      where.status = statuses.length > 1 ? { in: statuses } : statuses[0]
    }
    if (type) where.type = type as string
    if (dateFrom || dateTo) {
      where.createdAt = {}
      if (dateFrom) where.createdAt.gte = new Date(dateFrom as string)
      if (dateTo) where.createdAt.lte = new Date(dateTo as string)
    }

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit ? parseInt(limit as string) : 100,
      include: ORDER_INCLUDE,
    })
    res.json(orders)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * GET /api/orders/:id
 * Get a single order by ID.
 * @returns {Order}
 * @throws 404 if order not found
 */
router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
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
    res.json(order)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PATCH /api/orders/:id/status
 * Update order status. Frees the table when delivered if no active orders remain.
 * Emits socket event 'order:statusUpdate'.
 * @body {status: OrderStatus}
 * @returns {Order}
 */
router.patch('/:id/status', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const { status } = req.body

    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { status },
      include: ORDER_INCLUDE,
    })

    // If order is delivered, free the table
    if (status === 'DELIVERED' && order.tableId) {
      // Check if table has other active orders
      const activeOrders = await prisma.order.count({
        where: { tableId: order.tableId, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
      })
      if (activeOrders === 0) {
        await prisma.table.update({
          where: { id: order.tableId! },
          data: { status: 'AVAILABLE' },
        })
      }
      await emitTableUpdate(prisma, io, order.businessId, order.tableId)
    }

    io.to(`business:${order.businessId}`).emit('order:statusUpdate', order)
    io.to(`order:${order.orderNumber}`).emit('order:statusUpdate', order)
    res.json(order)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PATCH /api/orders/:orderId/items/:itemId/status
 * Update status of an individual item within an order (used by kitchen display).
 * Emits socket event 'order:itemStatusUpdate'.
 * @body {status: OrderStatus}
 * @returns {OrderItem}
 */
router.patch('/:orderId/items/:itemId/status', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const { status } = req.body

    const item = await prisma.orderItem.update({
      where: { id: req.params.itemId },
      data: { status },
      include: { menuItem: true },
    })

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: ORDER_INCLUDE,
    })

    if (order) {
      io.to(`business:${order.businessId}`).emit('order:itemStatusUpdate', {
        orderId: order.id,
        item,
        order,
      })
      io.to(`order:${order.orderNumber}`).emit('order:itemStatusUpdate', {
        orderId: order.id,
        item,
        order,
      })
    }

    res.json(item)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PATCH /api/orders/:id/payment
 * Update payment status and method for an order.
 * Frees the table when paid if no active orders remain.
 * Emits socket event 'order:paymentUpdate'.
 * @body {paymentStatus: PaymentStatus, paymentMethod?: PaymentMethod}
 * @returns {Order}
 */
router.patch('/:id/payment', authenticate, requireRole('ADMIN', 'MANAGER', 'CASHIER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const { paymentStatus, paymentMethod } = req.body

    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { paymentStatus, paymentMethod },
      include: ORDER_INCLUDE,
    })

    // Free table when paid
    if (paymentStatus === 'PAID' && order.tableId) {
      const activeOrders = await prisma.order.count({
        where: { tableId: order.tableId, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
      })
      if (activeOrders === 0) {
        await prisma.table.update({
          where: { id: order.tableId! },
          data: { status: 'AVAILABLE' },
        })
      }
      await emitTableUpdate(prisma, io, order.businessId, order.tableId)
    }

    io.to(`business:${order.businessId}`).emit('order:paymentUpdate', order)
    io.to(`order:${order.orderNumber}`).emit('order:paymentUpdate', order)
    res.json(order)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PATCH /api/orders/:id/cancel
 * Cancel an order and free its table.
 * Emits socket event 'order:cancelled'.
 * @returns {Order}
 */
router.patch('/:id/cancel', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')

    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { status: 'CANCELLED' },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    if (order.tableId) {
      await prisma.table.update({
        where: { id: order.tableId },
        data: { status: 'AVAILABLE' },
      })
      await emitTableUpdate(prisma, io, order.businessId, order.tableId)
    }

    io.to(`business:${order.businessId}`).emit('order:cancelled', order)
    io.to(`order:${order.orderNumber}`).emit('order:cancelled', order)
    res.json(order)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * GET /api/orders/track/:orderNumber
 * Public endpoint to look up an order by its order number.
 * @query {businessId: string}
 * @returns {Order}
 * @throws 400 if invalid order number
 * @throws 404 if order not found
 */
router.get('/track/:orderNumber', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const orderNumber = parseInt(req.params.orderNumber)
    const businessId = req.query.businessId as string

    if (!orderNumber) return res.status(400).json({ error: 'Invalid order number' })

    const order = await prisma.order.findFirst({
      where: businessId ? { orderNumber, businessId } : { orderNumber },
      include: ORDER_INCLUDE,
    })

    if (!order) return res.status(404).json({ error: 'Order not found' })

    res.json(order)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * POST /api/orders/call-waiter
 * Public endpoint for customers to call a waiter from their table.
 * Emits socket event 'waiter:called'.
 * @body {tableId?, businessId, message?}
 * @returns {success, callData}
 */
router.post('/call-waiter', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const { tableId, businessId, message } = req.body

    const table = tableId ? await prisma.table.findUnique({ where: { id: tableId } }) : null

    const callData = {
      tableId,
      tableNumber: table?.number || 'Unknown',
      message: message || 'Waiter assistance requested',
      timestamp: new Date().toISOString(),
    }

    io.to(`business:${businessId}`).emit('waiter:called', callData)

    res.json({ success: true, callData })
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * GET /api/orders/active
 * Get the active (non-delivered/non-cancelled) order for a table.
 * @query {tableId: string, businessId: string}
 * @returns {Order | null}
 * @throws 400 if tableId or businessId missing
 */
router.get('/active', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { tableId, businessId } = req.query

    if (!tableId || !businessId) {
      return res.status(400).json({ error: 'tableId and businessId required' })
    }

    const order = await prisma.order.findFirst({
      where: {
        tableId: tableId as string,
        businessId: businessId as string,
        status: { notIn: ['DELIVERED', 'CANCELLED'] },
      },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    })

    res.json(order)
  } catch (error) {
    console.error('Get active order error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * POST /api/orders/:id/items
 * Add items to an existing order (continue ordering).
 * Emits socket events 'order:statusUpdate' and 'kitchen:itemsAdded'.
 * @body {items: Array<{menuItemId, quantity, notes?, selectedModifiers?}>}
 * @returns {Order} updated order
 * @throws 400 if order is delivered/cancelled or item unavailable
 * @throws 404 if order not found
 */
router.post('/:id/items', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const { items } = req.body
    const orderId = req.params.id

    const existingOrder = await prisma.order.findUnique({
      where: { id: orderId },
      include: { table: true },
    })
    if (!existingOrder) return res.status(404).json({ error: 'Order not found' })
    if (existingOrder.status === 'DELIVERED' || existingOrder.status === 'CANCELLED') {
      return res.status(400).json({ error: 'Cannot add items to delivered/cancelled order' })
    }

    let resolved
    try {
      resolved = await resolveOrderItems(prisma, items)
    } catch (e: any) {
      if (e?.statusCode === 400) return res.status(400).json({ error: e.message })
      throw e
    }
    const { subtotal: additionalSubtotal, orderItemsData: newItemsData } = resolved

    const settings = await prisma.business.findUnique({ where: { id: existingOrder.businessId } })
    const additionalDiscount = existingOrder.discountPercent > 0
      ? Number(((additionalSubtotal * existingOrder.discountPercent) / 100).toFixed(2))
      : 0
    const discountedAddition = Math.max(0, additionalSubtotal - additionalDiscount)
    const tax = Number((discountedAddition * (settings ? settings.taxRate / 100 : 0.15)).toFixed(2))
    const serviceCharge = existingOrder.type === 'DINE_IN'
      ? Number((discountedAddition * (settings ? settings.serviceChargeRate / 100 : 0.1)).toFixed(2))
      : 0

    const updatedOrder = await prisma.order.update({
      where: { id: orderId },
      data: {
        subtotal: { increment: additionalSubtotal },
        discount: { increment: additionalDiscount },
        tax: { increment: tax },
        serviceCharge: { increment: serviceCharge },
        total: { increment: Number((discountedAddition + tax + serviceCharge).toFixed(2)) },
        items: { create: newItemsData },
        status: 'PENDING',
      },
      include: ORDER_INCLUDE,
    })

    if (existingOrder.studentMemberId && additionalDiscount > 0) {
      await prisma.studentMember.update({
        where: { id: existingOrder.studentMemberId },
        data: { totalSaved: { increment: additionalDiscount } },
      })
    }

    // Re-occupy table if it was freed
    if (existingOrder.tableId) {
      await prisma.table.update({
        where: { id: existingOrder.tableId },
        data: { status: 'OCCUPIED' },
      })
      await emitTableUpdate(prisma, io, existingOrder.businessId, existingOrder.tableId)
    }

    // Emit as a new order update to kitchen
    io.to(`business:${existingOrder.businessId}`).emit('order:statusUpdate', updatedOrder)
    io.to(`order:${updatedOrder.orderNumber}`).emit('order:statusUpdate', updatedOrder)
    io.to(`business:${existingOrder.businessId}`).emit('kitchen:itemsAdded', {
      orderId,
      items: newItemsData,
      order: updatedOrder,
    })

    res.json(updatedOrder)
  } catch (error) {
    console.error('Add items to order error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * GET /api/orders/:id/receipt
 * Generate receipt data for an order (for thermal printer).
 * @returns {receiptData} formatted receipt object
 * @throws 404 if order not found
 */
router.get('/:id/receipt', authenticate, async (req: AuthRequest, res: Response) => {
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

    const business = await prisma.business.findUnique({ where: { id: req.user!.businessId } })

    const { generateReceiptData } = require('../services/printer')
    const receiptData = generateReceiptData(order, business)

    res.json(receiptData)
  } catch (error) {
    console.error('Receipt error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * POST /api/orders/:id/split
 * Split an order's items into multiple new orders.
 * @body {splits: Array<{items: string[]}>}
 * @returns {original: Order, splits: Order[]}
 * @throws 400 if order is already paid
 * @throws 404 if original order not found
 */
router.post('/:id/split', authenticate, requireRole('ADMIN', 'MANAGER', 'CASHIER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: any = req.app.get('io')
    const { splits } = req.body // [{ items: string[] }] - array of item ID groups

    const originalOrder = await prisma.order.findFirst({
      where: { id: req.params.id, businessId: req.user!.businessId },
      include: { items: true, table: true },
    })

    if (!originalOrder) return res.status(404).json({ error: 'Order not found' })
    if (originalOrder.paymentStatus === 'PAID') return res.status(400).json({ error: 'Cannot split a paid order' })

    const newOrders = []
    const movedItemIds: string[] = []

    for (const split of splits) {
      const itemIds = split.items as string[]
      if (!itemIds.length) continue

      const splitItems = originalOrder.items.filter(i => itemIds.includes(i.id))
      if (!splitItems.length) continue

      let splitSubtotal = 0
      for (const item of splitItems) {
        splitSubtotal += item.price * item.quantity
      }

      const settings = await prisma.business.findUnique({ where: { id: req.user!.businessId } })
      const tax = splitSubtotal * (settings ? settings.taxRate / 100 : 0.15)
      const serviceCharge = originalOrder.type === 'DINE_IN' ? splitSubtotal * (settings ? settings.serviceChargeRate / 100 : 0.1) : 0
      const total = splitSubtotal + tax + serviceCharge

      // Update items to new order
      const newOrder = await prisma.order.create({
        data: {
          businessId: originalOrder.businessId,
          orderNumber: generateOrderNumber(),
          tableId: originalOrder.tableId,
          customerName: originalOrder.customerName,
          type: originalOrder.type,
          subtotal: splitSubtotal,
          tax,
          serviceCharge,
          total,
          isOnlineOrder: false,
        },
      })

      // Move items to new order
      await prisma.orderItem.updateMany({
        where: { id: { in: itemIds } },
        data: { orderId: newOrder.id },
      })

      movedItemIds.push(...itemIds)

      const fullOrder = await prisma.order.findUnique({
        where: { id: newOrder.id },
        include: { items: { include: { menuItem: true } }, table: true },
      })

      newOrders.push(fullOrder)
      io.to(`business:${originalOrder.businessId}`).emit('order:new', fullOrder)
    }

    // Remove moved items from original order totals
    const remainingItems = originalOrder.items.filter(i => !movedItemIds.includes(i.id))
    if (remainingItems.length > 0) {
      let remainingSubtotal = 0
      for (const item of remainingItems) {
        remainingSubtotal += item.price * item.quantity
      }
      const settings = await prisma.business.findUnique({ where: { id: req.user!.businessId } })
      const tax = remainingSubtotal * (settings ? settings.taxRate / 100 : 0.15)
      const serviceCharge = originalOrder.type === 'DINE_IN' ? remainingSubtotal * (settings ? settings.serviceChargeRate / 100 : 0.1) : 0

      await prisma.order.update({
        where: { id: originalOrder.id },
        data: {
          subtotal: remainingSubtotal,
          tax,
          serviceCharge,
          total: remainingSubtotal + tax + serviceCharge,
        },
      })
    }

    const updatedOriginal = await prisma.order.findUnique({
      where: { id: originalOrder.id },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    io.to(`business:${originalOrder.businessId}`).emit('order:statusUpdate', updatedOriginal)

    res.json({ original: updatedOriginal, splits: newOrders })
  } catch (error) {
    console.error('Split bill error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * GET /api/orders/customer/:phone
 * Public endpoint to get recent orders by customer phone number.
 * @query {businessId: string}
 * @returns {Order[]} last 10 orders
 */
router.get('/customer/:phone', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { phone } = req.params
    const businessId = req.query.businessId as string

    const orders = await prisma.order.findMany({
      where: { customerPhone: phone, businessId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        items: { include: { menuItem: true } },
        table: true,
      },
    })

    res.json(orders)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

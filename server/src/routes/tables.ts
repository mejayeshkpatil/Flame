import { Router, Response } from 'express'
import { PrismaClient } from '@prisma/client'
import QRCode from 'qrcode'
import { authenticate, requireRole } from '../middleware/auth'
import { AuthRequest } from '../types'

const router = Router()

/**
 * GET /api/tables
 * Get all active tables for the current business with active dine-in order summary,
 * sorted numerically by table number.
 */
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const tables = await prisma.table.findMany({
      where: { businessId: req.user!.businessId, isActive: true },
      include: {
        orders: {
          where: { status: { notIn: ['DELIVERED', 'CANCELLED'] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            orderNumber: true,
            total: true,
            status: true,
            paymentStatus: true,
            createdAt: true,
            customerName: true,
            _count: { select: { items: true } },
          },
        },
      },
    })

    const sorted = tables
      .sort((a, b) => {
        const na = parseInt(a.number, 10)
        const nb = parseInt(b.number, 10)
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb
        return a.number.localeCompare(b.number)
      })
      .map(({ orders, ...table }) => ({
        ...table,
        activeOrder: orders[0]
          ? {
              ...orders[0],
              itemsCount: orders[0]._count.items,
            }
          : null,
      }))

    res.json(sorted)
  } catch (error) {
    console.error('Get tables error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PUT /api/tables/layout
 * Bulk-update floor plan coordinates (posX, posY, shape, zone) for tables.
 */
router.put('/layout', authenticate, requireRole('ADMIN', 'MANAGER', 'CASHIER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { tables } = req.body as {
      tables: Array<{ id: string; posX: number; posY: number; shape?: string; zone?: string }>
    }

    if (!Array.isArray(tables)) {
      return res.status(400).json({ error: 'tables array required' })
    }

    await prisma.$transaction(
      tables.map((t) =>
        prisma.table.updateMany({
          where: { id: t.id, businessId: req.user!.businessId },
          data: {
            posX: Math.max(0, Math.min(92, Math.round(t.posX))),
            posY: Math.max(0, Math.min(88, Math.round(t.posY))),
            ...(t.shape ? { shape: t.shape } : {}),
            ...(t.zone ? { zone: t.zone } : {}),
          },
        })
      )
    )

    const updated = await prisma.table.findMany({
      where: { businessId: req.user!.businessId, isActive: true },
    })
    const io = req.app.get('io')
    io?.to(`business:${req.user!.businessId}`).emit('table:updated', { tables: updated })
    res.json(updated)
  } catch (error) {
    console.error('Update layout error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * POST /api/tables
 * Create a new table and generate its QR code for self-ordering.
 */
router.post('/', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { number, capacity, posX, posY, shape, zone } = req.body
    const domain = process.env.FRONTEND_URL || 'http://localhost:5173'

    const count = await prisma.table.count({ where: { businessId: req.user!.businessId, isActive: true } })
    const defaultX = posX !== undefined ? Number(posX) : 8 + (count % 4) * 23
    const defaultY = posY !== undefined ? Number(posY) : 12 + Math.floor(count / 4) * 28

    const table = await prisma.table.create({
      data: {
        number: String(number),
        capacity: Number(capacity) || 4,
        posX: defaultX,
        posY: defaultY,
        shape: shape || 'SQUARE',
        zone: zone || 'Main Hall',
        businessId: req.user!.businessId,
      },
    })

    const qrData = `${domain}/menu?businessId=${req.user!.businessId}&tableId=${table.id}&table=${table.number}`
    const qrCode = await QRCode.toDataURL(qrData)

    const updated = await prisma.table.update({
      where: { id: table.id },
      data: { qrCode },
    })
    req.app.get('io')?.to(`business:${req.user!.businessId}`).emit('table:updated', updated)
    res.status(201).json(updated)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PUT /api/tables/:id
 * Update a table's properties.
 */
router.put('/:id', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const table = await prisma.table.update({
      where: { id: req.params.id },
      data: req.body,
    })
    res.json(table)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * DELETE /api/tables/:id
 * Soft-delete a table (sets isActive to false).
 */
router.delete('/:id', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    await prisma.table.update({
      where: { id: req.params.id },
      data: { isActive: false },
    })
    res.json({ message: 'Table removed' })
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PATCH /api/tables/:id/status
 * Update a table's status (AVAILABLE, OCCUPIED, RESERVED, MAINTENANCE).
 */
router.patch('/:id/status', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { status } = req.body
    const table = await prisma.table.update({
      where: { id: req.params.id },
      data: { status },
    })
    req.app.get('io')?.to(`business:${req.user!.businessId}`).emit('table:updated', table)
    res.json(table)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * POST /api/tables/:id/regenerate-qr
 * Regenerate the QR code for a table.
 */
router.post('/:id/regenerate-qr', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const domain = process.env.FRONTEND_URL || 'http://localhost:5173'
    const table = await prisma.table.findUnique({ where: { id: req.params.id } })
    if (!table) return res.status(404).json({ error: 'Table not found' })

    const qrData = `${domain}/menu?businessId=${table.businessId}&tableId=${table.id}&table=${table.number}`
    const qrCode = await QRCode.toDataURL(qrData)

    const updated = await prisma.table.update({
      where: { id: table.id },
      data: { qrCode },
    })
    res.json(updated)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

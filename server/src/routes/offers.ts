import { Router, Response } from 'express'
import { PrismaClient } from '@prisma/client'
import { Server as SocketIOServer } from 'socket.io'
import { authenticate, requireRole } from '../middleware/auth'
import { AuthRequest } from '../types'

const router = Router()

function emitOffersUpdated(io: SocketIOServer | undefined, businessId: string, offers?: any[]) {
  if (!io || !businessId) return
  io.to(`business:${businessId}`).emit('offers:updated', { businessId, offers })
}

/**
 * GET /api/offers/public
 * Public active offers & promo codes for homepage / offers page / cart.
 */
router.get('/public', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    let businessId = req.query.businessId as string | undefined
    if (!businessId) {
      const biz = await prisma.business.findFirst({ select: { id: true } })
      businessId = biz?.id
    }
    if (!businessId) return res.json([])

    const now = new Date()
    const offers = await prisma.offer.findMany({
      where: {
        businessId,
        isActive: true,
        OR: [{ validUntil: null }, { validUntil: { gte: now } }],
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    })
    res.json(offers)
  } catch (error) {
    console.error('Public offers error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * POST /api/offers/validate
 * Validate a promo code against subtotal for instant cart / POS feedback.
 */
router.post('/validate', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { promoCode, subtotal = 0 } = req.body
    let businessId = req.body.businessId as string | undefined

    if (!promoCode || !String(promoCode).trim()) {
      return res.status(400).json({ error: 'Promo code is required' })
    }
    if (!businessId) {
      const biz = await prisma.business.findFirst({ select: { id: true } })
      businessId = biz?.id
    }
    if (!businessId) return res.status(404).json({ error: 'Business not found' })

    const code = String(promoCode).trim().toUpperCase()
    const offer = await prisma.offer.findFirst({
      where: { businessId, promoCode: code },
    })

    if (!offer || !offer.isActive) {
      return res.status(404).json({ error: 'Offer code is invalid or paused' })
    }
    if (offer.validUntil && offer.validUntil < new Date()) {
      return res.status(400).json({ error: 'This offer has expired' })
    }
    const orderSubtotal = Number(subtotal) || 0
    if (offer.minOrder > 0 && orderSubtotal < offer.minOrder) {
      return res.status(400).json({
        error: `Minimum order £${offer.minOrder.toFixed(2)} required for ${offer.promoCode}`,
      })
    }

    const discountAmount =
      offer.discountType === 'FIXED'
        ? Number(Math.min(orderSubtotal, offer.discountValue).toFixed(2))
        : Number(((orderSubtotal * offer.discountValue) / 100).toFixed(2))
    const discountPercent =
      offer.discountType === 'PERCENT'
        ? offer.discountValue
        : orderSubtotal > 0
          ? Number(((discountAmount / orderSubtotal) * 100).toFixed(1))
          : 0

    res.json({
      valid: true,
      offer,
      discountAmount,
      discountPercent,
    })
  } catch (error) {
    console.error('Validate offer error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * GET /api/offers
 * Staff view of all offers (active & paused).
 */
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const offers = await prisma.offer.findMany({
      where: { businessId: req.user!.businessId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    })
    res.json(offers)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * POST /api/offers
 */
router.post('/', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const {
      title, subtitle, description, badge, promoCode,
      discountType, discountValue, minOrder, image,
      isActive, isFeatured, validUntil, sortOrder,
    } = req.body

    if (!title) return res.status(400).json({ error: 'Offer title required' })

    const offer = await prisma.offer.create({
      data: {
        businessId: req.user!.businessId,
        title: String(title).trim(),
        subtitle: subtitle ? String(subtitle).trim() : null,
        description: description ? String(description).trim() : null,
        badge: badge ? String(badge).trim() : null,
        promoCode: promoCode ? String(promoCode).trim().toUpperCase() : null,
        discountType: discountType === 'FIXED' ? 'FIXED' : 'PERCENT',
        discountValue: Number(discountValue) || 0,
        minOrder: Number(minOrder) || 0,
        image: image || null,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
        isFeatured: isFeatured !== undefined ? Boolean(isFeatured) : true,
        validUntil: validUntil ? new Date(validUntil) : null,
        sortOrder: Number(sortOrder) || 0,
      },
    })

    emitOffersUpdated(io, req.user!.businessId)
    res.status(201).json(offer)
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return res.status(400).json({ error: 'Promo code already exists' })
    }
    console.error('Create offer error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PUT /api/offers/:id
 */
router.put('/:id', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const data: any = { ...req.body }
    if (data.promoCode !== undefined) {
      data.promoCode = data.promoCode ? String(data.promoCode).trim().toUpperCase() : null
    }
    if (data.discountValue !== undefined) data.discountValue = Number(data.discountValue) || 0
    if (data.minOrder !== undefined) data.minOrder = Number(data.minOrder) || 0
    if (data.sortOrder !== undefined) data.sortOrder = Number(data.sortOrder) || 0
    if (data.validUntil !== undefined) {
      data.validUntil = data.validUntil ? new Date(data.validUntil) : null
    }

    const offer = await prisma.offer.update({
      where: { id: req.params.id },
      data,
    })

    emitOffersUpdated(io, req.user!.businessId)
    res.json(offer)
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return res.status(400).json({ error: 'Promo code already exists' })
    }
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * PATCH /api/offers/:id/toggle
 */
router.patch('/:id/toggle', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    const existing = await prisma.offer.findUnique({ where: { id: req.params.id } })
    if (!existing) return res.status(404).json({ error: 'Offer not found' })

    const updated = await prisma.offer.update({
      where: { id: req.params.id },
      data: { isActive: !existing.isActive },
    })

    emitOffersUpdated(io, req.user!.businessId)
    res.json(updated)
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

/**
 * DELETE /api/offers/:id
 */
router.delete('/:id', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const io: SocketIOServer = req.app.get('io')
    await prisma.offer.delete({ where: { id: req.params.id } })
    emitOffersUpdated(io, req.user!.businessId)
    res.json({ message: 'Offer deleted' })
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

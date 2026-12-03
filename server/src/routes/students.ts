import { Router, Response } from 'express'
import crypto from 'crypto'
import { PrismaClient } from '@prisma/client'
import { authenticate, requireRole } from '../middleware/auth'
import { AuthRequest } from '../types'

const router = Router()

function generateStudentQrToken(): string {
  const random = crypto.randomBytes(4).toString('hex').toUpperCase()
  return `FLAME-STU-${random}`
}

/**
 * Extract QR token from either a raw code (FLAME-STU-XXXX) or a full URL containing ?studentQr=...
 */
export function extractStudentQrToken(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.includes('studentQr=')) {
      const url = trimmed.startsWith('http') ? new URL(trimmed) : new URL(`https://flame.local/${trimmed.replace(/^\//, '')}`)
      const qp = url.searchParams.get('studentQr')
      if (qp) return qp.trim().toUpperCase()
    }
  } catch {
    // Fall back to regex/raw parsing
  }
  const match = trimmed.match(/FLAME-STU-[A-Z0-9-]+/i)
  return match ? match[0].toUpperCase() : trimmed.toUpperCase()
}

// Public: get student membership config for default or specified business
router.get('/public-config', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const businessId = req.query.businessId as string | undefined
    const business = businessId
      ? await prisma.business.findUnique({ where: { id: businessId } })
      : await prisma.business.findFirst()

    if (!business) return res.status(404).json({ error: 'Restaurant not found' })

    res.json({
      businessId: business.id,
      businessName: business.name,
      enabled: business.studentProgramEnabled,
      discountPercent: business.studentDiscountPercent,
    })
  } catch (error) {
    console.error('Public student config error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Public: register as a Flame Student Member and receive a QR pass token
router.post('/register', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { businessId, fullName, studentIdNumber, university, email, phone } = req.body

    if (!fullName || !studentIdNumber || !phone) {
      return res.status(400).json({ error: 'Full name, student ID, and phone are required' })
    }

    const business = businessId
      ? await prisma.business.findUnique({ where: { id: businessId } })
      : await prisma.business.findFirst()

    if (!business) return res.status(404).json({ error: 'Restaurant not found' })
    if (!business.studentProgramEnabled) {
      return res.status(400).json({ error: 'Student membership program is currently disabled' })
    }

    // Reuse existing active pass for same student ID or phone if already registered
    const existing = await prisma.studentMember.findFirst({
      where: {
        businessId: business.id,
        OR: [
          { studentIdNumber: studentIdNumber.trim() },
          { phone: phone.trim() },
        ],
      },
    })

    if (existing) {
      const updated = await prisma.studentMember.update({
        where: { id: existing.id },
        data: {
          fullName: fullName.trim(),
          university: university?.trim() || existing.university,
          email: email?.trim() || existing.email,
        },
      })
      return res.json(updated)
    }

    const expiresAt = new Date()
    expiresAt.setFullYear(expiresAt.getFullYear() + 1)

    const student = await prisma.studentMember.create({
      data: {
        businessId: business.id,
        fullName: fullName.trim(),
        studentIdNumber: studentIdNumber.trim(),
        university: university?.trim() || null,
        email: email?.trim() || null,
        phone: phone.trim(),
        qrToken: generateStudentQrToken(),
        discountPercent: business.studentDiscountPercent,
        status: 'ACTIVE',
        expiresAt,
      },
    })

    res.status(201).json(student)
  } catch (error) {
    console.error('Student register error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Public: verify a student QR code / token (used by customer cart and cashier POS)
router.get('/verify/:code', async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const token = extractStudentQrToken(req.params.code)
    const businessId = req.query.businessId as string | undefined

    if (!token) return res.status(400).json({ valid: false, error: 'QR code is required' })

    const student = await prisma.studentMember.findFirst({
      where: {
        qrToken: token,
        ...(businessId ? { businessId } : {}),
      },
      include: { business: { select: { studentProgramEnabled: true, studentDiscountPercent: true } } },
    })

    if (!student) {
      return res.status(404).json({ valid: false, error: 'Student membership pass not found' })
    }
    if (!student.business.studentProgramEnabled) {
      return res.status(400).json({ valid: false, error: 'Student membership program is disabled' })
    }
    if (student.status !== 'ACTIVE') {
      return res.status(403).json({ valid: false, error: 'Student membership is suspended' })
    }
    if (student.expiresAt && student.expiresAt < new Date()) {
      return res.status(403).json({ valid: false, error: 'Student membership has expired' })
    }

    res.json({
      valid: true,
      student: {
        id: student.id,
        fullName: student.fullName,
        studentIdNumber: student.studentIdNumber,
        university: student.university,
        phone: student.phone,
        qrToken: student.qrToken,
        discountPercent: student.discountPercent,
        expiresAt: student.expiresAt,
        totalOrders: student.totalOrders,
        totalSaved: student.totalSaved,
      },
    })
  } catch (error) {
    console.error('Student verify error:', error)
    res.status(500).json({ valid: false, error: 'Internal server error' })
  }
})

// Staff: list or search student members
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const q = (req.query.q as string | undefined)?.trim()

    const where: any = { businessId: req.user!.businessId }
    if (q) {
      where.OR = [
        { fullName: { contains: q } },
        { studentIdNumber: { contains: q } },
        { phone: { contains: q } },
        { qrToken: { contains: q.toUpperCase() } },
        { university: { contains: q } },
      ]
    }

    const students = await prisma.studentMember.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })
    res.json(students)
  } catch (error) {
    console.error('List students error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

// Staff (Admin/Manager): update student member status or discount percent
router.patch('/:id', authenticate, requireRole('ADMIN', 'MANAGER'), async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma')
    const { status, discountPercent, fullName, university } = req.body

    const existing = await prisma.studentMember.findFirst({
      where: { id: req.params.id, businessId: req.user!.businessId },
    })
    if (!existing) return res.status(404).json({ error: 'Student member not found' })

    const updated = await prisma.studentMember.update({
      where: { id: existing.id },
      data: {
        ...(status !== undefined ? { status } : {}),
        ...(discountPercent !== undefined ? { discountPercent: Number(discountPercent) } : {}),
        ...(fullName !== undefined ? { fullName } : {}),
        ...(university !== undefined ? { university } : {}),
      },
    })
    res.json(updated)
  } catch (error) {
    console.error('Update student error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

export default router

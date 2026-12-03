import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

const prisma = new PrismaClient()

async function main() {
  const business = await prisma.business.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {
      name: 'Flame',
      nameAr: 'مطعم فليم',
      taxRate: 8,
      serviceChargeRate: 0,
      currency: 'USD',
      studentProgramEnabled: true,
      studentDiscountPercent: 15,
    },
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Flame',
      nameAr: 'مطعم فليم',
      taxRate: 8,
      serviceChargeRate: 0,
      currency: 'USD',
      wifiDuration: 120,
      studentProgramEnabled: true,
      studentDiscountPercent: 15,
    },
  })

  // Staff accounts (Owner/Admin, Cashier, Chef)
  const adminPassword = await bcrypt.hash('admin123', 12)
  await prisma.user.upsert({
    where: { email: 'admin@flame.rest' },
    update: { password: adminPassword, pin: '1001', role: 'ADMIN', isActive: true },
    create: {
      name: 'Flame Owner',
      email: 'admin@flame.rest',
      password: adminPassword,
      phone: '555-0100',
      role: 'ADMIN',
      pin: '1001',
      businessId: business.id,
    },
  })

  const cashierPassword = await bcrypt.hash('cashier123', 12)
  await prisma.user.upsert({
    where: { email: 'cashier@flame.rest' },
    update: { password: cashierPassword, pin: '2002', role: 'CASHIER', isActive: true },
    create: {
      name: 'Flame Cashier',
      email: 'cashier@flame.rest',
      password: cashierPassword,
      phone: '555-0102',
      role: 'CASHIER',
      pin: '2002',
      businessId: business.id,
    },
  })

  const chefPassword = await bcrypt.hash('chef123', 12)
  await prisma.user.upsert({
    where: { email: 'chef@flame.rest' },
    update: { password: chefPassword, pin: '3003', role: 'CHEF', isActive: true },
    create: {
      name: 'Flame Head Chef',
      email: 'chef@flame.rest',
      password: chefPassword,
      phone: '555-0103',
      role: 'CHEF',
      pin: '3003',
      businessId: business.id,
    },
  })

  // Cleanly re-seed Flame menu only if no Flame categories exist yet
  const existingCategories = await prisma.menuCategory.count({ where: { businessId: business.id } })
  if (existingCategories === 0) {
    const burgersCat = await prisma.menuCategory.create({
      data: {
        businessId: business.id,
        name: 'Flame Burgers',
        nameAr: 'برجر فليم',
        description: 'Char-grilled smashed & wood-fired burgers',
        sortOrder: 1,
      },
    })

    const grillsCat = await prisma.menuCategory.create({
      data: {
        businessId: business.id,
        name: 'Wood-Fired Grills',
        nameAr: 'مشويات الحطب',
        description: 'Open-flame steaks, skewers, and platters',
        sortOrder: 2,
      },
    })

    const sidesCat = await prisma.menuCategory.create({
      data: {
        businessId: business.id,
        name: 'Sides & Starters',
        nameAr: 'المقبلات والبطاطس',
        sortOrder: 3,
      },
    })

    const drinksCat = await prisma.menuCategory.create({
      data: {
        businessId: business.id,
        name: 'Drinks & Shakes',
        nameAr: 'المشروبات',
        sortOrder: 4,
      },
    })

    const classicBurger = await prisma.menuItem.create({
      data: {
        categoryId: burgersCat.id,
        name: 'Flame Classic Smash',
        nameAr: 'فليم سماش كلاسيك',
        description: 'Double seared beef patty, aged cheddar, caramelized onions, smoky Flame sauce',
        price: 12.5,
        prepTime: 10,
        sortOrder: 1,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: burgersCat.id,
        name: 'Smoky Blaze Chicken',
        nameAr: 'دجاج بليز المدخن',
        description: 'Char-grilled crispy chicken, chipotle glaze, pickles, brioche bun',
        price: 11.5,
        prepTime: 10,
        sortOrder: 2,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: burgersCat.id,
        name: 'Truffle Ember Melt',
        nameAr: 'ترافل إمبر ميلت',
        description: 'Wagyu patty, swiss cheese, roasted mushrooms, truffle aioli',
        price: 15.0,
        prepTime: 12,
        sortOrder: 3,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: grillsCat.id,
        name: 'Charcoal Ribeye Steak',
        nameAr: 'ستيك ريب آي على الفحم',
        description: '300g flame-seared ribeye with herb butter & roasted garlic',
        price: 26.0,
        prepTime: 18,
        sortOrder: 1,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: grillsCat.id,
        name: 'Peri-Peri Flame Half Chicken',
        nameAr: 'نصف دجاج بيري بيري',
        description: 'Marinated 24h and fire-roasted over oak wood',
        price: 16.5,
        prepTime: 15,
        sortOrder: 2,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: sidesCat.id,
        name: 'Loaded Ember Fries',
        nameAr: 'بطاطس إمبر المحملة',
        description: 'Crispy skin-on fries, cheese sauce, jalapeños, smoky seasoning',
        price: 6.5,
        prepTime: 6,
        sortOrder: 1,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: sidesCat.id,
        name: 'Charred Corn Ribs',
        nameAr: 'ذرة مشوية',
        description: 'Sweet corn ribs brushed with chili-lime butter',
        price: 5.5,
        prepTime: 7,
        sortOrder: 2,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: drinksCat.id,
        name: 'Blood Orange Cooler',
        nameAr: 'كولر البرتقال الأحمر',
        description: 'Fresh blood orange, rosemary, sparkling citrus',
        price: 4.5,
        prepTime: 3,
        sortOrder: 1,
      },
    })

    await prisma.menuItem.create({
      data: {
        categoryId: drinksCat.id,
        name: 'Salted Caramel Shake',
        nameAr: 'ميلك شيك كراميل مملح',
        description: 'Hand-spun vanilla bean gelato & burnt caramel',
        price: 6.0,
        prepTime: 4,
        sortOrder: 2,
      },
    })

    await prisma.menuModifier.create({
      data: {
        menuItemId: classicBurger.id,
        name: 'Doneness / Patty',
        nameAr: 'درجة الطهي',
        type: 'SINGLE',
        required: true,
        options: {
          create: [
            { name: 'Regular Double', nameAr: 'دبل عادي', price: 0, sortOrder: 1 },
            { name: 'Triple Patty', nameAr: 'تريبل', price: 3.5, sortOrder: 2 },
          ],
        },
      },
    })
  }

  // Create 12 tables if none exist
  const existingTables = await prisma.table.count({ where: { businessId: business.id } })
  if (existingTables === 0) {
    for (let i = 1; i <= 12; i++) {
      await prisma.table.create({
        data: {
          businessId: business.id,
          number: i.toString(),
          capacity: i <= 4 ? 2 : i <= 9 ? 4 : 6,
        },
      })
    }
  }

  // Create shifts if none exist
  const existingShifts = await prisma.shift.count({ where: { businessId: business.id } })
  if (existingShifts === 0) {
    await prisma.shift.createMany({
      data: [
        { businessId: business.id, name: 'Morning Shift', nameAr: 'الفترة الصباحية', startTime: '09:00', endTime: '17:00', days: 127 },
        { businessId: business.id, name: 'Evening Shift', nameAr: 'الفترة المسائية', startTime: '17:00', endTime: '01:00', days: 127 },
      ],
    })
  }

  // Create WiFi QR codes if none exist
  const existingWifi = await prisma.wifiQrCode.count({ where: { businessId: business.id } })
  if (existingWifi === 0) {
    for (let i = 0; i < 2; i++) {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase()
      await prisma.wifiQrCode.create({
        data: {
          businessId: business.id,
          code,
          label: `Flame Guest WiFi ${i + 1}`,
          durationMinutes: 120,
          maxSessions: 50,
        },
      })
    }
  }

  // Seed sample Student Membership QR passes
  const nextYear = new Date()
  nextYear.setFullYear(nextYear.getFullYear() + 1)

  await prisma.studentMember.upsert({
    where: { qrToken: 'FLAME-STU-DEMO1' },
    update: {},
    create: {
      businessId: business.id,
      fullName: 'Alex Rivera',
      studentIdNumber: 'STU-2026-001',
      university: 'Metro State University',
      email: 'alex.rivera@metro.edu',
      phone: '555-2001',
      qrToken: 'FLAME-STU-DEMO1',
      discountPercent: 15,
      status: 'ACTIVE',
      expiresAt: nextYear,
    },
  })

  await prisma.studentMember.upsert({
    where: { qrToken: 'FLAME-STU-DEMO2' },
    update: {},
    create: {
      businessId: business.id,
      fullName: 'Maya Lin',
      studentIdNumber: 'STU-2026-002',
      university: 'City Tech Institute',
      email: 'maya.lin@citytech.edu',
      phone: '555-2002',
      qrToken: 'FLAME-STU-DEMO2',
      discountPercent: 15,
      status: 'ACTIVE',
      expiresAt: nextYear,
    },
  })

  console.log('✅ Flame seed data ready!')
  console.log('🔥 Admin: admin@flame.rest / admin123 (PIN: 1001)')
  console.log('💵 Cashier: cashier@flame.rest / cashier123 (PIN: 2002)')
  console.log('👨‍🍳 Chef: chef@flame.rest / chef123 (PIN: 3003)')
  console.log('🎓 Student QR Demo Passes: FLAME-STU-DEMO1, FLAME-STU-DEMO2 (15% off)')
}

main()
  .catch((e) => {
    console.error('Seed error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

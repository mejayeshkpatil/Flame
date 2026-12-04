import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

const prisma = new PrismaClient()

async function addSizeModifiers(
  menuItemId: string,
  modName: string,
  options: Array<{ name: string; price: number }>
) {
  await prisma.menuModifier.create({
    data: {
      menuItemId,
      name: modName,
      type: 'SINGLE',
      required: true,
      min: 1,
      max: 1,
      options: {
        create: options.map((opt, idx) => ({
          name: opt.name,
          price: opt.price,
          sortOrder: idx + 1,
        })),
      },
    },
  })
}

async function addAddonModifier(
  menuItemId: string,
  modName: string,
  options: Array<{ name: string; price: number }>,
  max = 5
) {
  await prisma.menuModifier.create({
    data: {
      menuItemId,
      name: modName,
      type: 'MULTIPLE',
      required: false,
      min: 0,
      max,
      options: {
        create: options.map((opt, idx) => ({
          name: opt.name,
          price: opt.price,
          sortOrder: idx + 1,
        })),
      },
    },
  })
}

async function addSauceModifier(menuItemId: string) {
  await addAddonModifier(
    menuItemId,
    'Salad & Sauce',
    [
      { name: 'Garlic Mayo', price: 0 },
      { name: 'House Chilli Sauce', price: 0 },
      { name: 'Mint Yogurt', price: 0 },
      { name: 'Fresh Mixed Salad', price: 0 },
      { name: 'Extra Sauce Tub', price: 0.7 },
    ],
    4
  )
}

async function ensureModifierGroup(
  menuItemId: string,
  modName: string,
  options: Array<{ name: string; price: number }>,
  type: 'SINGLE' | 'MULTIPLE' = 'MULTIPLE',
  required = false,
  max = 6
) {
  const existing = await prisma.menuModifier.findFirst({
    where: { menuItemId, name: modName },
  })
  if (existing) return
  await prisma.menuModifier.create({
    data: {
      menuItemId,
      name: modName,
      type,
      required,
      min: required ? 1 : 0,
      max: type === 'SINGLE' ? 1 : max,
      options: {
        create: options.map((opt, idx) => ({
          name: opt.name,
          price: opt.price,
          sortOrder: idx + 1,
        })),
      },
    },
  })
}

async function main() {
  const business = await prisma.business.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {
      name: 'Flame Kebab House',
      nameAr: 'Flame Kebab House',
      logo: '/images/flame-logo.png',
      taxRate: 0,
      serviceChargeRate: 0,
      currency: 'GBP',
      studentProgramEnabled: true,
      studentDiscountPercent: 15,
    },
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Flame Kebab House',
      nameAr: 'Flame Kebab House',
      logo: '/images/flame-logo.png',
      taxRate: 0,
      serviceChargeRate: 0,
      currency: 'GBP',
      wifiDuration: 120,
      studentProgramEnabled: true,
      studentDiscountPercent: 15,
    },
  })

  // Staff Accounts
  const adminPassword = await bcrypt.hash('admin123', 12)
  await prisma.user.upsert({
    where: { email: 'admin@flame.rest' },
    update: { password: adminPassword, pin: '1001', role: 'ADMIN', isActive: true },
    create: {
      name: 'Flame Owner',
      email: 'admin@flame.rest',
      password: adminPassword,
      phone: '01792 123456',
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
      name: 'Wind Street Cashier',
      email: 'cashier@flame.rest',
      password: cashierPassword,
      phone: '01792 123457',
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
      name: 'Flame Grill Chef',
      email: 'chef@flame.rest',
      password: chefPassword,
      phone: '01792 123458',
      role: 'CHEF',
      pin: '3003',
      businessId: business.id,
    },
  })

  // Seed Flame Kebab House Full Menu (11 Wind Street, Swansea SA1 1DP)
  const existingCategories = await prisma.menuCategory.count({ where: { businessId: business.id } })
  if (existingCategories === 0) {
    const categories = [
      {
        name: 'Loaded Boxes',
        description: 'Mega signature boxes packed with chips, dips & Flame favorites',
        sortOrder: 1,
        items: [
          { name: 'Classy Special Smash Loaded Box', description: 'Special smash burger, chips or potato wedges, 2 pieces of chicken, 3 hot wings, salad, sauce & drink', price: 17.5, prepTime: 14, image: '/images/cat-loaded-box.jpg' },
          { name: 'Classy Smash Loaded Box', description: 'Smash burger, chips or potato wedges, 4 nuggets or 4 chicken strips, 2 hot wings, salad, sauce & drink', price: 16.5, prepTime: 14, image: '/images/cat-loaded-box.jpg' },
          { name: 'Classy Lamb Donner Loaded Box', description: 'Lamb doner burger or lamb doner, mild topping, chips, salad, sauce & drink', price: 15.5, prepTime: 12, image: '/images/cat-loaded-box.jpg' },
          { name: 'Classy Chicken Doner Loaded Box', description: 'Chicken doner burger or chicken doner, chips or wedges, 2 chicken strips, 2 hot wings, salad, sauce & drink', price: 15.0, prepTime: 12, image: '/images/cat-loaded-box.jpg' },
          { name: 'Classy Chicken Loaded Box', description: 'Chicken burger, chips or potato wedges, 2 chicken strips, popcorn chicken, salad, sauce & drink', price: 15.5, prepTime: 12, image: '/images/cat-loaded-box.jpg' },
          { name: 'Classy Pizza Loaded Box', description: '9" pizza, chips or potato wedges, 4 onion rings, 2 hot wings or 4 nuggets, salad, sauce & drink', price: 14.5, prepTime: 15, image: '/images/cat-loaded-box.jpg' },
          { name: 'Classy Veg Loaded Box', description: 'Veggie burger, grilled halloumi wrap, 4 onion rings, 4 mozzarella sticks, dips, salad, sauce & drink', price: 13.5, prepTime: 12, image: '/images/cat-loaded-box.jpg' },
          { name: 'Classy Falafel Loaded Box', description: 'Falafel wrap, chips, onion rings or cheese & 4 chilli cheese bites, salad, sauce & drink', price: 13.5, prepTime: 12, image: '/images/cat-loaded-box.jpg' },
          { name: 'Hawaiian Loaded Box', description: 'Hawaiian burger, chips or potato wedges, 4 onion rings, 4 nuggets & drink', price: 13.5, prepTime: 12, image: '/images/cat-loaded-box.jpg' },
        ],
      },
      {
        name: 'Doner Kebabs',
        description: 'Freshly carved rotisserie doner with crisp salad & house sauces',
        sortOrder: 2,
        items: [
          { name: 'Lamb Doner Kebab', description: 'Traditional spiced lamb doner carved fresh off the flame spit', price: 8.0, prepTime: 8, image: '/images/cat-doner.jpg', modType: 'doner' },
          { name: 'Chicken Doner Kebab', description: 'Marinated chicken thigh rotisserie doner, tender & char-kissed', price: 8.0, prepTime: 8, image: '/images/cat-doner.jpg', modType: 'doner' },
          { name: 'Mixed Doner Kebab', description: 'Best of both — lamb doner and chicken doner together', price: 9.5, prepTime: 8, image: '/images/cat-doner.jpg', modType: 'doner' },
          { name: 'Special Doner', description: 'Lamb doner wok-tossed with grilled onions, mushrooms & peppers', price: 10.0, prepTime: 10, image: '/images/cat-doner.jpg', modType: 'doner_special' },
          { name: 'Special Chicken Doner', description: 'Chicken doner tossed with onions, mushrooms, peppers & spice', price: 10.0, prepTime: 10, image: '/images/cat-doner.jpg', modType: 'doner_special' },
          { name: 'Kapsalon Doner', description: 'Doner layered over crispy chips with melted cheese & house garlic sauce', price: 9.5, prepTime: 10, image: '/images/cat-doner.jpg', modType: 'kapsalon' },
          { name: 'Kapsalon Chicken Doner', description: 'Chicken doner over chips, baked with bubbling melted cheddar', price: 9.5, prepTime: 10, image: '/images/cat-doner.jpg', modType: 'kapsalon' },
        ],
      },
      {
        name: 'Flame Grills',
        description: 'Oak & charcoal-grilled skewers served with salad & sauce',
        sortOrder: 3,
        items: [
          { name: 'Chicken Shish', description: 'Charcoal-grilled marinated chicken breast cubes', price: 9.0, prepTime: 14, image: '/images/cat-grills.jpg', modType: 'grill_chicken' },
          { name: 'Lamb Shish', description: 'Prime marinated lamb chunks seared over live flame', price: 10.0, prepTime: 15, image: '/images/cat-grills.jpg', modType: 'grill_lamb' },
          { name: 'Kofta Kebab', description: 'Spiced minced lamb skewers with herbs & roasted peppers', price: 9.0, prepTime: 14, image: '/images/cat-grills.jpg', modType: 'grill_chicken' },
          { name: 'Mixed Shish', description: 'Chicken shish & kofta skewers grilled over charcoal', price: 14.0, prepTime: 16, image: '/images/cat-grills.jpg', modType: 'grill_large' },
          { name: 'Mixed Grill', description: 'Chicken shish, lamb doner & kofta kebab feast', price: 16.0, prepTime: 18, image: '/images/cat-grills.jpg', modType: 'grill_large' },
          { name: 'Flame Grill', description: 'Chicken shish, lamb shish, kofta & grilled mushrooms', price: 20.0, prepTime: 18, image: '/images/cat-grills.jpg', modType: 'grill_large' },
          { name: 'Special Flame Platter', description: 'Mixed doner, chicken shish, kofta, chips & mushrooms', price: 20.0, prepTime: 20, image: '/images/cat-grills.jpg', modType: 'grill_large' },
          { name: 'BBQ Sausage Grill', description: 'Flame-charred spicy BBQ sausages with salad & sauce', price: 4.5, prepTime: 10, image: '/images/cat-grills.jpg', modType: 'grill_chicken' },
        ],
      },
      {
        name: 'Burgers',
        description: 'Flame-seared patties & smashed burgers (Single or Meal)',
        sortOrder: 4,
        items: [
          { name: 'Flame Smash Burger', description: 'Crispy lace-edge smashed beef patty, double cheddar, burger sauce', price: 9.5, prepTime: 10, image: '/images/cat-burgers.jpg', modType: 'smash' },
          { name: 'Special Smash Burger', description: 'Double smash beef, turkey rashers, melted cheese, jalapeños & smoky glaze', price: 10.5, prepTime: 12, image: '/images/cat-burgers.jpg', modType: 'smash' },
          { name: 'Beef Cheese Burger', description: 'Flame-grilled beef patty with melted American cheese & salad', price: 5.5, prepTime: 8, image: '/images/cat-burgers.jpg', modType: 'burger' },
          { name: 'Chicken Fillet Burger', description: 'Crispy golden chicken breast fillet with mayo & crisp lettuce', price: 5.5, prepTime: 9, image: '/images/cat-burgers.jpg', modType: 'burger' },
          { name: 'Zinger Tower Burger', description: 'Spicy crispy chicken fillet, hash brown, cheese & spicy mayo', price: 6.0, prepTime: 10, image: '/images/cat-burgers.jpg', modType: 'burger_meal' },
          { name: 'Mix Burger', description: 'Beef patty + crispy chicken fillet stacked high', price: 8.0, prepTime: 10, image: '/images/cat-burgers.jpg', modType: 'burger_meal' },
          { name: 'Donner Burger', description: 'Juicy beef patty topped with freshly carved lamb doner', price: 6.0, prepTime: 10, image: '/images/cat-burgers.jpg', modType: 'burger_meal' },
          { name: 'Triple Burger', description: 'Three flame-grilled beef patties with triple cheddar', price: 10.0, prepTime: 12, image: '/images/cat-burgers.jpg', modType: 'burger_meal' },
          { name: 'Veggie Burger', description: 'Crispy spiced vegetable patty with fresh salad & mayo', price: 5.5, prepTime: 8, image: '/images/cat-burgers.jpg', modType: 'burger' },
        ],
      },
      {
        name: 'Pizza',
        description: 'Stone-baked pizzas (9", 12", 14") with optional Stuffed Crust',
        sortOrder: 5,
        items: [
          { name: 'Margherita Pizza', description: 'Signature tomato sauce & rich melted mozzarella', price: 8.0, prepTime: 12, image: '/images/cat-pizza.jpg', modType: 'pizza' },
          { name: 'Pepperoni Pizza', description: 'Double pepperoni slices over mozzarella & oregano', price: 9.5, prepTime: 12, image: '/images/cat-pizza.jpg', modType: 'pizza_premium' },
          { name: 'BBQ Chicken Pizza', description: 'Chargrilled chicken, red onions & tangy smoky BBQ base', price: 9.5, prepTime: 13, image: '/images/cat-pizza.jpg', modType: 'pizza_premium' },
          { name: 'Flame Special Pizza', description: 'Pepperoni, jalapeños, peppers, garlic mushrooms & red onions', price: 11.0, prepTime: 14, image: '/images/cat-pizza.jpg', modType: 'pizza_special' },
          { name: 'Meat Feast Pizza', description: 'Pepperoni, beef, chicken & turkey ham loaded over mozzarella', price: 10.5, prepTime: 14, image: '/images/cat-pizza.jpg', modType: 'pizza_special' },
          { name: 'Doner Pizza', description: 'Freshly sliced lamb doner, mushrooms, red onions & peppers', price: 10.0, prepTime: 13, image: '/images/cat-pizza.jpg', modType: 'pizza_special' },
          { name: 'Tandoori Chicken Pizza', description: 'Tandoori spiced chicken, red onions, jalapeños & peppers', price: 10.5, prepTime: 13, image: '/images/cat-pizza.jpg', modType: 'pizza_special' },
          { name: 'Hot & Spicy Pizza', description: 'Green chillies, spicy beef, peppers & mushrooms', price: 10.5, prepTime: 13, image: '/images/cat-pizza.jpg', modType: 'pizza_special' },
          { name: 'Vegetarian Pizza', description: 'Sweetcorn, mushrooms, red onions, olives & peppers', price: 10.5, prepTime: 12, image: '/images/cat-pizza.jpg', modType: 'pizza_special' },
          { name: 'Hawaiian Pizza', description: 'Turkey ham & sweet pineapple chunks', price: 9.5, prepTime: 12, image: '/images/cat-pizza.jpg', modType: 'pizza_premium' },
        ],
      },
      {
        name: 'Wraps',
        description: 'Toasted flatbread wraps with fresh salad & signature sauces',
        sortOrder: 6,
        items: [
          { name: 'Doner Wrap', description: 'Fresh lamb doner wrapped in toasted flatbread with salad & sauce', price: 8.0, prepTime: 8, image: '/images/cat-wraps.jpg', modType: 'wrap' },
          { name: 'Chicken Doner Wrap', description: 'Marinated chicken doner with crisp lettuce & garlic mayo', price: 8.0, prepTime: 8, image: '/images/cat-wraps.jpg', modType: 'wrap' },
          { name: 'Chicken Shawarma Wrap', description: 'Spiced shawarma chicken, pickles & creamy garlic sauce', price: 8.5, prepTime: 9, image: '/images/cat-wraps.jpg', modType: 'wrap' },
          { name: 'Lamb Shish Wrap', description: 'Flame-grilled lamb shish cubes wrapped with salad', price: 10.0, prepTime: 12, image: '/images/cat-wraps.jpg', modType: 'wrap' },
          { name: 'Mixed Doner Wrap', description: 'Lamb & chicken doner combo wrap', price: 8.5, prepTime: 9, image: '/images/cat-wraps.jpg', modType: 'wrap' },
          { name: 'Chicken Strip Wrap', description: 'Crispy southern-fried chicken strips, cheese & mayo', price: 7.5, prepTime: 8, image: '/images/cat-wraps.jpg', modType: 'wrap' },
          { name: 'Halloumi Wrap', description: 'Golden grilled halloumi slices with sweet chilli & salad', price: 8.0, prepTime: 8, image: '/images/cat-wraps.jpg', modType: 'wrap' },
          { name: 'Falafel Wrap', description: 'Crispy chickpea falafel with hummus, salad & mint yogurt', price: 7.5, prepTime: 8, image: '/images/cat-wraps.jpg', modType: 'wrap' },
        ],
      },
      {
        name: 'Fried Chicken',
        description: 'Crispy southern-fried chicken, spicy hot wings & tenders',
        sortOrder: 7,
        items: [
          { name: '2pc Fried Chicken', description: 'Two golden crispy fried chicken pieces', price: 6.0, prepTime: 10, image: '/images/cat-chicken.jpg', modType: 'chicken_meal' },
          { name: '3pc Fried Chicken', description: 'Three crunchy seasoned fried chicken pieces', price: 7.0, prepTime: 10, image: '/images/cat-chicken.jpg', modType: 'chicken_meal' },
          { name: '5pc Spicy Hot Wings', description: 'Fiery crispy wings tossed in Flame seasoning', price: 5.0, prepTime: 9, image: '/images/cat-chicken.jpg', modType: 'chicken_meal' },
          { name: '5pc BBQ Wings', description: 'Glazed in smoky sticky BBQ sauce', price: 5.0, prepTime: 9, image: '/images/cat-chicken.jpg', modType: 'chicken_meal' },
          { name: '15pc Popcorn Chicken', description: 'Bite-sized crispy chicken popcorn', price: 6.0, prepTime: 8, image: '/images/cat-chicken.jpg', modType: 'chicken_meal' },
          { name: '4pc Chicken Strips', description: 'Tender buttermilk chicken strips with dip', price: 6.5, prepTime: 9, image: '/images/cat-chicken.jpg', modType: 'chicken_meal' },
          { name: '9pc Chicken Nuggets', description: 'Golden crispy chicken nuggets', price: 7.5, prepTime: 7, image: '/images/cat-chicken.jpg', modType: 'chicken_meal' },
        ],
      },
      {
        name: 'Chips & Sides',
        description: 'Loaded fries, onion rings, mozzarella sticks & garlic bread',
        sortOrder: 8,
        items: [
          { name: 'Crispy Chips', description: 'Golden thick-cut chips with Flame salt', price: 3.0, prepTime: 5, image: '/images/cat-chips.jpg', modType: 'sides_size' },
          { name: 'Chips & Melted Cheese', description: 'Hot chips smothered in melted cheddar', price: 5.0, prepTime: 6, image: '/images/cat-chips.jpg', modType: 'sides_size' },
          { name: 'Special Loaded Chips', description: 'Loaded with doner/chicken, cheese sauce & signature dips', price: 6.5, prepTime: 8, image: '/images/cat-chips.jpg', modType: 'sides_size' },
          { name: 'Popcorn Loaded Chips', description: 'Crispy popcorn chicken over cheesy seasoned chips', price: 6.5, prepTime: 8, image: '/images/cat-chips.jpg', modType: 'sides_size' },
          { name: '10 Onion Rings', description: 'Crispy golden beer-battered onion rings', price: 5.0, prepTime: 6, image: '/images/cat-chips.jpg' },
          { name: '8 Mozzarella Sticks', description: 'Crispy breaded stretchy mozzarella sticks', price: 6.0, prepTime: 6, image: '/images/cat-chips.jpg' },
          { name: '8 Chilli Cheese Bites', description: 'Crispy melted cheese & jalapeño bites', price: 7.0, prepTime: 6, image: '/images/cat-chips.jpg' },
          { name: 'Garlic Bread & Cheese', description: 'Stone-baked garlic pizza bread topped with mozzarella', price: 7.5, prepTime: 8, image: '/images/cat-chips.jpg' },
        ],
      },
      {
        name: 'Kids Loaded Boxes',
        description: 'Fun kids meals served with chips and a drink',
        sortOrder: 9,
        items: [
          { name: 'Kids Box 1: 4 Nuggets, Chips & Drink', description: '4 golden chicken nuggets, chips & kids drink', price: 5.0, prepTime: 7, image: '/images/cat-kids.jpg' },
          { name: 'Kids Box 2: 2 Strips, Chips & Drink', description: '2 crispy chicken strips, chips & kids drink', price: 5.0, prepTime: 7, image: '/images/cat-kids.jpg' },
          { name: 'Kids Box 3: Mix Box, Chips & Drink', description: '2 nuggets, 2 chicken strips, chips & kids drink', price: 7.5, prepTime: 8, image: '/images/cat-kids.jpg' },
        ],
      },
    ]

    for (const cat of categories) {
      const createdCat = await prisma.menuCategory.create({
        data: {
          businessId: business.id,
          name: cat.name,
          description: cat.description,
          sortOrder: cat.sortOrder,
        },
      })

      for (let i = 0; i < cat.items.length; i++) {
        const item: any = cat.items[i]
        const createdItem = await prisma.menuItem.create({
          data: {
            categoryId: createdCat.id,
            name: item.name,
            description: item.description,
            price: item.price,
            image: item.image,
            prepTime: item.prepTime,
            sortOrder: i + 1,
          },
        })

        if (item.modType === 'pizza' || item.modType === 'pizza_premium' || item.modType === 'pizza_special') {
          await addSizeModifiers(createdItem.id, 'Pizza Size', [
            { name: '9" Regular', price: 0 },
            { name: '12" Large', price: 2.0 },
            { name: '14" Family', price: 5.0 },
          ])
          await addSizeModifiers(createdItem.id, 'Crust', [
            { name: 'Classic Stone-Baked', price: 0 },
            { name: 'Stuffed Cheese Crust', price: 2.5 },
          ])
        } else if (item.modType === 'burger' || item.modType === 'burger_meal') {
          await addSizeModifiers(createdItem.id, 'Size / Meal', [
            { name: '1/4 lb Single', price: 0 },
            { name: '1/2 lb Double', price: 2.5 },
            { name: '1/4 lb Meal (Chips & Drink)', price: 3.0 },
            { name: '1/2 lb Meal (Chips & Drink)', price: 5.5 },
          ])
        } else if (item.modType === 'smash') {
          await addSizeModifiers(createdItem.id, 'Size / Meal', [
            { name: 'Double Smash', price: 0 },
            { name: 'Triple Smash', price: 3.5 },
            { name: 'Double Smash Meal (Chips & Drink)', price: 4.0 },
          ])
        } else if (item.modType === 'doner' || item.modType === 'doner_special') {
          await addSizeModifiers(createdItem.id, 'Portion', [
            { name: 'Medium (Pitta Bread)', price: 0 },
            { name: 'Large (Pitta Bread)', price: 1.5 },
            { name: 'Medium + Chips', price: 1.0 },
            { name: 'Large + Chips', price: 2.5 },
          ])
          await addSauceModifier(createdItem.id)
        } else if (item.modType === 'kapsalon') {
          await addSizeModifiers(createdItem.id, 'Portion', [
            { name: 'Regular Tray', price: 0 },
            { name: 'Large Tray', price: 2.5 },
          ])
          await addSauceModifier(createdItem.id)
        } else if (item.modType === 'grill_chicken' || item.modType === 'grill_lamb' || item.modType === 'grill_large') {
          await addSizeModifiers(createdItem.id, 'Portion', [
            { name: 'Medium', price: 0 },
            { name: 'Large', price: 4.0 },
            { name: 'Medium + Chips', price: 1.5 },
            { name: 'Large + Chips', price: 5.0 },
          ])
          await addSauceModifier(createdItem.id)
        } else if (item.modType === 'wrap') {
          await addSizeModifiers(createdItem.id, 'Option', [
            { name: 'Wrap Only', price: 0 },
            { name: 'Wrap Meal (Chips & Drink)', price: 2.5 },
          ])
          await addSauceModifier(createdItem.id)
        } else if (item.modType === 'chicken_meal') {
          await addSizeModifiers(createdItem.id, 'Option', [
            { name: 'Regular', price: 0 },
            { name: 'Meal (Chips & Drink)', price: 3.0 },
          ])
        } else if (item.modType === 'sides_size') {
          await addSizeModifiers(createdItem.id, 'Size', [
            { name: 'Medium', price: 0 },
            { name: 'Large', price: 2.0 },
          ])
        }
      }
    }
  }

  // Seed 12 Floor Plan Tables arranged cleanly across Wind Street floor zones
  const existingTables = await prisma.table.count({ where: { businessId: business.id } })
  if (existingTables === 0) {
    const floorTables = [
      { number: '1', capacity: 2, posX: 8, posY: 12, shape: 'ROUND', zone: 'Window' },
      { number: '2', capacity: 2, posX: 28, posY: 12, shape: 'ROUND', zone: 'Window' },
      { number: '3', capacity: 4, posX: 48, posY: 12, shape: 'SQUARE', zone: 'Window' },
      { number: '4', capacity: 4, posX: 70, posY: 12, shape: 'SQUARE', zone: 'Window' },
      { number: '5', capacity: 4, posX: 8, posY: 42, shape: 'SQUARE', zone: 'Main Hall' },
      { number: '6', capacity: 4, posX: 28, posY: 42, shape: 'SQUARE', zone: 'Main Hall' },
      { number: '7', capacity: 6, posX: 48, posY: 42, shape: 'RECT', zone: 'Main Hall' },
      { number: '8', capacity: 6, posX: 70, posY: 42, shape: 'RECT', zone: 'Main Hall' },
      { number: '9', capacity: 6, posX: 8, posY: 72, shape: 'RECT', zone: 'VIP Booth' },
      { number: '10', capacity: 6, posX: 30, posY: 72, shape: 'RECT', zone: 'VIP Booth' },
      { number: '11', capacity: 4, posX: 54, posY: 72, shape: 'ROUND', zone: 'Patio' },
      { number: '12', capacity: 4, posX: 74, posY: 72, shape: 'ROUND', zone: 'Patio' },
    ]
    for (const t of floorTables) {
      await prisma.table.create({
        data: {
          businessId: business.id,
          ...t,
        },
      })
    }
  }

  // Shifts
  const existingShifts = await prisma.shift.count({ where: { businessId: business.id } })
  if (existingShifts === 0) {
    await prisma.shift.createMany({
      data: [
        { businessId: business.id, name: 'Day Shift', startTime: '11:00', endTime: '18:00', days: 127 },
        { businessId: business.id, name: 'Late Wind St Shift', startTime: '18:00', endTime: '03:00', days: 127 },
      ],
    })
  }

  // WiFi QR
  const existingWifi = await prisma.wifiQrCode.count({ where: { businessId: business.id } })
  if (existingWifi === 0) {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase()
    await prisma.wifiQrCode.create({
      data: {
        businessId: business.id,
        code,
        label: 'Flame Guest WiFi',
        durationMinutes: 120,
        maxSessions: 50,
      },
    })
  }

  // Demo Student Membership QR Passes (Swansea Students)
  const nextYear = new Date()
  nextYear.setFullYear(nextYear.getFullYear() + 1)

  await prisma.studentMember.upsert({
    where: { qrToken: 'FLAME-STU-DEMO1' },
    update: {},
    create: {
      businessId: business.id,
      fullName: 'Alex Morgan',
      studentIdNumber: 'SWN-2026-001',
      university: 'Swansea University',
      email: 'alex.morgan@swansea.ac.uk',
      phone: '07700 900101',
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
      fullName: 'Maya Patel',
      studentIdNumber: 'UWTSD-2026-002',
      university: 'UWTSD Swansea',
      email: 'maya.patel@uwtsd.ac.uk',
      phone: '07700 900202',
      qrToken: 'FLAME-STU-DEMO2',
      discountPercent: 15,
      status: 'ACTIVE',
      expiresAt: nextYear,
    },
  })

  // Idempotently ensure ALL existing & new menu items have Addons, Stuffings & Extra Pricing
  const allCats = await prisma.menuCategory.findMany({
    where: { businessId: business.id },
    include: { items: true },
  })
  for (const cat of allCats) {
    for (const item of cat.items) {
      if (cat.name === 'Pizza') {
        await ensureModifierGroup(item.id, 'Stuffed Crust Upgrade', [
          { name: 'Classic Stone-Baked', price: 0 },
          { name: 'Mozzarella Stuffed Crust', price: 2.5 },
          { name: 'Garlic Butter Stuffed Crust', price: 1.8 },
          { name: 'Doner-Stuffed Crust', price: 3.5 },
        ], 'SINGLE', false, 1)
        await ensureModifierGroup(item.id, 'Extra Toppings & Dips', [
          { name: 'Extra Mozzarella Cheese', price: 1.5 },
          { name: 'Extra Lamb Doner', price: 2.5 },
          { name: 'Extra Pepperoni', price: 2.0 },
          { name: 'Tandoori Chicken', price: 2.2 },
          { name: 'Jalapenos & Onions', price: 1.0 },
          { name: 'Garlic Mushrooms', price: 1.2 },
          { name: 'Garlic Mayo Dip Tub', price: 0.8 },
        ], 'MULTIPLE', false, 7)
      } else if (cat.name === 'Doner Kebabs') {
        await ensureModifierGroup(item.id, 'Extra Meat, Cheese & Stuffing', [
          { name: 'Extra Lamb Doner Portion', price: 3.0 },
          { name: 'Extra Chicken Doner Portion', price: 3.0 },
          { name: 'Melted Cheddar Cheese', price: 1.5 },
          { name: 'Warm Naan Upgrade', price: 1.2 },
          { name: 'Extra Pitta Bread', price: 0.8 },
          { name: 'Grilled Halloumi Slices', price: 2.0 },
          { name: 'Jalapenos', price: 0.8 },
        ], 'MULTIPLE', false, 7)
      } else if (cat.name === 'Flame Grills') {
        await ensureModifierGroup(item.id, 'Grill Addons & Sides', [
          { name: 'Add Lamb Doner Side', price: 3.0 },
          { name: 'Grilled Halloumi Skewer', price: 2.5 },
          { name: 'Cheesy Chips Upgrade', price: 1.8 },
          { name: 'Garlic Butter Naan', price: 1.5 },
          { name: 'Fried Onions & Mushrooms', price: 1.0 },
        ], 'MULTIPLE', false, 5)
      } else if (cat.name === 'Burgers') {
        await ensureModifierGroup(item.id, 'Burger Stuffings & Addons', [
          { name: 'Add Lamb Doner Topping', price: 2.0 },
          { name: 'Extra Cheese Slice', price: 0.8 },
          { name: 'Crispy Hash Brown', price: 1.0 },
          { name: 'Smoky Turkey Rasher', price: 1.2 },
          { name: 'Extra Beef / Chicken Patty', price: 2.5 },
          { name: 'Mozzarella Stick Stuffing', price: 1.5 },
          { name: 'Cheesy Chips Meal Upgrade', price: 1.5 },
        ], 'MULTIPLE', false, 7)
      } else if (cat.name === 'Wraps') {
        await ensureModifierGroup(item.id, 'Wrap Stuffings & Addons', [
          { name: 'Chips Inside Wrap', price: 1.0 },
          { name: 'Melted Cheese Stuffing', price: 1.2 },
          { name: 'Extra Doner / Chicken Meat', price: 2.5 },
          { name: 'Grilled Halloumi Stuffing', price: 2.0 },
          { name: 'Jalapenos & Onions', price: 0.7 },
        ], 'MULTIPLE', false, 5)
      } else if (cat.name === 'Loaded Boxes') {
        await ensureModifierGroup(item.id, 'Box Upgrades & Extra Stuffings', [
          { name: 'Extra Lamb Doner Pile', price: 3.0 },
          { name: 'Warm Melted Cheese Pour', price: 1.5 },
          { name: 'Add 2pc Mozzarella Sticks', price: 1.8 },
          { name: 'Add 2pc Spicy Hot Wings', price: 2.0 },
          { name: '2x Dips (Garlic & Chilli)', price: 1.2 },
        ], 'MULTIPLE', false, 5)
      } else if (cat.name === 'Fried Chicken') {
        await ensureModifierGroup(item.id, 'Chicken Addons & Dips', [
          { name: 'Cheesy Chips Upgrade', price: 1.5 },
          { name: 'Add 2pc Spicy Hot Wings', price: 2.0 },
          { name: 'Add 2pc Chicken Strips', price: 2.5 },
          { name: 'Coleslaw Tub', price: 1.2 },
          { name: 'Garlic / Chilli / BBQ Dip', price: 0.7 },
        ], 'MULTIPLE', false, 5)
      } else if (cat.name === 'Chips & Sides') {
        await ensureModifierGroup(item.id, 'Loaded Toppings & Addons', [
          { name: 'Top with Lamb Doner', price: 3.0 },
          { name: 'Top with Chicken Doner', price: 3.0 },
          { name: 'Extra Melted Cheddar', price: 1.5 },
          { name: 'Chilli Cheese Sauce Pour', price: 1.2 },
          { name: 'Jalapenos', price: 0.7 },
          { name: 'Garlic & Chilli Dip Pots', price: 1.0 },
        ], 'MULTIPLE', false, 6)
      } else if (cat.name === 'Kids Loaded Boxes') {
        await ensureModifierGroup(item.id, 'Kids Extras & Drink Choice', [
          { name: 'Orange Juice / Fruit Shoot', price: 0 },
          { name: 'Blackcurrant Juice / Drink', price: 0 },
          { name: 'Melted Cheese on Chips', price: 1.0 },
          { name: 'Tomato Ketchup / Mayo', price: 0 },
        ], 'MULTIPLE', false, 3)
      }
    }
  }

  // Seed Backend-Managed Flame Offers & Promo Deals
  const offerSeeds = [
    {
      title: '20% Off Late-Night Wind St Feast',
      subtitle: 'Orders £20 or more',
      description: 'Valid online, dine-in, and takeaway after dark. Applies across Loaded Boxes, Grills, Pizzas, and Doners.',
      badge: '20% OFF',
      promoCode: 'FLAME20',
      discountType: 'PERCENT',
      discountValue: 20,
      minOrder: 20,
      image: '/images/cat-loaded-box.jpg',
      isActive: true,
      isFeatured: true,
      sortOrder: 1,
    },
    {
      title: '£3.00 Off Loaded Box Combo',
      subtitle: 'Minimum spend £22',
      description: 'Grab any 2 Classy Loaded Boxes or Flame Grill Platters and knock £3.00 straight off your bill.',
      badge: 'SAVE £3',
      promoCode: 'BOXDEAL3',
      discountType: 'FIXED',
      discountValue: 3.0,
      minOrder: 22,
      image: '/images/cat-grills.jpg',
      isActive: true,
      isFeatured: true,
      sortOrder: 2,
    },
    {
      title: 'Stone-Baked Pizza Night £2.50 Off',
      subtitle: 'Orders £12 or more',
      description: 'Upgrade to Stuffed Crust or 14" Family Stone-Baked Pizza and save £2.50 tonight.',
      badge: 'PIZZA DEAL',
      promoCode: 'PIZZA250',
      discountType: 'FIXED',
      discountValue: 2.5,
      minOrder: 12,
      image: '/images/cat-pizza.jpg',
      isActive: true,
      isFeatured: true,
      sortOrder: 3,
    },
    {
      title: 'Flame Smash & Doner 10% Instant',
      subtitle: 'No minimum spend',
      description: 'Instant 10% welcome discount on your first Flame Kebab House digital order or table QR bill.',
      badge: 'WELCOME 10%',
      promoCode: 'WELCOME10',
      discountType: 'PERCENT',
      discountValue: 10,
      minOrder: 0,
      image: '/images/cat-burgers.jpg',
      isActive: true,
      isFeatured: true,
      sortOrder: 4,
    },
  ]

  for (const off of offerSeeds) {
    await prisma.offer.upsert({
      where: { promoCode: off.promoCode },
      update: {},
      create: {
        businessId: business.id,
        ...off,
      },
    })
  }

  console.log('✅ Flame Kebab House (11 Wind Street, Swansea) seed data ready!')
}

main()
  .catch((e) => {
    console.error('Seed error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

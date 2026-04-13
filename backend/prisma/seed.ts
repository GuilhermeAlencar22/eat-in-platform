import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding database...')

  const restaurant = await prisma.restaurant.upsert({
    where: { slug: 'bella-italia' },
    update: {},
    create: {
      name: 'Bella Italia',
      slug: 'bella-italia',
      description: 'Autêntica culinária italiana no coração da cidade',
      coverImage: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200',
      logo: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=200',
      address: 'Rua das Flores, 123 - Jardins, São Paulo',
      phone: '(11) 3456-7890',
      openingHours: 'Seg-Sex: 11h-23h | Sab-Dom: 11h-00h',
      isOpen: true,
    },
  })

  console.log(`Restaurant created: ${restaurant.name}`)

  // Create tables
  const tableData = Array.from({ length: 12 }, (_, i) => ({
    number: i + 1,
    restaurantId: restaurant.id,
    label: `Mesa ${i + 1}`,
    capacity: i < 4 ? 2 : i < 8 ? 4 : 6,
  }))

  for (const table of tableData) {
    await prisma.table.upsert({
      where: {
        restaurantId_number: {
          restaurantId: table.restaurantId,
          number: table.number,
        },
      },
      update: {},
      create: table,
    })
  }

  console.log('Tables created')

  // Create staff
  const ownerPassword = await bcrypt.hash('owner123', 10)
  const kitchenPassword = await bcrypt.hash('kitchen123', 10)

  await prisma.staff.upsert({
    where: { email: 'owner@bellaitalia.com' },
    update: {},
    create: {
      email: 'owner@bellaitalia.com',
      password: ownerPassword,
      name: 'Marco Rossi',
      role: 'OWNER',
      restaurantId: restaurant.id,
    },
  })

  await prisma.staff.upsert({
    where: { email: 'cozinha@bellaitalia.com' },
    update: {},
    create: {
      email: 'cozinha@bellaitalia.com',
      password: kitchenPassword,
      name: 'Chef Antonio',
      role: 'KITCHEN',
      restaurantId: restaurant.id,
    },
  })

  console.log('Staff created')

  // Create categories and menu
  const entradas = await prisma.category.upsert({
    where: { id: 'cat-entradas' },
    update: {},
    create: {
      id: 'cat-entradas',
      name: 'Entradas',
      restaurantId: restaurant.id,
      position: 0,
    },
  })

  const massas = await prisma.category.upsert({
    where: { id: 'cat-massas' },
    update: {},
    create: {
      id: 'cat-massas',
      name: 'Massas',
      restaurantId: restaurant.id,
      position: 1,
    },
  })

  const pizzas = await prisma.category.upsert({
    where: { id: 'cat-pizzas' },
    update: {},
    create: {
      id: 'cat-pizzas',
      name: 'Pizzas',
      restaurantId: restaurant.id,
      position: 2,
    },
  })

  const bebidas = await prisma.category.upsert({
    where: { id: 'cat-bebidas' },
    update: {},
    create: {
      id: 'cat-bebidas',
      name: 'Bebidas',
      restaurantId: restaurant.id,
      position: 3,
    },
  })

  const sobremesas = await prisma.category.upsert({
    where: { id: 'cat-sobremesas' },
    update: {},
    create: {
      id: 'cat-sobremesas',
      name: 'Sobremesas',
      restaurantId: restaurant.id,
      position: 4,
    },
  })

  const menuItems = [
    // Entradas
    {
      id: 'item-bruschetta',
      name: 'Bruschetta Tradicional',
      description: 'Pão italiano tostado com tomate, manjericão fresco e azeite extra virgem',
      price: 28.9,
      image: 'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f?w=400',
      categoryId: entradas.id,
      preparationTime: 10,
      tags: ['vegetariano'],
    },
    {
      id: 'item-carpaccio',
      name: 'Carpaccio de Filé',
      description: 'Finas fatias de filé mignon com molho de alcaparras, parmesão e rúcula',
      price: 52.9,
      image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=400',
      categoryId: entradas.id,
      preparationTime: 8,
      tags: [],
    },
    {
      id: 'item-burrata',
      name: 'Burrata com Tomate',
      description: 'Burrata artesanal com tomate cereja, pesto de manjericão e azeite',
      price: 46.9,
      image: 'https://images.unsplash.com/photo-1486297678162-eb2a19b0a318?w=400',
      categoryId: entradas.id,
      preparationTime: 8,
      tags: ['vegetariano'],
    },

    // Massas
    {
      id: 'item-carbonara',
      name: 'Spaghetti Carbonara',
      description: 'Spaghetti com pancetta, ovo, pecorino romano e pimenta preta',
      price: 64.9,
      image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=400',
      categoryId: massas.id,
      preparationTime: 20,
      tags: [],
    },
    {
      id: 'item-bolognese',
      name: 'Tagliatelle Bolognese',
      description: 'Tagliatelle fresco com ragù alla bolognese e parmesão',
      price: 62.9,
      image: 'https://images.unsplash.com/photo-1598866594230-a7c12756260f?w=400',
      categoryId: massas.id,
      preparationTime: 25,
      tags: [],
    },
    {
      id: 'item-arrabiata',
      name: 'Penne all\'Arrabbiata',
      description: 'Penne com molho de tomate picante, alho e pimenta calabresa',
      price: 56.9,
      image: 'https://images.unsplash.com/photo-1635400399570-3edd7adf3a1e?w=400',
      categoryId: massas.id,
      preparationTime: 18,
      tags: ['vegetariano', 'picante'],
    },
    {
      id: 'item-lasanha',
      name: 'Lasanha della Nonna',
      description: 'Lasanha em camadas com ragù, béchamel e parmesão gratinado',
      price: 72.9,
      image: 'https://images.unsplash.com/photo-1574894709920-11b28e7367e3?w=400',
      categoryId: massas.id,
      preparationTime: 30,
      tags: [],
    },

    // Pizzas
    {
      id: 'item-margherita',
      name: 'Pizza Margherita',
      description: 'Molho de tomate San Marzano, mozzarella de búfala e manjericão fresco',
      price: 68.9,
      image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400',
      categoryId: pizzas.id,
      preparationTime: 20,
      tags: ['vegetariano', 'clássico'],
    },
    {
      id: 'item-quattro',
      name: 'Quattro Stagioni',
      description: 'Quatro quadrantes: presunto, cogumelos, alcachofra e azeitona preta',
      price: 82.9,
      image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400',
      categoryId: pizzas.id,
      preparationTime: 22,
      tags: [],
    },
    {
      id: 'item-diavola',
      name: 'Pizza Diavola',
      description: 'Molho de tomate, mozzarella, salame picante e pimenta calabresa',
      price: 76.9,
      image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400',
      categoryId: pizzas.id,
      preparationTime: 20,
      tags: ['picante'],
    },

    // Bebidas
    {
      id: 'item-agua',
      name: 'Água Mineral',
      description: 'Com ou sem gás - 500ml',
      price: 8.9,
      image: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=400',
      categoryId: bebidas.id,
      preparationTime: 2,
      tags: [],
    },
    {
      id: 'item-suco',
      name: 'Suco Natural',
      description: 'Laranja, limão, abacaxi ou maracujá - 400ml',
      price: 18.9,
      image: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?w=400',
      categoryId: bebidas.id,
      preparationTime: 5,
      tags: ['natural'],
    },
    {
      id: 'item-vinho',
      name: 'Vinho Chianti',
      description: 'Chianti Classico DOCG - Taça 150ml',
      price: 34.9,
      image: 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=400',
      categoryId: bebidas.id,
      preparationTime: 2,
      tags: [],
    },
    {
      id: 'item-limonata',
      name: 'Limonata Italiana',
      description: 'Limão siciliano, água com gás e menta fresca - 300ml',
      price: 22.9,
      image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400',
      categoryId: bebidas.id,
      preparationTime: 5,
      tags: [],
    },

    // Sobremesas
    {
      id: 'item-tiramisu',
      name: 'Tiramisù',
      description: 'Receita clássica com mascarpone, café espresso e cacau',
      price: 36.9,
      image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=400',
      categoryId: sobremesas.id,
      preparationTime: 8,
      tags: [],
    },
    {
      id: 'item-pannacotta',
      name: 'Panna Cotta',
      description: 'Com calda de frutas vermelhas frescas',
      price: 32.9,
      image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=400',
      categoryId: sobremesas.id,
      preparationTime: 5,
      tags: ['vegetariano'],
    },
  ]

  for (const item of menuItems) {
    await prisma.menuItem.upsert({
      where: { id: item.id },
      update: {},
      create: item,
    })
  }

  console.log('Menu items created')
  console.log('\n✅ Seed complete!')
  console.log('\n📧 Login credentials:')
  console.log('  Owner: owner@bellaitalia.com / owner123')
  console.log('  Kitchen: cozinha@bellaitalia.com / kitchen123')
  console.log('\n🍽️  Restaurant slug: bella-italia')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())

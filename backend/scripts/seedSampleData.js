const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
require('dotenv').config()

const Shop = require('../models/Shop')
const Item = require('../models/Item')
const User = require('../models/User')

// Prices are in INR. Names are stable keys, making this seed safe to rerun.
const sampleShops = [
  { name: 'The Campus Cafe', items: [['Masala Chai', 20], ['Cold Coffee', 70], ['Veg Grilled Sandwich', 85], ['Paneer Wrap', 110], ['Chocolate Brownie', 60]] },
  { name: 'Tiffin Express', items: [['Idli (2 pcs)', 40], ['Masala Dosa', 75], ['Veg Fried Rice', 95], ['Chole Bhature', 100], ['Filter Coffee', 30]] },
  { name: 'Green Bowl', items: [['Paneer Rice Bowl', 130], ['Veg Hakka Noodles', 110], ['Corn Cheese Sandwich', 90], ['Fresh Lime Soda', 45], ['Fruit Yogurt Cup', 65]] },
  { name: 'Campus Pizza Corner', items: [['Margherita Pizza', 149], ['Farmhouse Pizza', 199], ['Garlic Bread', 79], ['Peri Peri Fries', 69], ['Lemon Iced Tea', 49]] },
]

const demoPassword = process.env.SAMPLE_ACCOUNT_PASSWORD || 'CampusDemo@123'
const adminPassword = process.env.ADMIN_PASSWORD || process.env.SAMPLE_ADMIN_PASSWORD || 'CampusAdmin@123'
const adminCredentials = {
  name: 'Campus Eats Admin',
  email: (process.env.SAMPLE_ADMIN_EMAIL || 'admin@campus-eats.local').toLowerCase(),
  phone: '9000000000',
  role: 'admin',
}

async function ensureAccount({ name, email, phone, role, assignedShop, createdByManager }) {
  const normalizedEmail = email.toLowerCase()
  let user = await User.findOne({ email: normalizedEmail })
  if (user) {
    if (user.role !== role) {
      throw new Error(`${normalizedEmail} already exists with role ${user.role}; expected ${role}`)
    }
    if (role === 'chef' && String(user.assignedShop) !== String(assignedShop)) {
      throw new Error(`${normalizedEmail} exists but is assigned to a different shop`)
    }
    if (role === 'admin') {
      user.password = await bcrypt.hash(adminPassword, 10)
      await user.save()
    }
    return { user, created: false }
  }

  const password = role === 'admin'
    ? adminPassword
    : demoPassword
  const hashedPassword = await bcrypt.hash(password, 10)
  user = await User.create({
    name,
    email: normalizedEmail,
    phone,
    password: hashedPassword,
    role,
    ...(assignedShop ? { assignedShop } : {}),
    ...(createdByManager ? { createdByManager } : {}),
  })
  return { user, created: true }
}

async function seedSampleData() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not defined in backend/.env')
  await mongoose.connect(process.env.MONGO_URI)

  const adminCount = await User.countDocuments({ role: 'admin' })
  if (adminCount > 1) {
    throw new Error(`Found ${adminCount} admin accounts. Keep one admin account before seeding sample data.`)
  }
  const currentAdmin = await User.findOne({ role: 'admin' })
  if (currentAdmin && currentAdmin.email !== adminCredentials.email) {
    if (await User.exists({ email: adminCredentials.email })) {
      throw new Error(`${adminCredentials.email} is already used by a non-admin account`)
    }
    currentAdmin.email = adminCredentials.email
    await currentAdmin.save()
  }

  let shopsCreated = 0
  let itemsCreated = 0
  const accountSummary = []
  for (const sample of sampleShops) {
    let shop = await Shop.findOne({ name: sample.name })
    if (!shop) {
      shop = await Shop.create({ name: sample.name, isOpen: true })
      shopsCreated += 1
    }

    for (const [name, price] of sample.items) {
      if (await Item.exists({ shop: shop._id, name })) continue
      await Item.create({ name, price, shop: shop._id, isAvailable: true })
      itemsCreated += 1
    }

    const slug = sample.name.toLowerCase().replace(/[^a-z0-9]+/g, '.')
    let manager = shop.createdBy ? await User.findById(shop.createdBy) : null
    if (manager && manager.role !== 'vendor') {
      throw new Error(`Shop "${shop.name}" is assigned to a non-vendor account`)
    }
    if (!manager) {
      const result = await ensureAccount({
        name: `${sample.name} Manager`,
        email: `manager.${slug}@campus-eats.local`,
        phone: '9000000001',
        role: 'vendor',
      })
      manager = result.user
      shop.createdBy = manager._id
      await shop.save()
      accountSummary.push({ role: 'manager', email: manager.email, created: result.created })
    } else {
      accountSummary.push({ role: 'manager', email: manager.email, created: false })
    }

    const chefResult = await ensureAccount({
      name: `${sample.name} Chef`,
      email: `chef.${slug}@campus-eats.local`,
      phone: '9000000002',
      role: 'chef',
      assignedShop: shop._id,
      createdByManager: manager._id,
    })
    accountSummary.push({ role: 'chef', email: chefResult.user.email, created: chefResult.created })
  }

  const adminResult = await ensureAccount(adminCredentials)
  console.log(`Sample data ready: ${shopsCreated} restaurants and ${itemsCreated} food items added.`)
  console.log('Existing shops and matching menu items were left unchanged.')
  console.log('Sample manager and chef accounts (passwords are set when first created):')
  for (const account of accountSummary) {
    console.log(`- ${account.role}: ${account.email} / ${demoPassword}${account.created ? '' : ' (existing account; password unchanged)'}`)
  }
  console.log(`- admin: ${adminCredentials.email} / ${adminPassword} (password reset by this seed)`)
}

seedSampleData()
  .catch(error => {
    console.error('Failed to seed sample data:', error.message)
    process.exitCode = 1
  })
  .finally(async () => mongoose.disconnect())

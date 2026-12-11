const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
require('dotenv').config()

const User = require('../models/User')

const adminName = process.env.ADMIN_NAME || 'Campus Eats Admin'
const adminEmail = (process.env.ADMIN_EMAIL || 'admin@campus-eats.local').toLowerCase().trim()
const adminPhone = process.env.ADMIN_PHONE || '9000000000'
const adminPassword = process.env.ADMIN_PASSWORD || process.env.SAMPLE_ADMIN_PASSWORD || 'CampusAdmin@123'

async function createAdminAccount() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not defined in backend/.env')
  }

  await mongoose.connect(process.env.MONGO_URI)

  const admins = await User.find({ role: 'admin' }).limit(2)
  if (admins.length > 1) {
    throw new Error('More than one admin account exists. Remove extra admin accounts before resetting the single admin.')
  }

  const existingEmail = await User.findOne({ email: adminEmail })
  if (existingEmail && existingEmail.role !== 'admin') {
    throw new Error(`${adminEmail} is already used by a ${existingEmail.role} account`)
  }

  const salt = await bcrypt.genSalt(10)
  const hashedPassword = await bcrypt.hash(adminPassword, salt)

  if (admins.length === 1) {
    const admin = admins[0]
    admin.name = adminName
    admin.email = adminEmail
    admin.phone = adminPhone
    admin.password = hashedPassword
    await admin.save()
    console.log('Existing admin account reset successfully:')
    console.log(`- Email: ${adminEmail}`)
    console.log(`- Password: ${adminPassword}`)
    return
  }

  const adminUser = await User.create({
    name: adminName,
    email: adminEmail,
    phone: adminPhone,
    password: hashedPassword,
    role: 'admin',
  })

  console.log('Admin account created successfully:')
  console.log(`- ID: ${adminUser._id}`)
  console.log(`- Email: ${adminUser.email}`)
  console.log(`- Role: ${adminUser.role}`)
  console.log(`- Password: ${adminPassword}`)
}

createAdminAccount()
  .catch(error => {
    console.error('Failed to create admin account:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })

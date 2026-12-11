const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const Item = require('../models/Item')
const Order = require('../models/Order')
const Shop = require('../models/Shop')
const User = require('../models/User')
const { resolveShopForRequest } = require('../utils/shopAccess')

exports.getVendorStats = async (req, res) => {
  try {
    const shop = await resolveShopForRequest(req)
    const shopId = shop._id

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const [todayOrders, pendingOrders, activeItems, revenue] = await Promise.all([
      Order.countDocuments({
        shop: shopId,
        createdAt: { $gte: today },
      }),
      Order.countDocuments({
        shop: shopId,
        status: { $in: ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'] },
      }),
      Item.countDocuments({
        shop: shopId,
        isAvailable: true,
      }),
      Order.aggregate([
        { $match: { shop: new mongoose.Types.ObjectId(shopId) } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
    ])

    res.json({
      shop: {
        id: shop._id,
        name: shop.name,
        isOpen: shop.isOpen,
      },
      todayOrders,
      revenue: revenue[0]?.total || 0,
      pendingOrders,
      activeItems,
    })
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message })
  }
}

exports.getPlatformStats = async (req, res) => {
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const [totalStudents, totalVendors, totalShops, openShops, todayOrders, revenueToday] =
      await Promise.all([
        User.countDocuments({ role: 'student' }),
        User.countDocuments({ role: 'vendor' }),
        Shop.countDocuments(),
        Shop.countDocuments({ isOpen: true }),
        Order.countDocuments({ createdAt: { $gte: today } }),
        Order.aggregate([
          { $match: { createdAt: { $gte: today } } },
          { $group: { _id: null, total: { $sum: '$totalAmount' } } },
        ]),
      ])

    const vendorsWithoutShop = await User.countDocuments({
      role: 'vendor',
      _id: {
        $nin: await Shop.distinct('createdBy'),
      },
    })

    res.json({
      totalStudents,
      totalVendors,
      totalShops,
      openShops,
      todayOrders,
      revenueToday: revenueToday[0]?.total || 0,
      vendorsWithoutShop,
    })
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}

exports.getVendors = async (req, res) => {
  try {
    const vendors = await User.find({ role: 'vendor' })
      .select('_id name email phone createdAt')
      .sort({ createdAt: -1 })
      .lean()

    const shops = await Shop.find({
      createdBy: { $in: vendors.map(vendor => vendor._id) },
    })
      .select('_id name createdBy isOpen')
      .lean()

    const shopByOwnerId = new Map(
      shops.map(shop => [shop.createdBy.toString(), shop]),
    )

    const vendorList = vendors.map(vendor => {
      const assignedShop = shopByOwnerId.get(vendor._id.toString()) || null

      return {
        ...vendor,
        shop: assignedShop
          ? {
              id: assignedShop._id,
              name: assignedShop.name,
              isOpen: assignedShop.isOpen,
            }
          : null,
      }
    })

    res.json(vendorList)
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}

exports.createVendor = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body
    const normalizedName = name?.trim()
    const normalizedEmail = email?.trim().toLowerCase()
    const normalizedPhone = phone?.trim()

    if (!normalizedName || !normalizedEmail || !normalizedPhone || !password) {
      return res.status(400).json({ message: 'Name, email, phone and password are required' })
    }
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address' })
    }
    if (!/^\d{10}$/.test(normalizedPhone)) {
      return res.status(400).json({ message: 'Phone number must contain exactly 10 digits' })
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' })
    }
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ message: 'An account with this email already exists' })
    }

    const vendor = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      phone: normalizedPhone,
      password: await bcrypt.hash(password, 10),
      role: 'vendor',
    })
    res.status(201).json({
      _id: vendor._id,
      name: vendor.name,
      email: vendor.email,
      phone: vendor.phone,
      role: vendor.role,
    })
  } catch (error) {
    if (error?.code === 11000 && error?.keyPattern?.email) {
      return res.status(409).json({ message: 'An account with this email already exists' })
    }
    res.status(500).json({ message: error.message })
  }
}

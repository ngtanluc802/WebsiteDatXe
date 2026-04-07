// backend/src/controllers/invoiceController.js
const Invoice = require('../models/Invoice');
const User = require('../models/User');
const Schedule = require('../models/Schedule');
const Route = require('../models/Route');
const Trip = require('../models/Trip'); // dùng cho hệ thống Trip mới

const ITEMS_PER_PAGE = 5;

// Sinh mã hoá đơn đẹp từ _id, ví dụ: HD3AF4C2
function generateInvoiceCode(id) {
  return 'HD' + String(id).slice(-6).toUpperCase();
}

/**
 * Lấy danh sách Hóa đơn (dùng cho trang ADMIN, có tìm kiếm + phân trang)
 */
const getInvoices = async (req, res) => {
  try {
    const { query = '', page = 1, limit = ITEMS_PER_PAGE } = req.query;
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const searchFilter = {};
    if (query) {
      const searchRegex = { $regex: query, $options: 'i' };
      const matchingUsers = await User.find({
        $or: [{ name: searchRegex }, { email: searchRegex }],
      }).select('_id');
      searchFilter.user = { $in: matchingUsers.map((u) => u._id) };
    }

    const invoices = await Invoice.find(searchFilter)
      .populate('user', 'name email')
      .populate({
        path: 'schedule',
        populate: { path: 'route', model: 'Route', select: 'name' },
      })
      .skip(skip)
      .limit(limitNum)
      .sort({ createdAt: -1 });

    const totalDocuments = await Invoice.countDocuments(searchFilter);
    const totalPages = Math.ceil(totalDocuments / limitNum);

    res.json({
      data: invoices,
      totalPages: totalPages,
    });
  } catch (error) {
    console.error('getInvoices error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

/**
 * Lấy chi tiết 1 Hóa đơn (ADMIN)
 */
const getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('user')
      .populate({
        path: 'schedule',
        populate: [
          { path: 'route', model: 'Route' },
          { path: 'vehicle', model: 'Vehicle' },
        ],
      })
      // Trip mới không có field route, nên chỉ populate thẳng tripId
      .populate('tripId');

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    res.json({ data: invoice });
  } catch (error) {
    console.error('getInvoiceById error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

/**
 * TASK 11: Tạo Hóa đơn mới (ADMIN)
 */
const createInvoice = async (req, res) => {
  try {
    // TODO: Khi tạo hóa đơn, bạn cần cập nhật 'bookedSeats'
    // trong model 'Schedule' (Validation nâng cao)

    const invoice = new Invoice(req.body);
    await invoice.save();
    res.status(201).json({ message: 'Invoice created successfully' });
  } catch (error) {
    console.error('createInvoice error:', error);
    res.status(400).json({ message: error.message || 'Server Error' });
  }
};

/**
 * TASK 11 (Helper): Lấy dữ liệu cho Form (ADMIN)
 */
const getFormData = async (req, res) => {
  try {
    // Lấy tất cả user
    const users = await User.find().select('name email _id');
    // Lấy các lịch trình "Đang bán" hoặc "Sắp mở bán"
    const schedules = await Schedule.find({
      status: { $in: ['Đang bán', 'Sắp mở bán'] },
    })
      .populate('route', 'name')
      .populate('vehicle', 'plateNumber')
      .sort({ departureTime: 1 });

    res.json({
      users,
      schedules,
    });
  } catch (error) {
    console.error('getFormData error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

/**
 * 🔥 Lấy danh sách hoá đơn của USER đang đăng nhập
 * Dùng cho trang /invoice phía client
 */
const getMyInvoices = async (req, res) => {
  try {
    const userId = req.user.id;

    const invoices = await Invoice.find({ user: userId })
      // Trip mới: chỉ populate tripId
      .populate('tripId')
      // Schedule cũ vẫn có route, giữ populate như cũ
      .populate({
        path: 'schedule',
        populate: { path: 'route', model: 'Route', select: 'name' },
      })
      .sort({ createdAt: -1 });

    const items = invoices.map((inv) => {
      const trip = inv.tripId || {};
      const s = inv.schedule || {};
      const routeFromTrip = trip.route && trip.route.name;
      const routeFromSchedule = s.route && s.route.name;

      // tên tuyến: ưu tiên Trip, rồi tới Schedule, cuối cùng ghép from/to
      const routeName =
        routeFromTrip ||
        routeFromSchedule ||
        [trip.origin || trip.from, trip.destination || trip.to]
          .filter(Boolean)
          .join(' → ');

      // ngày/giờ: ưu tiên Trip, rồi Schedule, cuối cùng lấy createdAt
      const depart =
        trip.departureTime ||
        trip.date ||
        s.departureTime ||
        s.date ||
        inv.createdAt;

      const date = depart;
      const time =
        depart instanceof Date ? depart.toTimeString().slice(0, 5) : '';

      return {
        id: inv._id,
        code: generateInvoiceCode(inv._id),
        routeName,
        date,
        time,
        seats: inv.seats || [],
        totalPrice: inv.totalPrice || 0,
        status: inv.status || '',
        createdAt: inv.createdAt,
      };
    });

    res.json(items);
  } catch (error) {
    console.error('getMyInvoices error:', error);
    res.status(500).json({ message: 'Lỗi server khi lấy hóa đơn' });
  }
};

/**
 * 🔍 Tra cứu 1 hóa đơn theo mã (USER đang đăng nhập)
 * GET /api/invoices/lookup?code=HDxxxxxx hoặc 6 số cuối
 * Chấp nhận: "494692" hoặc "HD494692"
 */
const lookupMyInvoice = async (req, res) => {
  try {
    const userId = req.user.id;
    const { code } = req.query;

    if (!code) {
      return res.status(400).json({ message: 'Vui lòng nhập mã hóa đơn' });
    }

    const raw = String(code).trim().toUpperCase();
    const suffix = raw.replace(/^HD/, '').slice(-6); // bỏ HD nếu có

    const invoices = await Invoice.find({ user: userId })
      .populate('tripId')
      .populate({
        path: 'schedule',
        populate: { path: 'route', model: 'Route', select: 'name' },
      });

    const invoice = invoices.find((inv) => {
      const last6 = String(inv._id).slice(-6).toUpperCase();
      const hdCode = 'HD' + last6;
      return raw === last6 || raw === hdCode || suffix === last6;
    });

    if (!invoice) {
      return res.status(404).json({ message: 'Không tìm thấy hóa đơn' });
    }

    const trip = invoice.tripId || {};
    const s = invoice.schedule || {};
    const routeFromTrip = trip.route && trip.route.name;
    const routeFromSchedule = s.route && s.route.name;

    const routeName =
      routeFromTrip ||
      routeFromSchedule ||
      [trip.origin || trip.from, trip.destination || trip.to]
        .filter(Boolean)
        .join(' → ');

    const depart =
      trip.departureTime ||
      trip.date ||
      s.departureTime ||
      s.date ||
      invoice.createdAt;

    const date = depart;
    const time =
      depart instanceof Date ? depart.toTimeString().slice(0, 5) : '';

    const item = {
      id: invoice._id,
      code: generateInvoiceCode(invoice._id),
      routeName,
      date,
      time,
      seats: invoice.seats || [],
      totalPrice: invoice.totalPrice || 0,
      status: invoice.status || '',
      createdAt: invoice.createdAt,
    };

    res.json(item);
  } catch (error) {
    console.error('lookupMyInvoice error:', error);
    res.status(500).json({ message: 'Lỗi server khi tra cứu hóa đơn' });
  }
};

// Export các hàm
module.exports = {
  getInvoices,
  getInvoiceById,
  createInvoice,
  getFormData,
  getMyInvoices,
  lookupMyInvoice,
};

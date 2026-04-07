// backend/src/routes/invoiceRoutes.js
const express = require('express');
const router = express.Router();

const {
  getInvoices,
  getInvoiceById,
  createInvoice,
  getFormData,
  getMyInvoices,
  lookupMyInvoice,
} = require('../controllers/invoiceController.js');

const auth = require('../middleware/auth.js');

// ================== ROUTES CHO CLIENT (USER ĐANG ĐĂNG NHẬP) ==================

// GET /api/invoices/me  → danh sách hóa đơn của user
router.get('/me', auth, getMyInvoices);

// GET /api/invoices/lookup?code=HDxxxxxx → tra 1 hóa đơn của user
router.get('/lookup', auth, lookupMyInvoice);

// ================== ROUTES CHO ADMIN (CRUD + FORM DATA) ==================

// GET /api/invoices/formdata (API đặc biệt để lấy data cho form)
router.get('/formdata', getFormData);

// GET /api/invoices (lấy danh sách + search + phân trang)
router.get('/', getInvoices);

// POST /api/invoices (tạo mới)
router.post('/', createInvoice);

// GET /api/invoices/:id (lấy chi tiết)
router.get('/:id', getInvoiceById);

// (Không có PUT và DELETE vì là Read-Only cho bài tập)

module.exports = router;

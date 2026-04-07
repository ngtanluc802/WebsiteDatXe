// backend/src/routes/paymentTransactionRoutes.js
const express = require("express");
const router = express.Router();

const auth = require("../middleware/auth");
const paymentController = require("../controllers/paymentTransactionController");

// Khởi tạo giao dịch (mock)
router.post("/init", auth, paymentController.initPayment);

// Cập nhật trạng thái (SUCCESS / FAILED)
router.post("/status", auth, paymentController.updatePaymentStatus);

// Lịch sử giao dịch của user
router.get("/me", auth, paymentController.getMyTransactions);

module.exports = router;

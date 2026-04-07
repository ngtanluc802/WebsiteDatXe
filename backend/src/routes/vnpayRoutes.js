const express = require("express");
const router = express.Router();

const vnpayController = require("../controllers/vnpayController");
const auth = require("../middleware/auth");

// Client FE gọi để tạo URL thanh toán VNPAY (cần đăng nhập)
router.post("/create", auth, vnpayController.createPaymentUrl);

// VNPAY gọi IPN báo kết quả (VNPAY gọi Server-to-Server)
// VNPAY thường dùng GET, nhưng support cả POST cho chắc chắn
router.get("/ipn", vnpayController.ipn);
router.post("/ipn", vnpayController.ipn);

// FE redirect về sau khi thanh toán xong
router.get("/return", vnpayController.returnConfirm);

module.exports = router;
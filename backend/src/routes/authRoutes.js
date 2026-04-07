// backend/src/routes/authRoutes.js
const express = require("express");
const router = express.Router();

const {
  register,
  login,
  forgotPassword,
  resetPassword,
} = require("../controllers/authController");

// Đăng ký
router.post("/register", register);

// Đăng nhập
router.post("/login", login);

// Quên mật khẩu: gửi OTP
router.post("/forgot", forgotPassword);

// Đặt lại mật khẩu: dùng OTP + mật khẩu mới
router.post("/reset", resetPassword);

module.exports = router;

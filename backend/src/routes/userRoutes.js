// backend/src/routes/userRoutes.js
const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");

// CRUD cho admin
const {
  createUser,
  getUsers,
  getUserById,
  updateUserRole,
  deleteUser,
} = require("../controllers/userController");

// Các hàm xử lý profile của user đang đăng nhập
const {
  getProfile,
  updateProfile,
  changePassword,
  getAddresses,
  addAddress,
  deleteAddress,
} = require("../controllers/profileController");

// ================== PROFILE CỦA USER ĐANG ĐĂNG NHẬP ==================
router.get("/me", auth, getProfile);
router.put("/me", auth, updateProfile);
router.put("/me/password", auth, changePassword);

// Địa chỉ nhanh
router.get("/me/addresses", auth, getAddresses);
router.post("/me/addresses", auth, addAddress);
router.delete("/me/addresses/:addrId", auth, deleteAddress);

// ================== CRUD CHO ADMIN ==================

// POST /api/users  (Tạo user mới)
router.post("/", createUser);

// GET /api/users  (Danh sách + tìm kiếm + phân trang)
router.get("/", getUsers);

// GET /api/users/:id (Chi tiết 1 user cho trang admin)
router.get("/:id", getUserById);

// PUT /api/users/:id (Cập nhật ROLE cho user)
router.put("/:id", updateUserRole);

// DELETE /api/users/:id
router.delete("/:id", deleteUser);

module.exports = router;

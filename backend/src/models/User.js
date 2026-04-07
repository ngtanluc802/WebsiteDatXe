// backend/models/User.js
const mongoose = require("mongoose");

// Subdocument cho địa chỉ nhanh
const addressSchema = new mongoose.Schema({
  label: { type: String, default: "Địa chỉ" }, // VD: "Nhà", "Cơ quan"
  address: { type: String, required: true },
});

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },

  email: {
    type: String,
    unique: true,
    required: true,
  },

  password: { type: String, required: true },

  role: { type: String, default: "User" },

  joinDate: { type: Date, default: Date.now },

  // ====== các trường FE sử dụng ======
  gender: { type: String, default: "" },      // "Nam", "Nữ", hoặc ""
  birthday: { type: Date, default: null },    // dd/mm/yyyy
  address: { type: String, default: "" },     // địa chỉ chính
  avatar: { type: String, default: "" },      // link ảnh đại diện

  // 💥 Danh sách địa chỉ nhanh (tab Địa chỉ của bạn)
  addresses: {
    type: [addressSchema],
    default: [],
  },

  // OTP quên mật khẩu
  resetOtp: { type: String, default: null },
  resetExpire: { type: Date, default: null },
});

module.exports = mongoose.model("User", userSchema, "users");

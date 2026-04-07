// controllers/authController.js
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ================== ĐĂNG KÝ ==================
exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ ok: false, error: "Thiếu thông tin" });
    }

    const exist = await User.findOne({ email });
    if (exist) {
      return res.status(409).json({ ok: false, error: "Email đã tồn tại" });
    }

    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashed,
    });

    res.json({ ok: true, userId: user._id });
  } catch (err) {
    console.error("REGISTER ERROR:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
};

// ================== ĐĂNG NHẬP ==================
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log("📩 EMAIL FE GỬI LÊN:", email);

    const user = await User.findOne({ email });
    console.log(" KẾT QUẢ FIND:", user);

    if (!user) {
      return res.status(404).json({ ok: false, error: "Sai tài khoản" });
    }

    const match = await bcrypt.compare(password, user.password);
    console.log(" PASSWORD MATCH:", match);

    if (!match) {
      return res.status(401).json({ ok: false, error: "Sai mật khẩu" });
    }

    const token = jwt.sign(
      { id: user._id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      ok: true,
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (err) {
    console.error(" LOGIN ERROR:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
};

// ================== QUÊN MẬT KHẨU: TẠO OTP ==================
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ ok: false, error: "Thiếu email" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ ok: false, error: "Email không tồn tại" });
    }

    // Tạo OTP 6 số
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Lưu vào user (cần có field resetOtp, resetExpire trong User model)
    user.resetOtp = otp;
    user.resetExpire = Date.now() + 10 * 60 * 1000; // 10 phút
    await user.save();

    console.log(" OTP reset cho", email, "là:", otp);

    // Mô phỏng: trả OTP về cho FE (thực tế sẽ gửi qua email / SMS)
    res.json({
      ok: true,
      otp,
      message: "OTP đã được tạo (mô phỏng gửi email)",
    });
  } catch (err) {
    console.error("FORGOT ERROR:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
};

// ================== ĐẶT LẠI MẬT KHẨU ==================
exports.resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ ok: false, error: "Thiếu dữ liệu" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ ok: false, error: "Email không tồn tại" });
    }

    if (!user.resetOtp || !user.resetExpire) {
      return res
        .status(400)
        .json({ ok: false, error: "Không có yêu cầu đặt lại mật khẩu" });
    }

    if (user.resetOtp !== otp) {
      return res.status(400).json({ ok: false, error: "OTP không đúng" });
    }

    if (Date.now() > user.resetExpire) {
      return res.status(400).json({ ok: false, error: "OTP đã hết hạn" });
    }

    // Cập nhật mật khẩu mới
    const hashed = await bcrypt.hash(newPassword, 10);
    user.password = hashed;
    user.resetOtp = null;
    user.resetExpire = null;
    await user.save();

    res.json({ ok: true, message: "Đổi mật khẩu thành công" });
  } catch (err) {
    console.error("RESET ERROR:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
};

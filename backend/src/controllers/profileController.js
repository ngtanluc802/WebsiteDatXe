// backend/controllers/profileController.js
const User = require("../models/User");
const bcrypt = require("bcryptjs");

// Lấy thông tin user đang đăng nhập
exports.getProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await User.findById(userId).select(
      "name email gender birthday address avatar"
    );

    if (!user) {
      return res.status(404).json({ message: "Không tìm thấy user" });
    }

    res.json(user);
  } catch (err) {
    console.error("getProfile error:", err);
    res.status(500).json({ message: "Lỗi server khi lấy profile" });
  }
};

// Đổi mật khẩu
exports.changePassword = async (req, res) => {
  try {
    const userId = req.user.id;
    const { oldPassword, newPassword } = req.body;

    // 1. Lấy user
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User không tồn tại" });

    // 2. So sánh mật khẩu cũ
    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch)
      return res.status(400).json({ message: "Mật khẩu cũ không đúng" });

    // 3. Hash mật khẩu mới
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);

    // 4. Lưu lại
    user.password = hashed;
    await user.save();

    res.json({ message: "Đổi mật khẩu thành công" });
  } catch (err) {
    console.error("changePassword error:", err);
    res.status(500).json({ message: "Lỗi server" });
  }
};

// Cập nhật hồ sơ (tên, giới tính, ngày sinh, địa chỉ, avatar)
exports.updateProfile = async (req, res) => {
  const userId = req.user.id;
  const { name, gender, birthday, address, avatar } = req.body;

  try {
    const updated = await User.findByIdAndUpdate(
      userId,
      { name, gender, birthday, address, avatar },
      { new: true }
    ).select("name email gender birthday address avatar");

    if (!updated) {
      return res.status(404).json({ message: "Không tìm thấy user" });
    }

    res.json({ message: "Cập nhật thành công", data: updated });
  } catch (err) {
    console.error("updateProfile error:", err);
    res.status(500).json({ message: "Lỗi server" });
  }
};

/* ================== ĐỊA CHỈ CỦA USER ================== */

// Lấy danh sách địa chỉ nhanh
exports.getAddresses = async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId).select("addresses address");

    if (!user) return res.status(404).json({ message: "User không tồn tại" });

    // Trả về cả danh sách và địa chỉ chính để FE sync tab Thông tin tài khoản
    res.json({
      addresses: user.addresses || [],
      primaryAddress: user.address || "",
    });
  } catch (err) {
    console.error("getAddresses error:", err);
    res.status(500).json({ message: "Lỗi server khi lấy địa chỉ" });
  }
};

// Thêm địa chỉ mới
exports.addAddress = async (req, res) => {
  try {
    const userId = req.user.id;
    const { label, address } = req.body;

    if (!address) {
      return res.status(400).json({ message: "Thiếu địa chỉ" });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User không tồn tại" });

    const newAddr = {
      label: label || "Địa chỉ",
      address,
    };

    user.addresses.push(newAddr);

    // Nếu chưa có địa chỉ chính thì set luôn bằng địa chỉ vừa thêm
    if (!user.address || user.address.trim() === "") {
      user.address = address;
    }

    await user.save();

    res.status(201).json({
      message: "Thêm địa chỉ thành công",
      addresses: user.addresses,
      primaryAddress: user.address,
    });
  } catch (err) {
    console.error("addAddress error:", err);
    res.status(500).json({ message: "Lỗi server khi thêm địa chỉ" });
  }
};

// Xóa 1 địa chỉ
exports.deleteAddress = async (req, res) => {
  try {
    const userId = req.user.id;
    const addrId = req.params.addrId;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User không tồn tại" });

    // Lưu lại địa chỉ cũ (địa chỉ chính)
    const oldPrimary = user.address;

    // Xóa địa chỉ trong mảng
    user.addresses = user.addresses.filter(
      (a) => String(a._id) !== String(addrId)
    );

    // Cập nhật lại địa chỉ chính:
    // - Nếu địa chỉ chính hiện tại đã bị xóa hoặc rỗng → lấy địa chỉ đầu tiên còn lại
    // - Nếu không còn cái nào → rỗng luôn
    if (
      !user.address ||
      !user.addresses.some((a) => a.address === oldPrimary)
    ) {
      user.address = user.addresses[0] ? user.addresses[0].address : "";
    }

    await user.save();

    res.json({
      message: "Đã xóa địa chỉ",
      addresses: user.addresses,
      primaryAddress: user.address,
    });
  } catch (err) {
    console.error("deleteAddress error:", err);
    res.status(500).json({ message: "Lỗi server khi xóa địa chỉ" });
  }
};

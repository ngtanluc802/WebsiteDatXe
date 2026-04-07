// backend/src/controllers/userController.js
const User = require("../models/User");
const bcrypt = require("bcryptjs");

/**
 * TASK 1: (Read) Lấy danh sách Users (Cho Trang Lớp 2)
 */
const getUsers = async (req, res) => {
  try {
    const { query = "", page = 1, limit = 5 } = req.query;

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const searchFilter = query
      ? {
          $or: [
            { name: { $regex: query, $options: "i" } },
            { email: { $regex: query, $options: "i" } },
          ],
        }
      : {};

    const users = await User.find(searchFilter).skip(skip).limit(limitNum);

    const totalDocuments = await User.countDocuments(searchFilter);
    const totalPages = Math.ceil(totalDocuments / limitNum);

    res.json({
      data: users,
      totalPages,
    });
  } catch (error) {
    console.error("getUsers error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * TASK 2: (Read) Lấy chi tiết 1 User (Cho Trang Lớp 3)
 */
const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ data: user });
  } catch (error) {
    console.error("getUserById error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * TASK 3: (Create) Tạo User mới (Cho Trang Lớp 3 - Tạo mới)
 */
const createUser = async (req, res) => {
  const { name, email, password, role } = req.body;

  try {
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res
        .status(400)
        .json({ message: "Lỗi: Email này đã tồn tại" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = new User({
      name,
      email,
      password: hashedPassword,
      role: role || "User",
    });

    await user.save();
    res.status(201).json({ message: "User created successfully" });
  } catch (error) {
    console.error("createUser error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * TASK 4: (Update) Cập nhật ROLE user (cho trang admin)
 */
const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({ message: "User updated" });
  } catch (error) {
    console.error("updateUserRole error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * TASK 5: (Delete) Xóa User
 */
const deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({ message: "User deleted" });
  } catch (error) {
    console.error("deleteUser error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * PROFILE: Lấy thông tin user đang đăng nhập (/api/users/me)
 */
const getMe = async (req, res) => {
  try {
    const userId = req.user.id; // auth middleware gắn vào

    const user = await User.findById(userId).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      id: user._id,
      name: user.name || "",
      email: user.email || "",
      gender: user.gender || "",
      birthday: user.birthday || null,
      address: user.address || "",
      avatar: user.avatar || "",
    });
  } catch (error) {
    console.error("getMe error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * PROFILE: Cập nhật thông tin user đang đăng nhập (PUT /api/users/me)
 */
const updateProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, gender, birthday, address, avatar } = req.body;

    const updated = await User.findByIdAndUpdate(
      userId,
      { name, gender, birthday, address, avatar },
      { new: true }
    ).select("-password");

    if (!updated) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      message: "Cập nhật thành công",
      data: {
        id: updated._id,
        name: updated.name || "",
        email: updated.email || "",
        gender: updated.gender || "",
        birthday: updated.birthday || null,
        address: updated.address || "",
        avatar: updated.avatar || "",
      },
    });
  } catch (error) {
    console.error("updateProfile error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUserRole,
  deleteUser,
  getMe,
  updateProfile,
};

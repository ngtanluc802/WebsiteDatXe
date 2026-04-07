// backend/src/models/News.js
const mongoose = require("mongoose");

const newsSchema = new mongoose.Schema(
  {
    // Tiêu đề
    title: {
      type: String,
      required: [true, "Tiêu đề là bắt buộc"],
      trim: true,
    },
    // Nội dung (sẽ dùng textarea ở frontend)
    content: {
      type: String,
      required: [true, "Nội dung là bắt buộc"],
    },
    // Tác giả
    author: {
      type: String,
      default: "Admin FUTA",
    },
    // Trạng thái (Nháp hoặc Đã đăng)
    status: {
      type: String,
      enum: ["Nháp", "Đã đăng"],
      default: "Nháp",
    },
    // URL hoặc path ảnh banner của bài viết
    imageUrl: {
      type: String,
      default: "",
    },
    // 🔥 Category cho từng tab
    category: {
      type: String,
      enum: [
        "Tin tức tổng hợp",
        "FUTA Bus Lines",
        "FUTA City Bus",
        "Khuyến mãi",
        "Giải thưởng",
        "Trạm dừng",
      ],
      default: "Tin tức tổng hợp",
    },
    // Sau này nếu cần có thể thêm:
    // isFeatured: { type: Boolean, default: false },
  },
  {
    timestamps: true, // Tự động thêm createdAt, updatedAt
  }
);

module.exports = mongoose.model("News", newsSchema);

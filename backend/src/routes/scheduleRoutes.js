// backend/src/routes/scheduleRoutes.js
const express = require("express");
const router = express.Router();

const {
  getSchedules,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  getFormData,
  getPublicSchedules, // 👈 import thêm
} = require("../controllers/scheduleController.js");

// ⚠️ PUBLIC API cho FE trang /schedule (và Tuyến phổ biến)
router.get("/public", getPublicSchedules);

// API đặc biệt để lấy data cho form (admin)
router.get("/formdata", getFormData);

// ADMIN – danh sách lịch trình
router.get("/", getSchedules);

// ADMIN – tạo mới
router.post("/", createSchedule);

// ADMIN – chi tiết / cập nhật / xoá
router.get("/:id", getScheduleById);
router.put("/:id", updateSchedule);
router.delete("/:id", deleteSchedule);

module.exports = router;

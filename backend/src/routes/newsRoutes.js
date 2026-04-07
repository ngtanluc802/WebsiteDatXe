// backend/src/routes/newsRoutes.js
const express = require("express");
const router = express.Router();

const {
  getNews,
  getNewsById,
  createNews,
  updateNews,
  deleteNews,
  getPublicNews,
  getPublicNewsById,
} = require("../controllers/newsController.js");

// ⚠️ PUBLIC phải để TRƯỚC /:id
router.get("/public", getPublicNews);
router.get("/public/:id", getPublicNewsById);

// ADMIN CRUD
router.get("/", getNews);
router.post("/", createNews);
router.get("/:id", getNewsById);
router.put("/:id", updateNews);
router.delete("/:id", deleteNews);

module.exports = router;

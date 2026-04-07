// backend/src/controllers/newsController.js
const News = require("../models/News");

const ITEMS_PER_PAGE = 5;

/**
 * ADMIN – Lấy danh sách Tin tức (có phân trang và tìm kiếm)
 * GET /api/news
 * query: ?query=...&page=1&limit=10&category=...&status=...
 */
const getNews = async (req, res) => {
  try {
    const {
      query = "",
      page = 1,
      limit = ITEMS_PER_PAGE,
      category,
      status,
    } = req.query;

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const searchFilter = {};

    if (query) {
      const regex = { $regex: query, $options: "i" };
      searchFilter.$or = [{ title: regex }, { content: regex }];
    }

    if (category) {
      searchFilter.category = category;
    }

    if (status) {
      searchFilter.status = status;
    }

    const [items, totalDocuments] = await Promise.all([
      News.find(searchFilter)
        .skip(skip)
        .limit(limitNum)
        .sort({ createdAt: -1 }),
      News.countDocuments(searchFilter),
    ]);

    const totalPages = Math.ceil(totalDocuments / limitNum) || 1;

    res.json({
      data: items,
      page: pageNum,
      limit: limitNum,
      totalDocuments,
      totalPages,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * ADMIN – Lấy chi tiết 1 Tin tức
 * GET /api/news/:id
 */
const getNewsById = async (req, res) => {
  try {
    const news = await News.findById(req.params.id);
    if (!news) {
      return res.status(404).json({ message: "News not found" });
    }
    res.json({ data: news });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * ADMIN – Tạo Tin tức mới
 * POST /api/news
 */
const createNews = async (req, res) => {
  try {
    const news = new News(req.body);
    await news.save();
    res.status(201).json({ message: "News created successfully", data: news });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Server Error" });
  }
};

/**
 * ADMIN – Cập nhật Tin tức
 * PUT /api/news/:id
 */
const updateNews = async (req, res) => {
  try {
    const news = await News.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
    });
    if (!news) {
      return res.status(404).json({ message: "News not found" });
    }
    res.json({ message: "News updated", data: news });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Server Error" });
  }
};

/**
 * ADMIN – Xóa Tin tức
 * DELETE /api/news/:id
 */
const deleteNews = async (req, res) => {
  try {
    const news = await News.findByIdAndDelete(req.params.id);
    if (!news) {
      return res.status(404).json({ message: "News not found" });
    }
    res.json({ message: "News deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * PUBLIC – List tin tức cho trang /news
 * - Tin tức nổi bật:
 *      + Nếu category = "Tin tức tổng hợp" hoặc không truyền -> lấy từ tất cả bài
 *      + Nếu category khác                                   -> chỉ lấy bài thuộc category đó
 * - Tất cả tin tức:
 *      + Luôn là danh sách tất cả bài (không lọc category), có phân trang
 *
 * GET /api/news/public?category=Khuyến%20mãi&page=1&limit=4&query=...
 */
const getPublicNews = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 4,
      query = "",
      category,
    } = req.query;

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    // Filter chung: chỉ lấy bài "Đã đăng" + tìm kiếm
    const baseFilter = { status: "Đã đăng" };

    if (query) {
      const regex = { $regex: query, $options: "i" };
      baseFilter.$or = [{ title: regex }, { content: regex }];
    }

    // Danh sách "TẤT CẢ TIN TỨC": luôn dùng baseFilter (không lọc category)
    const listFilter = { ...baseFilter };

    // "TIN TỨC NỔI BẬT":
    //  - Tổng hợp (hoặc không truyền category): baseFilter
    //  - Tab khác: baseFilter + category
    let featuredFilter = { ...baseFilter };
    if (category && category !== "Tin tức tổng hợp") {
      featuredFilter.category = category;
    }

    const [featured, items, total] = await Promise.all([
      News.find(featuredFilter).sort({ createdAt: -1 }).limit(3),
      News.find(listFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      News.countDocuments(listFilter),
    ]);

    const totalPages = Math.ceil(total / limitNum) || 1;

    res.json({
      featured,
      items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error("getPublicNews error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

/**
 * PUBLIC – Chi tiết 1 tin tức
 * GET /api/news/public/:id
 */
const getPublicNewsById = async (req, res) => {
  try {
    const news = await News.findById(req.params.id);
    if (!news || news.status !== "Đã đăng") {
      return res.status(404).json({ message: "News not found" });
    }
    res.json(news);
  } catch (error) {
    console.error("getPublicNewsById error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

module.exports = {
  getNews,
  getNewsById,
  createNews,
  updateNews,
  deleteNews,
  getPublicNews,
  getPublicNewsById,
};

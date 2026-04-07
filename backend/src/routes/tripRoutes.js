// backend/src/routes/tripRoutes.js
const express = require("express");
const router = express.Router();

const {
  getTrips,
  createTrip,
  searchTrips,
  getTripLocations,
  getTripSeats,
  streamTripSeats,
  getTripById,
  getTripPickDrop,
} = require("../controllers/tripController");

// U1: danh sách địa điểm
router.get("/locations", getTripLocations);

// U2: search trips
router.post("/search", searchTrips);

// 👉 LẤY ĐIỂM ĐÓN / TRẢ CHO 1 TRIP
router.get("/:id/pick-drop", getTripPickDrop);

// GHẾ & SSE
router.get("/:id/seats/stream", streamTripSeats);
router.get("/:id/seats", getTripSeats);

// Lấy chi tiết 1 trip (timeline…)
router.get("/:id", getTripById);

// Tất cả trips
router.get("/", getTrips);
router.post("/", createTrip);

module.exports = router;

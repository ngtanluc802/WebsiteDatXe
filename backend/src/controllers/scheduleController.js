const Schedule = require("../models/Schedule");
const Route = require("../models/Route");
const Vehicle = require("../models/Vehicle");
const Trip = require("../models/Trip");

const ITEMS_PER_PAGE = 5;

/* ===============================
   GET LIST SCHEDULES (ADMIN)
================================*/
const getSchedules = async (req, res) => {
  try {
    const { query = "", page = 1, limit = ITEMS_PER_PAGE } = req.query;
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const searchFilter = {};

    if (query) {
      const searchRegex = { $regex: query, $options: "i" };

      const matchingRoutes = await Route.find({
        $or: [
          { name: searchRegex },
          { startPoint: searchRegex },
          { endPoint: searchRegex },
        ],
      }).select("_id");

      const matchingVehicles = await Vehicle.find({
        $or: [{ plateNumber: searchRegex }, { driverName: searchRegex }],
      }).select("_id");

      searchFilter.$or = [
        { route: { $in: matchingRoutes.map((r) => r._id) } },
        { vehicle: { $in: matchingVehicles.map((v) => v._id) } },
      ];
    }

    const schedules = await Schedule.find(searchFilter)
      .populate("route")
      .populate("vehicle")
      .skip(skip)
      .limit(limitNum)
      .sort({ departureTime: 1 });

    const totalDocuments = await Schedule.countDocuments(searchFilter);
    const totalPages = Math.ceil(totalDocuments / limitNum) || 1;

    res.json({
      data: schedules,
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

/* ===============================
   GET SCHEDULE DETAIL
================================*/
const getScheduleById = async (req, res) => {
  try {
    const schedule = await Schedule.findById(req.params.id)
      .populate("route")
      .populate("vehicle");

    if (!schedule) {
      return res.status(404).json({ message: "Schedule not found" });
    }
    res.json({ data: schedule });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

/* ===============================
   CREATE SCHEDULE + AUTO CREATE TRIP
================================*/
const createSchedule = async (req, res) => {
  try {
    const { route, vehicle, departureTime, price } = req.body;

    const routeObj = await Route.findById(route);
    if (!routeObj) return res.status(400).json({ message: "Invalid route" });

    const vehicleObj = await Vehicle.findById(vehicle);
    if (!vehicleObj) return res.status(400).json({ message: "Invalid vehicle" });

    const schedule = await Schedule.create({
      route,
      vehicle,
      departureTime,
      price,
      status: "Sắp mở bán",
    });

    // mặc định 28 ghế
    const defaultSeats = Array.from({ length: 28 }).map((_, i) => ({
      number: String(i + 1),
      floor: "BOTTOM",
      isBooked: false,
      isHeld: false,
      holdExpires: null,
    }));

    // ⭐ FIX TIMEZONE: KHÔNG convert nữa
    const dt = new Date(departureTime);

    await Trip.create({
      scheduleId: schedule._id,
      origin: routeObj.startPoint,
      destination: routeObj.endPoint,
      date: dt,
      price,
      seats: defaultSeats,

      vehicleId: vehicleObj._id,
      vehicleType:
        vehicleObj.type || vehicleObj.vehicleType || vehicleObj.name || "",
      vehiclePlate: vehicleObj.plateNumber || "",
      driverName: vehicleObj.driverName || "",
    });

    res.status(201).json({ message: "Schedule + Trip created successfully" });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Server Error" });
  }
};

/* ===============================
   UPDATE SCHEDULE — CẬP NHẬT TRIP
================================*/
const updateSchedule = async (req, res) => {
  try {
    const schedule = await Schedule.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
    });

    if (!schedule)
      return res.status(404).json({ message: "Schedule not found" });

    const tripUpdate = {};

    // cập nhật giờ + giá
    if (req.body.departureTime || req.body.price) {
      const dt = new Date(schedule.departureTime); // ⭐ không convert timezone
      tripUpdate.date = dt;
      tripUpdate.price = schedule.price;
    }

    // cập nhật xe
    if (req.body.vehicle) {
      const v = await Vehicle.findById(schedule.vehicle);
      if (v) {
        tripUpdate.vehicleId = v._id;
        tripUpdate.vehicleType =
          v.type || v.vehicleType || v.name || "";
        tripUpdate.vehiclePlate = v.plateNumber || "";
        tripUpdate.driverName = v.driverName || "";
      }
    }

    if (Object.keys(tripUpdate).length > 0) {
      await Trip.updateMany({ scheduleId: schedule._id }, tripUpdate);
    }

    res.json({ message: "Schedule + Trip updated", data: schedule });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message || "Server Error" });
  }
};

/* ===============================
   DELETE SCHEDULE + TRIP
================================*/
const deleteSchedule = async (req, res) => {
  try {
    const schedule = await Schedule.findByIdAndDelete(req.params.id);

    if (!schedule)
      return res.status(404).json({ message: "Schedule not found" });

    await Trip.deleteMany({ scheduleId: schedule._id });

    res.json({ message: "Schedule + Trip deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

/* ===============================
   FORM DATA
================================*/
const getFormData = async (req, res) => {
  try {
    const routes = await Route.find().select("name startPoint endPoint _id");
    const vehicles = await Vehicle.find({ status: "Sẵn sàng" }).select(
      "plateNumber driverName type name vehicleType _id"
    );

    res.json({ routes, vehicles });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

/* ===============================
   PUBLIC SCHEDULES FOR FE
================================*/
const getPublicSchedules = async (req, res) => {
  try {
    const { from = "", to = "" } = req.query;

    const routeMatch = {};
    if (from) routeMatch.startPoint = { $regex: from, $options: "i" };
    if (to) routeMatch.endPoint = { $regex: to, $options: "i" };

    const schedules = await Schedule.find()
      .populate({
        path: "route",
        match: routeMatch,
      })
      .populate("vehicle")
      .sort({ departureTime: 1 });

    // Lọc bỏ những schedule mà route không khớp (do populate match trả về null)
    const filtered = schedules.filter((s) => s.route);

    const items = filtered.map((s) => {
      const r = s.route || {};
      const v = s.vehicle || {};

      return {
        id: String(s._id),
        pickup: r.startPoint || "",
        dropoff: r.endPoint || "",

        startPoint: r.startPoint || "",
        endPoint: r.endPoint || "",

        // Lấy thông tin xe
        vehicleType: v.type || v.vehicleType || v.name || "Limousine",

        // ✅ QUAN TRỌNG: Thêm trường distance
        distance: r.distance, 
        
        // Thêm trường route (object) để dự phòng cho logic FE
        route: r,

        duration: r.duration || "",
        priceFrom: s.price ?? null,
        departureTime: s.departureTime,
        status: s.status,
      };
    });

    return res.json({ items });
  } catch (error) {
    console.error("getPublicSchedules error:", error);
    return res.json({ items: [] });
  }
};

module.exports = {
  getSchedules,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  getFormData,
  getPublicSchedules,
};
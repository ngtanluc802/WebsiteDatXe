// backend/src/controllers/tripController.js
const Trip = require("../models/Trip");
const Route = require("../models/Route"); // 👉 dùng để lấy pickUp/dropOff từ Route

// ============ SSE HUB ==============
const seatStreams = {};

function mapSeats(trip) {
  return (trip.seats || []).map((s) => ({
    number: s.number,
    floor: s.floor,
    isBooked: !!s.isBooked,
    isHeld: !!s.isHeld,
  }));
}

async function broadcastSeats(tripId) {
  const trip = await Trip.findById(tripId).lean();
  if (!trip || !seatStreams[tripId]) return;

  const seats = mapSeats(trip);
  const payload = JSON.stringify({
    tripId: trip._id,
    totalSeats: seats.length,
    seats,
  });

  for (const res of seatStreams[tripId]) {
    res.write("event: seats\n");
    res.write(`data: ${payload}\n\n`);
  }
}

// ===================== GET locations =====================
const getTripLocations = async (req, res) => {
  try {
    const origins = await Trip.distinct("origin");
    const destinations = await Trip.distinct("destination");
    const set = new Set([
      ...origins.filter(Boolean),
      ...destinations.filter(Boolean),
    ]);
    res.json({ locations: Array.from(set) });
  } catch (err) {
    res.status(500).json({ message: "Server Error" });
  }
};

// ===================== GET trips =====================
const getTrips = async (req, res) => {
  try {
    const { origin, destination, date } = req.query;

    const day = new Date(date);
    const start = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      0,
      0,
      0
    );
    const end = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      23,
      59,
      59
    );

    const trips = await Trip.find({
      origin,
      destination,
      date: { $gte: start, $lte: end },
    });

    res.json(trips);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const createTrip = async (req, res) => {
  try {
    const trip = await Trip.create(req.body);
    res.json(trip);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ===================== SEARCH trips =====================
const searchTrips = async (req, res) => {
  try {
    const { from, to, date, seats } = req.body;

    if (!from || !to || !date) {
      return res.status(400).json({ message: "from, to, date là bắt buộc" });
    }

    const day = new Date(date);
    const start = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      0,
      0,
      0
    );
    const end = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      23,
      59,
      59
    );

    let trips = await Trip.find({
      origin: from,
      destination: to,
      date: { $gte: start, $lte: end },
    }).lean();

    if (seats) {
      trips = trips.filter((trip) => {
        const available = (trip.seats || []).filter((s) => !s.isBooked).length;
        return available >= Number(seats);
      });
    }

    // trả thêm snapshot loại xe / biển số / tài xế cho FE dùng
    res.json({ items: trips });
  } catch (err) {
    res.status(500).json({ message: "Server Error" });
  }
};

// ===================== GET seatmap =====================
const getTripSeats = async (req, res) => {
  try {
    const trip = await Trip.findById(req.params.id).lean();
    if (!trip) return res.status(404).json({ message: "Trip not found" });

    const seats = mapSeats(trip);

    res.json({
      tripId: trip._id,
      totalSeats: seats.length,
      seats,
    });
  } catch (err) {
    res.status(500).json({ message: "Server Error" });
  }
};

// ===================== STREAM seats =====================
const streamTripSeats = async (req, res) => {
  const tripId = req.params.id;

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  if (res.flushHeaders) res.flushHeaders();

  if (!seatStreams[tripId]) seatStreams[tripId] = new Set();
  seatStreams[tripId].add(res);

  broadcastSeats(tripId).catch(console.error);

  req.on("close", () => {
    seatStreams[tripId].delete(res);
    res.end();
  });
};

// ===================== GET trip detail (timeline) =====================
const getTripById = async (req, res) => {
  try {
    const trip = await Trip.findById(req.params.id).lean();
    if (!trip) return res.status(404).json({ message: "Trip not found" });

    res.json({ trip });
  } catch (err) {
    res.status(500).json({ message: "Server Error" });
  }
};

// ===================== GET pickUp/dropOff for a trip =====================
const getTripPickDrop = async (req, res) => {
  try {
    const { id } = req.params;

    const trip = await Trip.findById(id).lean();
    if (!trip) {
      return res.status(404).json({ message: "Trip not found" });
    }

    let pickUpPoints = [];
    let dropOffPoints = [];

    // Nếu Trip có sẵn field này thì ưu tiên dùng
    if (Array.isArray(trip.pickUpPoints)) {
      pickUpPoints = trip.pickUpPoints;
    }
    if (Array.isArray(trip.dropOffPoints)) {
      dropOffPoints = trip.dropOffPoints;
    }

    // Nếu chưa có trên Trip, lấy từ Route tương ứng
    if (!pickUpPoints.length && !dropOffPoints.length) {
      let route = null;

      if (trip.routeId) {
        route = await Route.findById(trip.routeId).lean();
      } else if (trip.origin && trip.destination) {
        route = await Route.findOne({
          startPoint: trip.origin,
          endPoint: trip.destination,
        }).lean();
      }

      if (route) {
        pickUpPoints = route.pickUpPoints || [];
        dropOffPoints = route.dropOffPoints || [];
      }
    }

    return res.json({
      pickUpPoints,
      dropOffPoints,
    });
  } catch (err) {
    console.error("getTripPickDrop error:", err);
    return res.status(500).json({ message: "Server Error" });
  }
};

module.exports = {
  getTrips,
  createTrip,
  searchTrips,
  getTripLocations,
  getTripSeats,
  streamTripSeats,
  broadcastSeats,
  getTripById,
  getTripPickDrop, // 👉 export thêm
};

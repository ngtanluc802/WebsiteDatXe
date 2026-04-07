const mongoose = require("mongoose");

const seatSchema = new mongoose.Schema({
  number: { type: String, required: true },
  floor: { type: String, enum: ["BOTTOM", "TOP"], default: "BOTTOM" },
  isBooked: { type: Boolean, default: false },
  isHeld: { type: Boolean, default: false },
  holdExpires: { type: Date, default: null },
});

const timelineItemSchema = new mongoose.Schema({
  time: String,
  place: String,
  address: String,
});

const tripSchema = new mongoose.Schema(
  {
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Schedule",
      required: true,
    },

    origin: String,
    destination: String,
    date: Date,
    price: Number,
    seats: [seatSchema],

    // snapshot thông tin xe để FE dùng
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: "Vehicle" },
    vehicleType: String,
    vehiclePlate: String,
    driverName: String,

    timeline: [timelineItemSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Trip", tripSchema);

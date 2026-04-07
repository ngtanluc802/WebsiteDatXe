// backend/src/controllers/bookingController.js
const mongoose = require("mongoose"); // <--- THÊM DÒNG NÀY ĐỂ ÉP KIỂU ID
const Booking = require("../models/Booking");
const Trip = require("../models/Trip");
const BookingHold = require("../models/BookingHold");
const Invoice = require("../models/Invoice");
const { broadcastSeats } = require("./tripController");

// Helper: sinh mã vé từ _id
function generateCodeFromId(id) {
  return "FB" + String(id).slice(-6).toUpperCase();
}

/**
 * Helper chính: tạo booking + hóa đơn từ 1 holdId
 */
async function createBookingFromHold(holdId) {
  console.log("--------------------------------------------------------");
  console.log(">>> [BOOKING DEBUG] Bắt đầu xử lý holdId:", holdId);
  
  try {
    // 1) ÉP KIỂU AN TOÀN: Chuyển String sang ObjectId
    if (!mongoose.Types.ObjectId.isValid(holdId)) {
        console.error(">>> [BOOKING ERROR] ID không hợp lệ:", holdId);
        return { ok: false, message: "ID không hợp lệ" };
    }
    const objectId = new mongoose.Types.ObjectId(holdId);

    // 2) Tìm BookingHold
    const hold = await BookingHold.findById(objectId);
    
    // Log xem có tìm thấy không
    if (!hold) {
      console.error(">>> [BOOKING ERROR] Không tìm thấy BookingHold trong DB! (Có thể đã hết hạn và bị xóa?)");
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Không tìm thấy BookingHold",
      };
    } else {
        console.log(">>> [BOOKING DEBUG] Tìm thấy Hold. Status hiện tại:", hold.status);
    }

    // 3) Nếu đã COMPLETED rồi thì không tạo lại booking,
    //    nhưng nếu thiếu invoice thì tạo bổ sung.
    if (hold.status === "COMPLETED") {
      console.log(">>> [BOOKING DEBUG] Hold này đã hoàn thành trước đó.");
      const seatCodes = hold.seats.map((s) => String(s).padStart(2, "0"));

      const bookings = await Booking.find({
        userId: hold.userId,
        tripId: hold.tripId,
        seatNumber: { $in: seatCodes },
      }).sort({ createdAt: 1 });

      // tìm invoice cũ
      let invoice = await Invoice.findOne({
        user: hold.userId,
        tripId: hold.tripId,
        totalPrice: hold.total || 0,
      });

      // nếu chưa có thì tạo mới
      if (!invoice) {
        invoice = await Invoice.create({
          user: hold.userId,
          tripId: hold.tripId,
          seats: seatCodes,
          totalPrice: hold.total || 0,
          status: "Đã thanh toán",
        });
      }

      return {
        ok: true,
        code: "ALREADY_DONE",
        bookings,
        invoice,
      };
    }

    // 4) Nếu chưa COMPLETED thì mới check hết hạn
    // Lưu ý: Nếu VNPAY trả về trễ quá thì vẫn cho qua (tùy logic bạn chọn)
    // Ở đây mình tạm comment check expire để đảm bảo thanh toán rồi là phải có vé
    /*
    if (hold.expiredAt < Date.now()) {
      if (hold.status !== "EXPIRED") {
        hold.status = "EXPIRED";
        await hold.save();
      }
      return {
        ok: false,
        code: "EXPIRED",
        message: "Hold đã hết hạn",
      };
    }
    */

    // 5) Check Status
    if (hold.status !== "HOLD") {
       console.error(">>> [BOOKING ERROR] Status không phải HOLD. Hiện tại là:", hold.status);
       return {
        ok: false,
        code: "INVALID_STATUS",
        message: "Hold đã xử lý hoặc không hợp lệ",
      };
    }

    // 6) CHUẨN HÓA GHẾ "01", "02", ...
    const seatCodes = hold.seats.map((s) => String(s).padStart(2, "0"));
    console.log(">>> [BOOKING DEBUG] Tiến hành book các ghế:", seatCodes);

    // 7) Đánh dấu ghế BOOKED trong Trip
    const updateOps = seatCodes.map((code) => ({
      updateOne: {
        filter: { _id: hold.tripId, "seats.number": code }, // số ghế là Number trong Trip
        update: {
          $set: {
            "seats.$.isBooked": true,
            "seats.$.isHeld": false,
            "seats.$.holdExpires": null,
          },
        },
      },
    }));

    await Trip.bulkWrite(updateOps);

    // 8) Tạo booking thật cho từng ghế
    const bookings = [];
    for (let code of seatCodes) {
      let booking = await Booking.create({
        tripId: hold.tripId,
        userId: hold.userId,
        name: hold.customer.fullName,
        phone: hold.customer.phone,
        seatNumber: code,
      });

      booking.bookingCode = generateCodeFromId(booking._id);
      await booking.save();
      bookings.push(booking);
    }

    // 9) Tạo HÓA ĐƠN
    const invoice = await Invoice.create({
      user: hold.userId,
      tripId: hold.tripId,
      seats: seatCodes,
      totalPrice: hold.total || 0,
      status: "Đã thanh toán",
    });

    // 10) Cập nhật trạng thái hold -> COMPLETED
    hold.status = "COMPLETED";
    await hold.save();
    console.log(">>> [BOOKING DEBUG] Đã cập nhật Hold status = COMPLETED");

    // 11) Bắn realtime sơ đồ ghế
    await broadcastSeats(hold.tripId);
    console.log(">>> [BOOKING SUCCESS] Hoàn tất!");

    return {
      ok: true,
      code: "CREATED",
      bookings,
      invoice,
    };
  } catch (error) {
    console.error(">>> [BOOKING CRASH] Lỗi nghiêm trọng trong createBookingFromHold:", error);
    return { ok: false, message: error.message };
  }
}

// =====================================
//  Route: Tạo booking + hóa đơn sau thanh toán
// POST /api/bookings { holdId }
// =====================================
exports.createBooking = async (req, res) => {
  try {
    const { holdId } = req.body;

    if (!holdId) {
      return res.status(400).json({ error: "Thiếu holdId" });
    }

    const result = await createBookingFromHold(holdId);

    if (!result.ok) {
      // Lỗi nghiệp vụ (hết hạn, sai trạng thái, không tìm thấy)
      if (result.code === "NOT_FOUND") {
        return res.status(404).json({ error: result.message });
      }
      if (result.code === "EXPIRED") {
        return res.status(400).json({ error: result.message });
      }
      if (result.code === "INVALID_STATUS") {
        return res.status(400).json({ error: result.message });
      }
      // fallback
      return res
        .status(400)
        .json({ error: result.message || "Không thể tạo booking" });
    }

    // Thành công hoặc đã tạo trước đó
    return res.json({
      ok: true,
      code: result.code, // "CREATED" hoặc "ALREADY_DONE"
      bookings: result.bookings,
      invoice: result.invoice,
    });
  } catch (err) {
    console.error("Lỗi createBooking:", err);
    res.status(500).json({ error: "Lỗi server khi tạo booking" });
  }
};

// =====================================
//  Lịch sử mua vé của user
// GET /api/bookings/me
// =====================================
exports.getMyBookings = async (req, res) => {
  try {
    const userId = req.user.id;

    const list = await Booking.find({ userId })
      .populate("tripId")
      .sort({ createdAt: -1 });

    const items = list.map((b) => {
      const t = b.tripId || {};
      const from = t.origin || "";
      const to = t.destination || "";
      const tripDate = t.date instanceof Date ? t.date : b.createdAt;
      const time =
        tripDate instanceof Date ? tripDate.toTimeString().slice(0, 5) : "";

      const code =
        b.bookingCode && b.bookingCode.length > 0
          ? b.bookingCode
          : generateCodeFromId(b._id);

      return {
        id: b._id,
        code,
        from,
        to,
        date: tripDate,
        time,
        seat: b.seatNumber,
        status: "PAID",
        createdAt: b.createdAt,
      };
    });

    res.json(items);
  } catch (err) {
    console.error("getMyBookings error:", err);
    res.status(500).json({ message: "Lỗi server khi lấy lịch sử vé" });
  }
};

// =====================================
//  Tra cứu 1 vé theo mã
// GET /api/bookings/lookup?code=FBXXXXXX
// =====================================
exports.lookupMyBooking = async (req, res) => {
  try {
    const userId = req.user.id;
    const { code } = req.query;

    if (!code) {
      return res.status(400).json({ message: "Vui lòng nhập mã vé" });
    }

    const normalized = String(code).trim().toUpperCase();

    let booking = await Booking.findOne({
      userId,
      bookingCode: normalized,
    }).populate("tripId");

    if (!booking && normalized.startsWith("FB")) {
      const suffix = normalized.slice(-6);
      const list = await Booking.find({ userId }).populate("tripId");
      booking = list.find(
        (b) => generateCodeFromId(b._id) === "FB" + suffix
      );
    }

    if (!booking) {
      return res.status(404).json({ message: "Không tìm thấy vé" });
    }

    const t = booking.tripId || {};
    const from = t.origin || "";
    const to = t.destination || "";
    const tripDate = t.date instanceof Date ? t.date : booking.createdAt;
    const time =
      tripDate instanceof Date ? tripDate.toTimeString().slice(0, 5) : "";

    const item = {
      id: booking._id,
      code:
        booking.bookingCode && booking.bookingCode.length > 0
          ? booking.bookingCode
          : generateCodeFromId(booking._id),
      from,
      to,
      date: tripDate,
      time,
      seat: booking.seatNumber,
      status: "PAID",
      createdAt: booking.createdAt,
    };

    return res.json(item);
  } catch (err) {
    console.error("lookupMyBooking error:", err);
    res.status(500).json({ message: "Lỗi server khi tra cứu vé" });
  }
};

// Export helper cho controller thanh toán dùng (nếu cần)
exports.createBookingFromHold = createBookingFromHold;
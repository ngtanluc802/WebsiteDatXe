const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const connectDB = require("./config/db");
const { cleanExpiredHolds } = require("./jobs/holdCleaner");
const contactRoutes = require("./routes/contactRoutes");
const vnpayRoutes = require("./routes/vnpayRoutes"); // Đã import
const chatRoutes = require("./routes/chatRoutes");


// Fix fetch cho Node cũ (nếu dùng Node 18+ thì không cần dòng này)
const fetch = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));

dotenv.config();
connectDB();

// Job dọn hold hết hạn
setInterval(cleanExpiredHolds, 10 * 1000);

const app = express();

// CORS Config: Cho phép mọi nguồn (hoặc cụ thể domain FE của bạn)
app.use(cors({
    origin: "*", // Trong production nên đổi thành domain cụ thể
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true
}));

// Body parser (Tăng limit để upload ảnh nếu cần)
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// ====== ROUTES API ======
app.use("/api/trips", require("./routes/tripRoutes"));
app.use("/api/bookings", require("./routes/bookingRoutes"));
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/staff", require("./routes/staffRoutes"));
app.use("/api/vehicles", require("./routes/vehicleRoutes"));
app.use("/api/routes", require("./routes/routeRoutes"));
app.use("/api/schedules", require("./routes/scheduleRoutes"));
app.use("/api/invoices", require("./routes/invoiceRoutes"));
app.use("/api/news", require("./routes/newsRoutes"));
app.use("/api/promotions", require("./routes/promotionRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/payment-transactions", require("./routes/paymentTransactionRoutes"));
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/contact", contactRoutes);
app.use("/api/chat", chatRoutes);


//  Route VNPAY (Quan trọng)
app.use("/api/vnpay", vnpayRoutes);

// ====== REALTIME SOCKET.IO ======
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

// --- Phần Logic Map Realtime (Giữ nguyên) ---
const ORS_API_KEY = process.env.ORS_API_KEY;

async function getRealRoute(start, end) {
  if (!ORS_API_KEY) {
    // console.warn(" [Realtime] Thiếu ORS_API_KEY, bỏ qua load map.");
    return [];
  }
  try {
    const url = `https://api.openrouteservice.org/v2/directions/driving-car?api_key=${ORS_API_KEY}&start=${start.lng},${start.lat}&end=${end.lng},${end.lat}`;
    const res = await fetch(url);
    const data = await res.json();

    if (!data.features || !data.features[0]) return [];

    return data.features[0].geometry.coordinates.map(([lng, lat]) => [
      lat,
      lng,
    ]);
  } catch (err) {
    console.error(" [Realtime] Lỗi API ORS:", err.message);
    return [];
  }
}

const routesDemo = [
  {
    plateNumber: "51B-12345",
    from: "Bến xe Miền Tây",
    to: "Bến xe Cần Thơ",
    start: { lat: 10.762622, lng: 106.660172 },
    end: { lat: 10.045162, lng: 105.7469 },
  },
  {
    plateNumber: "51B-67890",
    from: "Bến xe Miền Đông",
    to: "Bến xe Vũng Tàu",
    start: { lat: 10.801758, lng: 106.712081 },
    end: { lat: 10.345997, lng: 107.084259 },
  },
  {
    plateNumber: "65B-43210",
    from: "Bến xe Cần Thơ",
    to: "Bến xe Châu Đốc",
    start: { lat: 10.045162, lng: 105.7469 },
    end: { lat: 10.688771, lng: 105.118012 },
  },
];

let routeData = [];

// Load map async
(async () => {
  if(ORS_API_KEY) {
      console.log("📡 [Realtime] Đang tải lộ trình mẫu...");
      routeData = await Promise.all(
        routesDemo.map(async (r) => {
          const path = await getRealRoute(r.start, r.end);
          return { ...r, path };
        })
      );
      console.log(`🚍 [Realtime] Đã tải xong ${routeData.length} tuyến đường.`);
  }
})();

io.on("connection", (socket) => {
  // console.log("🟢 Client Realtime kết nối:", socket.id);
  socket.emit("routeList", routeData);
  socket.on("disconnect", () => {});
});

const positions = {};
const startEmitting = () => {
  if (routeData.length === 0 && ORS_API_KEY) {
    setTimeout(startEmitting, 3000);
    return;
  }

//   console.log("🚗 [Realtime] Bắt đầu mô phỏng xe chạy...");

  setInterval(() => {
    routeData.forEach((bus) => {
      const totalPoints = bus.path?.length || 0;
      if (totalPoints === 0) return;

      if (!positions[bus.plateNumber]) positions[bus.plateNumber] = 0;
      const currentIndex = positions[bus.plateNumber];
      const point = bus.path[currentIndex];

      if (point) {
        io.emit("busLocation", {
          plateNumber: bus.plateNumber,
          currentLat: point[0],
          currentLng: point[1],
          from: bus.from,
          to: bus.to,
          speed: (Math.random() * 20 + 40).toFixed(1),
        });
      }

      positions[bus.plateNumber] = (currentIndex + 8) % totalPoints;
    });
  }, 2000);
};

if(ORS_API_KEY) {
    setTimeout(startEmitting, 5000);
}

const PORT = process.env.PORT || 5001;
server.listen(PORT, () =>
  console.log(`🚀 Server running on port ${PORT}`)
);
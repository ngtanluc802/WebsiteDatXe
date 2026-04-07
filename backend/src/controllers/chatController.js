const Trip = require("../models/Trip");
const Booking = require("../models/Booking");
const Invoice = require("../models/Invoice");
const News = require("../models/News");

/* ================== UTILS ================== */
function normalize(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAny(m, keys) {
  return keys.some((k) => m.includes(k));
}

function maskPhone(phone) {
  const p = String(phone || "").replace(/\D/g, "");
  if (p.length < 6) return phone || "";
  return `${p.slice(0, 3)}****${p.slice(-3)}`;
}

// escape regex special chars
function escapeRegExp(s) {
  return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// FB + 6-8 ky tu chu/so (VD: FB12ABCD, FBE5022B)
function extractTicketCode(message) {
  const raw = String(message || "").trim();
  const m = raw.match(/\bfb[a-z0-9]{6,8}\b/i);
  return m ? m[0].toUpperCase() : null;
}

// "chọn chuyến 1" | "chuyen 1" | "chuyến 1" | "1"
function extractSelectIndex(message) {
  const m = normalize(message);

  const m1 = m.match(/(?:chon|chọn)\s*(?:chuyen|chuyến)\s*(\d{1,2})/);
  if (m1) return Number(m1[1]);

  const m2 = m.match(/(?:chuyen|chuyến)\s*(\d{1,2})/);
  if (m2) return Number(m2[1]);

  // nếu user chỉ gõ "1" / "2" ...
  const m3 = m.match(/^\s*(\d{1,2})\s*$/);
  if (m3) return Number(m3[1]);

  return null;
}

/**
 * Parse ngày đi:
 * - "hôm nay", "ngày mai"
 * - "YYYY-MM-DD"
 * - "dd/mm" hoặc "dd/mm/yyyy"
 */
function extractDate(message) {
  const raw = String(message || "");
  const m = normalize(raw);

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (m.includes("hom nay") || m.includes("hôm nay")) return today;

  if (m.includes("ngay mai") || m.includes("ngày mai")) {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return d;
  }

  // YYYY-MM-DD
  const iso = raw.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const y = Number(iso[1]);
    const mm = Number(iso[2]) - 1;
    const dd = Number(iso[3]);
    const d = new Date(y, mm, dd);
    if (!Number.isNaN(d.getTime())) return d;
  }

  // dd/mm[/yyyy]
  const dm = raw.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{4}))?\b/);
  if (dm) {
    const dd = Number(dm[1]);
    const mm = Number(dm[2]) - 1;
    const y = dm[3] ? Number(dm[3]) : now.getFullYear();
    const d = new Date(y, mm, dd);
    if (!Number.isNaN(d.getTime())) return d;
  }

  // "ngày 16/12" (có thể thiếu năm)
  const dayMonth = m.match(/\bngay\s*(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?:\s*[\/\-]\s*(\d{4}))?\b/i);
  if (dayMonth) {
    const dd = Number(dayMonth[1]);
    const mm = Number(dayMonth[2]) - 1;
    const y = dayMonth[3] ? Number(dayMonth[3]) : now.getFullYear();
    const d = new Date(y, mm, dd);
    if (!Number.isNaN(d.getTime())) return d;
  }

  // "ngày 16" (tự hiểu tháng hiện tại; nếu đã qua thì nhảy tháng sau)
  const onlyDay = m.match(/\bngay\s*(\d{1,2})\b/i);
  if (onlyDay) {
    const dd = Number(onlyDay[1]);
    let y = now.getFullYear();
    let mm = now.getMonth();
    let d = new Date(y, mm, dd);

    if (d < today) {
      mm += 1;
      if (mm > 11) {
        mm = 0;
        y += 1;
      }
      d = new Date(y, mm, dd);
    }
    if (!Number.isNaN(d.getTime())) return d;
  }

  return null;
}

function toISODate(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}
function endOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function countAvailableSeats(trip) {
  const now = new Date();
  return (trip.seats || []).filter((s) => {
    if (s.isBooked) return false;
    if (s.isHeld && s.holdExpires && new Date(s.holdExpires) > now) return false;
    return true;
  }).length;
}

/* ================== WIZARD ================== */
const STAGES = [
  { id: 0, name: "Trang chủ", next: 1, route: "/" },
  { id: 1, name: "Tìm chuyến", next: 2, route: "/search" },
  { id: 2, name: "Danh sách chuyến", next: 3, route: "/schedule" },
  { id: 3, name: "Nhập thông tin khách hàng", next: 4, route: "/select-seat" },
  { id: 4, name: "Chọn ghế", next: 5, route: "/select-seat" },
  { id: 5, name: "Thanh toán & xác nhận vé", next: null, route: "/payment" },
];

function clampStageId(stageId) {
  const n = Number(stageId);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(n, 5));
}

// FE gui context.stageIdx, fallback stage
function readStageId(req) {
  const fromContext = req?.body?.context?.stageIdx;
  const fromBody = req?.body?.stage;
  return clampStageId(
    Number.isFinite(Number(fromContext)) ? Number(fromContext) : Number(fromBody)
  );
}

function wizardReply(stageId, extraText = "") {
  const s = STAGES[clampStageId(stageId)];
  const next = s.next === null ? null : STAGES[s.next];

  return (
    (next
      ? `Bước tiếp theo: ${next.name} (bạn gõ "tiếp theo" nha).\nGợi ý trang: ${next.route}`
      : `Bạn đang ở bước cuối. Gõ "reset" để bắt đầu lại.`)
  );
}

function buildActionsForStage(stageId) {
  const next = STAGES[clampStageId(stageId)]?.next ?? null;
  const nextStage = next === null ? null : STAGES[next];

  const actions = [
    { label: "Đi tới Tìm chuyến", href: "/search" },
    { label: "Đi tới Chọn ghế", href: "/select-seat" },
  ];

  if (nextStage?.route) actions.push({ label: "Đi tới bước tiếp theo", href: nextStage.route });
  return actions;
}

/* ================== REAL DATA: LOCATIONS ================== */
let _locCache = { expiresAt: 0, list: [] }; // [{ raw, norm }]

async function getKnownLocations() {
  const now = Date.now();
  if (_locCache.list.length && _locCache.expiresAt > now) return _locCache.list;

  const [origins, destinations] = await Promise.all([
    Trip.distinct("origin"),
    Trip.distinct("destination"),
  ]);

  const rawList = [...new Set([...(origins || []), ...(destinations || [])])]
    .filter(Boolean)
    .map((x) => String(x).trim())
    .filter((x) => x.length > 0);

  const list = rawList.map((raw) => ({ raw, norm: normalize(raw) }));
  _locCache = { expiresAt: now + 60 * 1000, list };
  return list;
}



// Parse tuyen (match dai -> ngan)
async function extractRoute(message) {
  const raw = String(message || "");
  let m = normalize(raw);

  // CẮT phần ngày/giờ ở cuối để route dễ match
  m = m.replace(/\b(ngay|ngày|hom nay|hôm nay|ngay mai|ngày mai)\b.*$/i, "").trim();
  m = m.replace(/\b(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{4})?|\d{4}-\d{1,2}-\d{1,2})\b.*$/i, "").trim();

  const known = await getKnownLocations();

  // 1) match theo DB
  if (known && known.length) {
    const sorted = [...known].sort((a, b) => b.norm.length - a.norm.length);
    const found = [];

    for (const loc of sorted) {
      if (loc.norm && m.includes(loc.norm)) {
        if (!found.some((x) => x.norm === loc.norm)) found.push(loc);
        if (found.length >= 2) break;
      }
    }

    if (found.length >= 2) return { from: found[0].raw, to: found[1].raw };
  }

  // 2) fallback: A đi B / A đến B
  const mm2 = m.match(/(?:tu|từ)?\s*(.+?)\s*(?:di|đi|den|đến|toi|tới)\s*(.+)$/);
  if (!mm2) return { from: null, to: null };

  return { from: mm2[1]?.trim() || null, to: mm2[2]?.trim() || null };
}


/* ================== TRIP SEARCH (GIỐNG /api/trips/search) ================== */
async function searchTripsLikeApi({ from, to, dateISO, limit = 10 }) {
  const d = new Date(dateISO);
  if (Number.isNaN(d.getTime())) return [];

  const min = startOfDay(d);
  const max = endOfDay(d);

  const fromRx = new RegExp(escapeRegExp(from), "i");
  const toRx = new RegExp(escapeRegExp(to), "i");

  const trips = await Trip.find({
    date: { $gte: min, $lte: max },
    $or: [
      { origin: fromRx, destination: toRx },
      { from: fromRx, to: toRx },
    ],
  })
    .sort({ date: 1 })
    .limit(limit)
    .lean();

  return trips.map((t) => {
    const free = countAvailableSeats(t);
    return {
      _id: String(t._id),
      origin: t.origin ?? t.from,
      destination: t.destination ?? t.to,
      date: t.date,
      price: t.price ?? 0,
      freeSeats: free,
    };
  });
}


/* ================== INTENT ================== */
function detectIntent(message, contextTemp) {
  const m = normalize(message);

  if (extractTicketCode(message)) return "LOOKUP_BY_CODE";

  if (hasAny(m, ["reset", "lam lai", "dat lai", "bat dau lai"])) return "RESET";
  if (hasAny(m, ["tiep theo", "next", "qua buoc", "buoc tiep"])) return "NEXT";

  //  ƯU TIÊN: nếu đang có tuyến trong context và user nhập ngày -> tiếp tục TRIP_PRICE
  if (contextTemp?.from && contextTemp?.to) {
    const d = extractDate(message);
    if (d) return "TRIP_PRICE";
  }

  // chọn chuyến nếu đang có list trong context
  if (contextTemp?.trips?.length) {
    const pick = extractSelectIndex(message);
    if (pick) return "SELECT_TRIP";
  }

  if (
    hasAny(m, [
      "gia",
      "bao nhieu tien",
      "bao nhieu",
      "ve bao nhieu",
      "gia ve",
      "ghe trong",
      "con ghe",
      "còn ghế",
      "ghế trống",
    ])
  ) {
    return "TRIP_PRICE";
  }

  if (
    hasAny(m, [
      "tim chuyen",
      "search",
      "tra cuu chuyen",
      "lich trinh",
      "danh sach chuyen",
    ])
  ) {
    return "SEARCH_TRIP";
  }

  if (hasAny(m, ["tra cuu", "ma ve", "don hang", "lookup", "order", "ticket"]))
    return "LOOKUP";

  if (hasAny(m, ["hoa don", "invoice", "bill"])) return "INVOICE";

  if (hasAny(m, ["tin tuc", "khuyen mai", "news", "promotion"])) return "NEWS";

  return "UNKNOWN";
}

/* ================== REPLY ================== */
async function reply(req, intent, stageId, message) {
  const cur = clampStageId(stageId);
  const ctxTemp = req?.body?.context?.temp || {};

  switch (intent) {
    case "RESET":
      return {
        stage: 0,
        reply: wizardReply(0, "Đã đặt lại luồng đặt vé."),
        navigate: { href: "/" },
        context: { temp: {} },
      };

    case "NEXT": {
      const nextStage = STAGES[cur].next ?? cur;
      return {
        stage: nextStage,
        reply: wizardReply(nextStage, "Chuyển sang bước tiếp theo."),
        navigate: STAGES[nextStage]?.route ? { href: STAGES[nextStage].route } : null,
        // giữ temp để không mất ngữ cảnh
        context: { temp: ctxTemp },
      };
    }

    case "LOOKUP_BY_CODE": {
      const code = extractTicketCode(message);
      if (!code) {
        return {
          stage: cur,
          reply:
            'Bạn gửi lại giúp mình mã vé dạng "FBxxxxxx".\nVí dụ: FB12ABCD\n\n' +
            wizardReply(cur),
          context: { temp: ctxTemp },
        };
      }

      //  1) tìm trực tiếp theo bookingCode (case-insensitive)
      let booking = await Booking.findOne({
        bookingCode: new RegExp(`^${code}$`, "i"),
      })
        .populate("tripId")
        .lean();

      //  2) fallback: nếu DB thiếu bookingCode nhưng UI đang hiện mã từ _id (FB + last6)
      if (!booking && code.startsWith("FB")) {
        const suffix = code.slice(-6).toUpperCase();

        const list = await Booking.find(
          {},
          { _id: 1, tripId: 1, name: 1, phone: 1, seatNumber: 1, bookingCode: 1 }
        )
          .populate("tripId")
          .lean();

        booking = list.find((b) => ("FB" + String(b._id).slice(-6).toUpperCase()) === "FB" + suffix);
      }

      if (!booking) {
        return {
          stage: cur,
          reply:
            `Mình đã nhận được mã vé ${code}.\n` +
            "Nhưng hiện tại chưa tìm thấy vé này trong hệ thống.\n" +
            "Bạn kiểm tra lại mã vé hoặc gửi thêm SĐT đặt vé để mình tra cứu kỹ hơn.\n\n" +
            wizardReply(cur),
          context: { temp: ctxTemp },
        };
      }

      const trip = booking.tripId || {};
      const tripLine =
        trip?.origin && trip?.destination
          ? `Tuyến: ${trip.origin} -> ${trip.destination}\n`
          : "";
      const dateLine = trip?.date
        ? `Giờ chạy: ${new Date(trip.date).toLocaleString("vi-VN")}\n`
        : "";
      const seatLine = booking.seatNumber ? `Ghế: ${booking.seatNumber}\n` : "";
      const nameLine = booking.name ? `Tên: ${booking.name}\n` : "";
      const phoneLine = booking.phone ? `SĐT: ${maskPhone(booking.phone)}\n` : "";

      return {
        stage: cur,
        reply:
          `Kết quả tra cứu vé ${code}:\n\n` +
          nameLine +
          phoneLine +
          tripLine +
          dateLine +
          seatLine +
          `\nNếu muốn tiếp tục theo luồng, bạn gõ "tiếp theo".\n\n` +
          wizardReply(cur),
        context: { temp: ctxTemp },
      };
    }

    // USER CHỌN CHUYẾN (chọn chuyến 1 / chuyến 1 / 1)
    case "SELECT_TRIP": {
      const pick = extractSelectIndex(message);
      const trips = Array.isArray(ctxTemp?.trips) ? ctxTemp.trips : [];
      const idx = (pick || 0) - 1;

      const chosen = trips[idx];
      if (!chosen) {
        return {
          stage: 2,
          reply:
            "Số chuyến không hợp lệ. Bạn gõ lại kiểu: chọn chuyến 1\n\n" +
            wizardReply(2),
          context: { temp: ctxTemp },
        };
      }

      const tripId = chosen._id;
      // merge để khỏi mất from/to/dateISO trong temp
      const mergedTemp = { ...ctxTemp, tripId };

      return {
        stage: 3,
        reply:
          `Mình đã ghi nhận bạn chọn chuyến số ${pick}.\n` +
          "Giờ mình chuyển qua bước nhập thông tin khách hàng và chọn ghế.\n\n" +
          wizardReply(3),
        navigate: { href: `/select-seat?tripId=${encodeURIComponent(tripId)}` },
        context: { temp: mergedTemp },
      };
    }

    // GIÁ / GHẾ TRỐNG: hỏi ngày nếu thiếu, đủ thì search theo ngày
    case "TRIP_PRICE": {
      let { from, to } = await extractRoute(message);
      if (!from && ctxTemp?.from) from = ctxTemp.from;
      if (!to && ctxTemp?.to) to = ctxTemp.to;

      if (!from || !to) {
        return {
          stage: cur,
          reply:
            "Bạn cho mình rõ điểm đi và điểm đến.\n" +
            "Ví dụ:\n" +
            "- gia ve Da Nang di Da Lat\n" +
            "- ghe trong Da Nang toi Da Lat\n\n" +
            wizardReply(cur),
          context: { temp: {} },
        };
      }

      let date = extractDate(message);
      if (!date) {
        return {
          stage: cur,
          reply:
            `Bạn đi tuyến ${from} -> ${to} vào ngày nào?\n` +
            wizardReply(cur),
          context: { temp: { ...ctxTemp, from, to } },
        };
      }

      const dateISO = toISODate(date);
      const trips = await searchTripsLikeApi({ from, to, dateISO, limit: 10 });

      if (!trips.length) {
        return {
          stage: cur,
          reply:
            `Hiện chưa có chuyến ${from} -> ${to} vào ngày ${dateISO}.\n\n` +
            wizardReply(cur),
          context: { temp: { ...ctxTemp, from, to, dateISO, trips: [] } },
        };
      }

      const text = trips
        .map((t, i) => {
          return (
            `${i + 1}) ${t.origin} -> ${t.destination}\n` +
            `${t.date ? new Date(t.date).toLocaleString("vi-VN") : "N/A"}\n` +
            `${Number(t.price || 0).toLocaleString("vi-VN")}đ\n` +
            `Ghế trống: ${t.freeSeats}`
          );
        })
        .join("\n\n");

      return {
        stage: 2,
        reply:
          `Thông tin chuyến ${from} -> ${to} (ngày ${dateISO}):\n\n` +
          `${text}\n\n` +
          `Bạn có thể gõ: chọn chuyến 1\n\n` +
          wizardReply(2),
        navigate: {
          href: `/schedule?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${encodeURIComponent(dateISO)}`,
        },
        context: { temp: { ...ctxTemp, from, to, dateISO, trips } },
      };
    }

    // TÌM CHUYẾN: cũng hỏi ngày nếu thiếu (giống TRIP_PRICE)
    case "SEARCH_TRIP": {
      let { from, to } = await extractRoute(message);
      if (!from && ctxTemp?.from) from = ctxTemp.from;
      if (!to && ctxTemp?.to) to = ctxTemp.to;

      if (!from || !to) {
        return {
          stage: 1,
          reply:
            'Bạn muốn tìm chuyến tuyến nào? Gõ kiểu: "tìm chuyến Da Nang đi Da Lat".\n\n' +
            wizardReply(1),
          navigate: { href: "/search" },
          context: { temp: {} },
        };
      }

      let date = extractDate(message);
      if (!date) {
        return {
          stage: 1,
          reply:
            `Bạn đi tuyến ${from} -> ${to} vào ngày nào?\n` +
            `Bạn có thể nhập: hôm nay / ngày mai / 20/10 / 2025-12-20\n\n` +
            wizardReply(1),
          navigate: { href: "/search" },
          context: { temp: { ...ctxTemp, from, to } },
        };
      }

      const dateISO = toISODate(date);
      const trips = await searchTripsLikeApi({ from, to, dateISO, limit: 10 });

      if (!trips.length) {
        return {
          stage: 1,
          reply:
            `Chưa có chuyến ${from} -> ${to} vào ngày ${dateISO}.\n\n` +
            wizardReply(1),
          navigate: { href: "/search" },
          context: { temp: { ...ctxTemp, from, to, dateISO, trips: [] } },
        };
      }

      const lines = trips
        .map((t, i) => {
          return `${i + 1}) ${t.origin} -> ${t.destination} | ${new Date(t.date).toLocaleString("vi-VN")} | ${Number(t.price || 0).toLocaleString("vi-VN")}đ | ghe trong: ${t.freeSeats}`;
        })
        .join("\n");

      return {
        stage: 2,
        reply:
          `Danh sách chuyến ${from} -> ${to} (ngày ${dateISO}):\n` +
          `${lines}\n\n` +
          `Bạn có thể gõ: chọn chuyến 1\n\n` +
          wizardReply(2),
        navigate: {
          href: `/schedule?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${encodeURIComponent(dateISO)}`,
        },
        context: { temp: { ...ctxTemp, from, to, dateISO, trips } },
      };
    }

    case "LOOKUP":
      return {
        stage: cur,
        reply:
          'Để tra cứu nhanh, bạn gửi mã vé (FBxxxxxx) hoặc SĐT đặt vé.\n' +
          'Ví dụ: "tra cứu FB12ABCD" hoặc "tra cứu sđt 09xxxxxxx".\n\n' +
          wizardReply(cur),
        context: { temp: ctxTemp },
      };

    case "INVOICE":
      return {
        stage: cur,
        reply:
          "Để xem hóa đơn, bạn gửi mã vé / mã đơn / SĐT (đúng thông tin bạn dùng khi đặt vé).\n\n" +
          wizardReply(cur),
        context: { temp: ctxTemp },
      };

    case "NEWS": {
      const news = await News.find({ status: "Đã đăng" })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean();

      if (!news.length) {
        return {
          stage: cur,
          reply: `Hiện chưa có tin tức mới.\n\n${wizardReply(cur)}`,
          context: { temp: ctxTemp },
        };
      }

      return {
        stage: cur,
        reply:
          "Tin mới:\n" +
          news.map((n, i) => `${i + 1}) ${n.title} (id: ${n._id})`).join("\n") +
          "\n\n" +
          'Bạn có thể mở trang tin tức để xem chi tiết.\n' +
          "Gợi ý trang: /news\n\n" +
          wizardReply(cur),
        navigate: { href: "/news" },
        context: { temp: ctxTemp },
      };
    }

    default:
      return {
        stage: cur,
        reply:
          "Mình có thể hỗ trợ:\n" +
          "- Tra giá vé / ghế trống theo tuyến (có hỏi ngày đi)\n" +
          "- Tìm chuyến theo tuyến (có hỏi ngày đi)\n" +
          "- Xem tin tức\n" +
          "- Tra cứu vé bằng mã FBxxxxxx\n\n" +
          "Ví dụ:\n" +
          "- gia ve Da Nang di Da Lat\n" +
          "- tim chuyen TP HCM di Da Lat\n" +
          "- tin tuc\n" +
          "- FB12ABCD\n\n" +
          wizardReply(cur),
        context: { temp: ctxTemp },
      };
  }
}

/* ================== CONTROLLER ================== */
exports.chatReply = async (req, res) => {
  try {
    const message = String(req.body?.message || "");
    const stageId = readStageId(req);

    const ctxTemp = req?.body?.context?.temp || {};
    const intent = detectIntent(message, ctxTemp);

    const result = await reply(req, intent, stageId, message);
    const currentStage = clampStageId(result.stage ?? stageId);

    // luôn trả context để FE lưu temp, tránh mất ngữ cảnh
    const outgoingContext = result.context ?? { temp: ctxTemp };

    return res.json({
      intent,
      stage: currentStage,
      nextStage: STAGES[currentStage]?.next ?? null,
      reply: result.reply,
      navigate: result.navigate ?? null,
      actions: buildActionsForStage(currentStage),
      context: outgoingContext,
    });
  } catch (e) {
    console.error("[chatReply] error:", e);
    return res.status(500).json({
      intent: "ERROR",
      stage: 0,
      reply: "Xin lỗi, hệ thống chat đang gặp sự cố. Bạn thử lại giúp mình nhé.",
    });
  }
};

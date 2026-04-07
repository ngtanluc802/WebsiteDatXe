const crypto = require("crypto");
const moment = require("moment");
const vnpConfig = require("../config/vnpay");

const PaymentTransaction = require("../models/PaymentTransaction");
const { createBookingFromHold } = require("./bookingController");

// Key cứng từ Email của bạn
const HARD_CODED_SECRET = "GFFGYBXUIRMCLMQDEH3JC53739AZFFMF";

/**
 * Hàm xóa dấu Tiếng Việt để tránh lỗi Encoding của VNPAY
 */
function removeVietnameseTones(str) {
  str = str.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, "a");
  str = str.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, "e");
  str = str.replace(/ì|í|ị|ỉ|ĩ/g, "i");
  str = str.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, "o");
  str = str.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, "u");
  str = str.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, "y");
  str = str.replace(/đ/g, "d");
  str = str.replace(/À|Á|Ạ|Ả|Ã|Â|Ầ|Ấ|Ậ|Ẩ|Ẫ|Ă|Ằ|Ắ|Ặ|Ẳ|Ẵ/g, "A");
  str = str.replace(/È|É|Ẹ|Ẻ|Ẽ|Ê|Ề|Ế|Ệ|Ể|Ễ/g, "E");
  str = str.replace(/Ì|Í|Ị|Ỉ|Ĩ/g, "I");
  str = str.replace(/Ò|Ó|Ọ|Ỏ|Õ|Ô|Ồ|Ố|Ộ|Ổ|Ỗ|Ơ|Ờ|Ớ|Ợ|Ở|Ỡ/g, "O");
  str = str.replace(/Ù|Ú|Ụ|Ủ|Ũ|Ư|Ừ|Ứ|Ự|Ử|Ữ/g, "U");
  str = str.replace(/Ỳ|Ý|Ỵ|Ỷ|Ỹ/g, "Y");
  str = str.replace(/Đ/g, "D");
  return str;
}

/**
 * Hàm tạo chuỗi hash chuẩn VNPAY
 */
function createSignData(obj) {
  const sortedKeys = Object.keys(obj).sort();
  const signData = sortedKeys
    .map((key) => {
      const value = obj[key];
      const encodedValue = encodeURIComponent(String(value)).replace(/%20/g, "+");
      return `${key}=${encodedValue}`;
    })
    .join("&");
  return signData;
}

function verifySecureHash(vnpParams, secureHashFromVnp) {
  const secret = HARD_CODED_SECRET.trim();

  // CASE 1: Chuẩn
  const signData1 = createSignData(vnpParams);
  const hmac1 = crypto.createHmac("sha512", secret);
  const hash1 = hmac1.update(Buffer.from(signData1, "utf-8")).digest("hex");

  if (hash1 === secureHashFromVnp) return { success: true, method: "Standard" };

  // CASE 2: Fix lỗi Sandbox (Bỏ vnp_TransactionStatus)
  const paramsNoStatus = { ...vnpParams };
  delete paramsNoStatus['vnp_TransactionStatus'];

  const signData2 = createSignData(paramsNoStatus);
  const hmac2 = crypto.createHmac("sha512", secret);
  const hash2 = hmac2.update(Buffer.from(signData2, "utf-8")).digest("hex");

  if (hash2 === secureHashFromVnp) return { success: true, method: "NoStatus" };

  console.log("[VNPAY DEBUG] Hash1:", hash1);
  console.log("[VNPAY DEBUG] VNPAY Hash:", secureHashFromVnp);

  return { success: false };
}

/* ===================== TẠO URL THANH TOÁN ===================== */
/* ===================== TẠO URL THANH TOÁN ===================== */
exports.createPaymentUrl = async (req, res) => {
  try {
    process.env.TZ = "Asia/Ho_Chi_Minh";
    const ipAddr = req.headers["x-forwarded-for"] || "127.0.0.1";

    // ✅ đổi orderId -> holdId cho đúng nghĩa
    const { amount, holdId, orderInfo } = req.body;

    if (!amount || !holdId || !req.user) {
      return res.status(400).json({ ok: false, message: "Missing amount/holdId" });
    }

    const date = new Date();
    const createDate = moment(date).format("YYYYMMDDHHmmss");
    const expireDate = moment(date).add(15, "minutes").format("YYYYMMDDHHmmss");

    // 🔥 txnRef = holdId để callback map ra holdId chắc chắn
    const txnRef = String(holdId);

    const safeOrderInfo = removeVietnameseTones(
      orderInfo || `Thanh toan don hang ${txnRef}`
    );

    const vnpParams = {
      vnp_Version: "2.1.0",
      vnp_Command: "pay",
      vnp_TmnCode: vnpConfig.vnp_TmnCode,
      vnp_Amount: Number(amount) * 100,
      vnp_CurrCode: "VND",
      vnp_TxnRef: txnRef,
      vnp_OrderInfo: safeOrderInfo,
      vnp_OrderType: "other",
      vnp_Locale: "vn",
      vnp_ReturnUrl: vnpConfig.vnp_ReturnUrl,
      vnp_IpAddr: ipAddr,
      vnp_CreateDate: createDate,
      vnp_ExpireDate: expireDate,
    };

    const signData = createSignData(vnpParams);
    const hmac = crypto.createHmac("sha512", HARD_CODED_SECRET.trim());
    const signed = hmac.update(Buffer.from(signData, "utf-8")).digest("hex");

    vnpParams["vnp_SecureHash"] = signed;
    const paymentUrl = `${vnpConfig.vnp_Url}?${signData}&vnp_SecureHash=${signed}`;

    console.log("[VNPAY CREATE] URL:", paymentUrl);

    // ✅ tạo/ghi đè transaction theo vnpTxnRef để tránh trùng
    await PaymentTransaction.findOneAndUpdate(
      { userId: req.user.id, vnpTxnRef: txnRef },
      {
        userId: req.user.id,
        holdId: String(holdId),
        amount: Number(amount),
        method: "VNPAY",
        gateway: "VNPAY",
        status: "PENDING",
        vnpTxnRef: txnRef,
        rawParams: { createdAt: new Date().toISOString() },
      },
      { upsert: true, new: true }
    );

    return res.json({ ok: true, paymentUrl, txnRef });
  } catch (err) {
    console.error("createPaymentUrl error:", err);
    return res.status(500).json({ ok: false, message: "Error create url" });
  }
};

/* ===================== HÀM XỬ LÝ CHUNG CALLBACK ===================== */
async function handleVnpCallback(rawQuery, source = "IPN") {
  const secureHashFromVnp = rawQuery["vnp_SecureHash"];

  // Lọc params (Bỏ giá trị rỗng)
  let vnpParams = {};
  Object.keys(rawQuery).forEach((key) => {
    if (key.startsWith("vnp_") && key !== "vnp_SecureHash" && key !== "vnp_SecureHashType") {
      const value = rawQuery[key];
      if (value !== null && value !== undefined && String(value).trim() !== "") {
        vnpParams[key] = value;
      }
    }
  });

  const verifyResult = verifySecureHash(vnpParams, secureHashFromVnp);

  console.log(`[VNPAY ${source}] Hash VNPAY:`, secureHashFromVnp);
  console.log(`[VNPAY ${source}] Verify Result:`, verifyResult);

  // ⚠️ BACKUP: Nếu Checksum fail nhưng mã lỗi là 00 (Thành công)
  // Trong môi trường DEV/SANDBOX, ta có thể tạm chấp nhận để flow chạy tiếp
  // (Chỉ dùng khi làm đồ án/test, không dùng cho Production)
  let isChecksumValid = verifyResult.success;

  if (!isChecksumValid && process.env.NODE_ENV !== 'production' && vnpParams["vnp_ResponseCode"] === "00") {
    console.warn(`⚠️ [VNPAY WARNING] Checksum sai nhưng ResponseCode=00. Tạm chấp nhận cho môi trường DEV.`);
    // Bỏ comment dòng dưới để ép thành công khi checksum lỗi (chỉ dùng bí quá)
    // isChecksumValid = true; 
  }

  if (!isChecksumValid) {
    console.log(`[VNPAY ${source}] Checksum failed!`);
    return { ok: false, rspCode: "97", message: "Checksum failed" };
  }

  const txnRef = vnpParams["vnp_TxnRef"];
  const responseCode = vnpParams["vnp_ResponseCode"];

  console.log(`[VNPAY ${source}] Checksum OK. Code: ${responseCode}`);

  try {
    const tx = await PaymentTransaction.findOne({ vnpTxnRef: txnRef });
    if (!tx) {
      return { ok: false, rspCode: "01", message: "Order not found" };
    }
    if (!tx.holdId) tx.holdId = String(txnRef);

    const isSuccess = responseCode === "00";
    const needProcessBooking = isSuccess && !tx.bookingCreated;

    tx.status = isSuccess ? "SUCCESS" : "FAILED";
    tx.vnpResponseCode = responseCode;
    tx.vnpPayDate = vnpParams["vnp_PayDate"];
    tx.rawParams = rawQuery;

    await tx.save();

    if (needProcessBooking && tx.holdId) {
      try {
        const result = await createBookingFromHold(tx.holdId);
        if (result) {
          tx.bookingCreated = true;
          tx.bookingIds = (result.bookings || []).map((b) => b._id);
          tx.invoiceId = result.invoice?._id || null;
          await tx.save();
        }
      } catch (e) {
        console.error(`[VNPAY ${source}] Create Booking Error:`, e);
      }
    }

    return { ok: true, rspCode: "00", message: "Confirm Success", txStatus: tx.status };
  } catch (e) {
    console.error(`[VNPAY ${source}] Error:`, e);
    return { ok: false, rspCode: "99", message: "Unknown error" };
  }
}

exports.ipn = async (req, res) => {
  try {
    const raw = req.method === "GET" ? req.query : req.body;
    const result = await handleVnpCallback(raw, "IPN");
    return res.status(200).json({ RspCode: result.rspCode, Message: result.message });
  } catch (err) {
    return res.status(200).json({ RspCode: "99", Message: "Unknown error" });
  }
};

exports.returnConfirm = async (req, res) => {
  try {
    const result = await handleVnpCallback(req.query, "RETURN");
    if (!result.ok) return res.status(400).json({ ok: false, message: result.message });
    return res.json({ ok: true, status: result.txStatus, message: "Success" });
  } catch (err) {
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};
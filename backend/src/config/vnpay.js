require("dotenv").config();

module.exports = {
  vnp_TmnCode: process.env.VNP_TMN_CODE,
  // Thêm .trim() để tránh lỗi thừa khoảng trắng khi copy từ .env
  vnp_HashSecret: (process.env.VNP_HASH_SECRET || "").trim(),
  vnp_Url:
    process.env.VNP_URL ||
    "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
  vnp_ReturnUrl:
    process.env.VNP_RETURN_URL ||
    "http://localhost:3000/payment/vnpay-return",
  vnp_IpnUrl:
    process.env.VNP_IPN_URL || "http://localhost:5001/api/vnpay/ipn",
};
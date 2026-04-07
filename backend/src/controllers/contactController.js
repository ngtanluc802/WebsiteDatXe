const Contact = require("../models/Contact");

exports.sendContact = async (req, res) => {
  const { subject, name, email, phone, title, message } = req.body;

  if (!email || !name || !title || !message) {
    return res.status(400).json({ message: "Vui lòng nhập đầy đủ thông tin." });
  }

  try {
    const saved = await Contact.create({
      subject,
      name,
      email,
      phone,
      title,
      message,
    });

    res.json({
      message: "Gửi liên hệ thành công!",
      data: saved,
    });
  } catch (err) {
    res.status(500).json({ message: "Lỗi server", error: err.message });
  }
};

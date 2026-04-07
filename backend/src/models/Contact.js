const mongoose = require("mongoose");

const contactSchema = new mongoose.Schema({
  subject: String,
  name: String,
  email: String,
  phone: String,
  title: String,
  message: String,
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Contact", contactSchema);

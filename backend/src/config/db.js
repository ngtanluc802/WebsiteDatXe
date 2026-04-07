const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log("====================================");
    console.log(`📌 Mongo HOST   : ${conn.connection.host}`);
    console.log(`📌 Mongo DB NAME: ${conn.connection.name}`);
    console.log("====================================");
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  }
};

module.exports = connectDB;

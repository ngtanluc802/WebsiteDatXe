// backend/scripts/seedSeats.js
require('dotenv').config({ path: './.env' }); // đọc MONGO_URI
const mongoose = require('mongoose');
const Schedule = require('../src/models/Schedule');

(async () => {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error('Thiếu MONGO_URI trong .env');
        }

        await mongoose.connect(process.env.MONGO_URI, {
            // nếu DB của bạn tên "blogs", có thể thêm:
            // dbName: 'blogs',
        });

        // tạo 40 ghế 01..40
        const seats = Array.from({ length: 40 }, (_, i) => ({
            code: String(i + 1).padStart(2, '0'),
            isBooked: false,
            holdBy: null,
            holdUntil: null,
        }));

        // chỉ seed cho các schedule chưa có seats hoặc seats rỗng
        const res = await Schedule.updateMany(
            { $or: [{ seats: { $exists: false } }, { seats: { $size: 0 } }] },
            { $set: { seats } }
        );

        console.log(`Seeded seats for ${res.modifiedCount} schedule(s).`);
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
    }
})();

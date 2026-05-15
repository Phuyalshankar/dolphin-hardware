/**
 * 🐬 Dolphin Hardware - Professional Node.js Integration
 * 
 * यो एउटा रियल-वर्ल्ड एक्जाम्पल हो जहाँ:
 * 1. Express ले REST API ह्यान्डल गर्छ।
 * 2. MongoDB ले लगहरू सेभ गर्छ।
 * 3. Board ले हार्डवेयर कन्ट्रोल गर्छ।
 */

const express = require('express');
const { Board } = require('./index');
const mongoose = require('mongoose'); // DB handling

// १. DB Setup (Example)
// mongoose.connect('mongodb://localhost:27017/dolphin_hw');
const LogSchema = new mongoose.Schema({ action: String, value: Number, timestamp: Date });
const DeviceLog = mongoose.model('DeviceLog', LogSchema);

async function initSystem() {
    // २. Hardware Setup
    const board = await Board.connect('COM3'); // तपाईंको पोर्ट यहाँ हाल्नुस्
    console.log("✅ Hardware Connected!");

    const app = express();
    app.use(express.json());

    // ३. API Endpoint to Control Hardware
    app.post('/api/control', async (req, res) => {
        const { pin, state } = req.body;
        
        // हार्डवेयर कन्ट्रोल
        await board.gpio.write(pin, state ? 1 : 0);

        // डाटाबेसमा सेभ
        const log = new DeviceLog({ action: `GPIO_${pin}`, value: state ? 1 : 0, timestamp: new Date() });
        // await log.save();

        res.json({ status: 'success', message: `Pin ${pin} is now ${state ? 'ON' : 'OFF'}` });
    });

    // ४. Streaming Hardware Data to DB
    board.adc.stream(0, 5000, async (value) => {
        console.log(`📡 Auto-Logging Sensor: ${value}`);
        // DB मा हरेक ५ सेकेन्डमा लग राख्ने
        // await DeviceLog.create({ action: 'SENSOR_A0', value, timestamp: new Date() });
    });

    app.listen(3000, () => {
        console.log("🚀 Dolphin Server running on http://localhost:3000");
    });
}

initSystem().catch(err => console.error("❌ System Error:", err));

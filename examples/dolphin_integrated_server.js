/**
 * 🐬 Dolphin Core Server Integration
 * 
 * Using: dolphin-server-modules + dolphin-hardware
 */

const { DolphinServer, Auth, Database } = require('dolphin-server-modules');
const { Board } = require('./dolphin-hardware');

async function main() {
    // १. बोर्ड कनेक्ट गर्ने
    const board = await Board.connect('COM3');
    console.log("🌊 Dolphin Hardware Linked!");

    // २. तपाईंको सर्भर मोड्युल सेटअप गर्ने
    const server = new DolphinServer({
        port: 8080,
        modules: [new Auth(), new Database()]
    });

    // ३. हार्डवेयर र सर्भर बीचको लजिक
    // उदाहरण: यदि कसैले API बाट 'Unlock' कमाण्ड पठायो भने
    server.on('command:unlock', async (data) => {
        console.log("🔓 Unlock Request Received via Dolphin Server");
        
        await board.gpio.write(13, 1); // Solenoid/LED ON
        setTimeout(() => board.gpio.write(13, 0), 2000); // २ सेकेन्ड पछि OFF
        
        return { status: 'unlocked' };
    });

    // ४. हार्डवेयर डाटा सर्भरमा सिंक गर्ने
    board.adc.stream(0, 1000, (val) => {
        // सर्भरको ब्रोडकास्ट मोड्युल प्रयोग गरेर सबै क्लाइन्टलाई डाटा पठाउने
        server.broadcast('sensor:update', { value: val, time: Date.now() });
    });

    server.start();
}

main().catch(console.error);

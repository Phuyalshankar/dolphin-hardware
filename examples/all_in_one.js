/**
 * Example: All-in-One — hardware + HTTP API in a single script.
 *
 * Usage: node examples/all_in_one.js [port] [serverPort]
 *   node examples/all_in_one.js COM5 8080
 *
 * Requires dolphin_bridge.ino and express (`npm install express`).
 */

import { DolphinIoT } from '../DolphinIoT.js';

const port       = process.argv[2] || 'COM5';
const serverPort = parseInt(process.argv[3] || '8080', 10);

const iot = new DolphinIoT({ port, serverPort });

// Hardware logic — runs once connected
iot.hardware((gpio, adc) => {
    const LED = 2;
    gpio.mode(LED, 'OUTPUT');

    let state = 0;
    setInterval(async () => {
        state ^= 1;
        await gpio.write(LED, state);
        console.log(`[BOARD] LED: ${state ? 'ON' : 'OFF'}`);
    }, 2000);
});

// REST API
iot.api((app, board) => {
    app.get('/', (req, res) => {
        res.json({
            status:  'Dolphin IoT Gateway: ACTIVE',
            board:   'NodeMCU / ESP8266',
            port,
        });
    });

    // POST /led   { "on": true }
    app.post('/led', async (req, res) => {
        const { on } = req.body;
        await board.gpio.write(2, on ? 0 : 1); // NodeMCU active-LOW
        res.json({ success: true, led: on ? 'ON' : 'OFF' });
    });

    // GET /sensor
    app.get('/sensor', async (req, res) => {
        const value = await board.adc.read(0);
        res.json({ pin: 0, value });
    });
});

iot.start().catch((e) => {
    console.error('❌ Startup error:', e.message);
    process.exit(1);
});

/**
 * Example: Smart Hub — expose board GPIO over HTTP.
 *
 * Usage: node examples/smart_hub.js [port] [serverPort]
 *
 * Requires dolphin_bridge.ino and express (`npm install express`).
 */

import { DolphinIoT } from '../DolphinIoT.js';

const port       = process.argv[2] || 'COM5';
const serverPort = parseInt(process.argv[3] || '8080', 10);

const iot = new DolphinIoT({ port, serverPort });

iot.api((app, board) => {
    // POST /api/light  { "on": true | false }
    app.post('/api/light', async (req, res) => {
        const { on } = req.body;
        await board.gpio.write(2, on ? 0 : 1); // NodeMCU active-LOW
        res.json({ success: true, status: on ? 'ON' : 'OFF' });
    });

    // GET /api/status
    app.get('/api/status', (req, res) => {
        res.json({
            platform:  'Dolphin Native IoT',
            status:    board.isConnected ? 'Running' : 'Disconnected',
            connected: board.isConnected,
        });
    });

    // POST /api/gpio/:pin  { "state": 0|1, "mode": "OUTPUT" }
    app.post('/api/gpio/:pin', async (req, res) => {
        const pin   = parseInt(req.params.pin, 10);
        const { state, mode } = req.body;

        if (mode) await board.gpio.mode(pin, mode);
        if (state !== undefined) await board.gpio.write(pin, state);

        res.json({ success: true, pin, state });
    });

    // GET /api/adc/:pin
    app.get('/api/adc/:pin', async (req, res) => {
        const pin   = parseInt(req.params.pin, 10);
        const value = await board.adc.read(pin);
        res.json({ pin, value });
    });
});

iot.start()
    .then(() => console.log('✅ Smart Hub ready!'))
    .catch((e) => {
        console.error('❌ Startup error:', e.message);
        process.exit(1);
    });

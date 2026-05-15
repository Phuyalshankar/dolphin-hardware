/**
 * Example: Full-Stack IoT — Board + REST API + PostgreSQL logging.
 *
 * Usage: node examples/full_stack_hw.js [port]
 *
 * Requires:
 *   npm install express pg
 *   DATABASE_URL env var (PostgreSQL connection string)
 *   dolphin_bridge.ino flashed to the board.
 */

import express from 'express';
import { Board } from '../index.js';

const port = process.argv[2] || 'COM3';
const PG_URL = process.env.DATABASE_URL;

// Optional: PostgreSQL logging
let pgClient = null;
if (PG_URL) {
    const { default: pg } = await import('pg');
    pgClient = new pg.Client({ connectionString: PG_URL });
    await pgClient.connect();
    await pgClient.query(`
        CREATE TABLE IF NOT EXISTS device_log (
            id        SERIAL PRIMARY KEY,
            action    TEXT NOT NULL,
            value     INTEGER,
            logged_at TIMESTAMPTZ DEFAULT NOW()
        )
    `);
    console.log('✅ Database connected');
}

async function logAction(action, value) {
    if (!pgClient) return;
    await pgClient.query('INSERT INTO device_log (action, value) VALUES ($1, $2)', [action, value]);
}

// ── Main ──────────────────────────────────────────────────────────────────────

await Board.connect(port);
console.log('✅ Hardware connected on', port);

const app = express();
app.use(express.json());

// POST /api/control  { "pin": 13, "state": true }
app.post('/api/control', async (req, res) => {
    const { pin, state } = req.body;

    if (pin === undefined || state === undefined) {
        return res.status(400).json({ error: 'pin and state are required' });
    }

    await Board.gpio.write(pin, state ? 1 : 0);
    await logAction(`GPIO_${pin}`, state ? 1 : 0);

    res.json({ status: 'success', pin, state: state ? 'ON' : 'OFF' });
});

// GET /api/sensor/:pin
app.get('/api/sensor/:pin', async (req, res) => {
    const pin   = parseInt(req.params.pin, 10);
    const value = await Board.adc.read(pin);
    await logAction(`ADC_${pin}`, value);
    res.json({ pin, value });
});

// GET /api/logs
app.get('/api/logs', async (req, res) => {
    if (!pgClient) return res.json({ logs: [], note: 'DATABASE_URL not set' });
    const { rows } = await pgClient.query(
        'SELECT * FROM device_log ORDER BY logged_at DESC LIMIT 100'
    );
    res.json({ logs: rows });
});

// Auto-log sensor every 30 seconds
Board.adc.stream(0, 30_000, (value) => {
    logAction('SENSOR_A0_AUTO', value).catch(console.error);
});

app.listen(3000, () => {
    console.log('🚀 Dolphin Full-Stack running on http://localhost:3000');
    console.log('   POST /api/control  { pin, state }');
    console.log('   GET  /api/sensor/0');
    if (pgClient) console.log('   GET  /api/logs');
});

/**
 * Example: Smart Sensor — read and display an analog sensor with threshold alerts.
 *
 * Usage: node examples/smart_sensor.js [port]
 *
 * Requires dolphin_bridge.ino flashed to the board.
 */

import { Board } from '../index.js';

const port      = process.argv[2] || 'COM3';
const THRESHOLD = 700; // Alert when sensor value exceeds this
const INTERVAL  = 500; // ms between readings
const LED_PIN   = 13;

async function main() {
    await Board.connect(port);
    console.log(`✅ Connected to ${port}`);
    console.log(`📡 Streaming A0 every ${INTERVAL}ms | Alert threshold: ${THRESHOLD}\n`);

    await Board.gpio.mode(LED_PIN, 'OUTPUT');

    await Board.adc.stream(0, INTERVAL, async (value) => {
        const pct     = ((value / 1023) * 100).toFixed(1);
        const alert   = value > THRESHOLD;
        const bar     = '█'.repeat(Math.floor(value / 40)).padEnd(26, '░');

        process.stdout.write(
            `\r[A0] ${String(value).padStart(4)} (${pct.padStart(5)}%)  [${bar}]  ${alert ? '🚨 ALERT' : '       '}`
        );

        // Light LED on alert
        await Board.gpio.write(LED_PIN, alert ? 1 : 0);
    });

    process.on('SIGINT', async () => {
        console.log('\n\nStopping...');
        await Board.adc.stop(0);
        await Board.gpio.write(LED_PIN, 0);
        await Board.disconnect();
        process.exit(0);
    });
}

main().catch((e) => {
    console.error('❌', e.message);
    process.exit(1);
});

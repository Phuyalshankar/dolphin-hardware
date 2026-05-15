/**
 * Example: Stream analog sensor (potentiometer / LDR) data live.
 *
 * Usage: node examples/analog_stream.js [port]
 *   node examples/analog_stream.js COM3
 *   node examples/analog_stream.js /dev/ttyUSB0
 *
 * Requires dolphin_bridge.ino flashed to the board.
 */

import { Board } from '../index.js';

const port = process.argv[2] || 'COM3';

async function main() {
    await Board.connect(port);
    console.log('📡 Streaming ADC pin A0 — press Ctrl+C to stop\n');

    await Board.adc.stream(0, 100, (value) => {
        const filled = Math.floor(value / 40);
        const bar    = '█'.repeat(filled).padEnd(26, '░');
        process.stdout.write(`\rA0: ${String(value).padStart(4)}  [${bar}]  `);
    });

    process.on('SIGINT', async () => {
        console.log('\n\nStopping stream...');
        await Board.adc.stop(0);
        await Board.disconnect();
        console.log('Disconnected.');
        process.exit(0);
    });
}

main().catch((e) => {
    console.error('❌', e.message);
    process.exit(1);
});

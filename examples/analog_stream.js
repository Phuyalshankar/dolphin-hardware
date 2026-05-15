'use strict';
/**
 * Example: Read analog sensor (potentiometer / LDR) as live stream
 *
 * Run: node examples/analog_stream.js COM3
 */

const { Board } = require('../index');

const port = process.argv[2] || 'COM3';

async function main() {
    const board = await Board.connect(port);
    console.log('Streaming ADC pin A0 — press Ctrl+C to stop\n');

    // Stream analog data every 100ms
    await board.adc.stream(0, 100, (value) => {
        const bar = '█'.repeat(Math.floor(value / 40));
        process.stdout.write(`\rA0: ${String(value).padStart(4)} ${bar}   `);
    });

    // Keep process alive
    process.on('SIGINT', async () => {
        await board.adc.stop(0);
        await board.disconnect();
        console.log('\nStopped.');
        process.exit(0);
    });
}

main().catch(console.error);

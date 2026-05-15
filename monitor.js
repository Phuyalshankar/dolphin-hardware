/**
 * Dolphin Serial Monitor
 *
 * Usage: node monitor.js [port] [baud]
 *   node monitor.js COM5
 *   node monitor.js /dev/ttyUSB0 9600
 *
 * Press Ctrl+C to exit.
 */

import { SerialPort }     from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const portPath = process.argv[2] || 'COM5';
const baud     = parseInt(process.argv[3] || '115200', 10);

console.log(`\n🔍 Dolphin Monitor — ${portPath} @ ${baud} baud`);
console.log('   Press Ctrl+C to exit.\n');

let port;
try {
    port = new SerialPort({ path: portPath, baudRate: baud });
} catch (e) {
    console.error(`❌ Cannot open ${portPath}: ${e.message}`);
    process.exit(1);
}

const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }));

port.on('open', () => {
    console.log(`✅ Connected to ${portPath}\n`);
});

port.on('error', (e) => {
    console.error(`❌ Serial error: ${e.message}`);
    process.exit(1);
});

parser.on('data', (line) => {
    const ts = new Date().toISOString().slice(11, 23); // HH:MM:SS.mmm
    console.log(`[${ts}] ${line}`);
});

process.on('SIGINT', () => {
    console.log('\n\nDisconnecting...');
    port.close(() => process.exit(0));
});

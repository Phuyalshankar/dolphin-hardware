/**
 * Dolphin Bootstrapper — Install esptool and verify the board connection.
 *
 * Usage: node bootstrap.js [port]
 *   node bootstrap.js COM5
 *   node bootstrap.js /dev/ttyUSB0
 *
 * This script:
 *   1. Checks whether esptool is available via pip
 *   2. Probes the board on the specified serial port
 *   3. Prints chip information
 *
 * After a successful bootstrap, flash dolphin_bridge.ino via:
 *   dolphin-hw flash <file.js> esp8266 <port>
 */

import { execSync } from 'child_process';

const port = process.argv[2] || 'COM5';

async function bootstrap() {
    console.log('\n🌊 Dolphin Hardware Bootstrapper\n');

    // 1. Check / install esptool
    console.log('📦 Checking esptool...');
    try {
        const ver = execSync('esptool.py version', { encoding: 'utf8' }).trim();
        console.log(`✅ esptool already installed: ${ver}`);
    } catch {
        console.log('   Not found — installing via pip...');
        try {
            execSync('pip install esptool', { stdio: 'inherit' });
            console.log('✅ esptool installed successfully.\n');
        } catch (e) {
            console.error('❌ pip install failed:', e.message);
            console.error('   Make sure Python 3 and pip are installed.');
            process.exit(1);
        }
    }

    // 2. Probe board
    console.log(`\n🔍 Probing board on ${port}...`);
    try {
        execSync(`esptool.py --port ${port} chip_id`, { stdio: 'inherit' });
        console.log('\n✅ Board detected! Ready to flash Dolphin firmware.\n');
        console.log('Next step:');
        console.log(`  dolphin-hw flash firmware/dolphin_bridge/dolphin_bridge.ino esp8266 ${port}\n`);
    } catch (e) {
        console.error(`\n❌ Could not communicate with board on ${port}`);
        console.error('   Check:');
        console.error('   1. Board is plugged in via USB');
        console.error('   2. Correct port specified (run: dolphin-hw ports)');
        console.error('   3. No other application is using the port');
        process.exit(1);
    }
}

bootstrap();

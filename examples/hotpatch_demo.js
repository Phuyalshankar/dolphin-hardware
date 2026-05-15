/**
 * Example: HotPatch — send a new function to the device at runtime.
 *
 * This demonstrates the core Dolphin Hardware concept:
 * Change logic WITHOUT reflashing firmware.
 *
 * Usage: node examples/hotpatch_demo.js [port]
 *
 * Requires dolphin_bridge.ino (with Duktape / QuickJS support) flashed.
 */

import { Board } from '../index.js';

const port = process.argv[2] || 'COM3';

// This function's source is sent as a string to the device's JS interpreter.
function deviceLogic() {
    gpio.write(13, 1);
    delay(200);
    gpio.write(13, 0);
    delay(200);
    gpio.write(13, 1);
    delay(800);
    gpio.write(13, 0);
}

async function main() {
    await Board.connect(port);
    console.log('✅ Connected to', port);
    console.log('🔥 Hotpatching device logic...\n');

    await Board.hotpatch(deviceLogic);
    console.log('✅ Logic injected! Device is now running your function live.');
    console.log('   Edit deviceLogic() above and run again to update instantly.\n');

    // Give device 5 seconds to run the injected logic, then disconnect
    await new Promise((res) => setTimeout(res, 5000));
    await Board.disconnect();
}

main().catch((e) => {
    console.error('❌', e.message);
    process.exit(1);
});

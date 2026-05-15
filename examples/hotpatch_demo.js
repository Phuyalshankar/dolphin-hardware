'use strict';
/**
 * Example: HotPatch — send a new function to device on the spot
 *
 * This demonstrates the core Dolphin Hardware concept:
 * Change logic at runtime WITHOUT reflashing firmware.
 *
 * Run: node examples/hotpatch_demo.js COM3
 */

const { Board } = require('../index');

const port = process.argv[2] || 'COM3';

// This function runs ON THE DEVICE (interpreted layer)
function deviceLogic() {
    // This code is sent as a string to the device's JS interpreter
    gpio.write(13, 1);
    delay(200);
    gpio.write(13, 0);
    delay(200);
    gpio.write(13, 1);
    delay(800);
    gpio.write(13, 0);
}

async function main() {
    const board = await Board.connect(port);
    console.log('Connected!');
    console.log('Hotpatching device logic...');

    // Send the function source to device — no compile needed!
    await board.hotpatch(deviceLogic);
    console.log('✅ Logic injected! Device is now running your code live.');
    console.log('   Edit deviceLogic() above and run again to update instantly.\n');

    setTimeout(async () => {
        await board.disconnect();
    }, 5000);
}

main().catch(console.error);

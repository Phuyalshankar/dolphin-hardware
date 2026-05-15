import { exec, execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

/**
 * NativeFlasher — Flash a pre-compiled .bin file directly via esptool.
 *
 * Requires: `esptool.py` installed (`pip install esptool`)
 * Target:   ESP8266 / ESP32 boards
 */

/**
 * Check whether esptool.py is available on PATH.
 * @returns {{ ok: boolean, version?: string, error?: string }}
 */
export function checkEsptool() {
    try {
        const ver = execSync('esptool.py version', { encoding: 'utf8' }).trim();
        return { ok: true, version: ver };
    } catch {
        return {
            ok: false,
            error: 'esptool.py not found. Install it with: pip install esptool',
        };
    }
}

/**
 * Flash a binary file to an ESP board.
 *
 * @param {string} port     Serial port (e.g. COM5 or /dev/ttyUSB0)
 * @param {string} binPath  Absolute path to the .bin firmware file
 * @param {object} [opts]
 * @param {string} [opts.chip]     Chip override (e.g. 'esp8266', 'esp32'). Default: auto.
 * @param {number} [opts.baud]     Baud rate. Default: 115200.
 * @param {string} [opts.address]  Flash address. Default: '0x0'.
 */
export async function flashNative(port, binPath, opts = {}) {
    const absPath = path.resolve(binPath);
    if (!fs.existsSync(absPath)) {
        throw new Error(`Binary not found: ${absPath}`);
    }

    const chip    = opts.chip    || 'auto';
    const baud    = opts.baud    || 115200;
    const address = opts.address || '0x0';

    const chipFlag = chip !== 'auto' ? `--chip ${chip}` : '';
    const cmd = `esptool.py ${chipFlag} --port ${port} --baud ${baud} write_flash ${address} "${absPath}"`;

    console.log(`[NativeFlasher] Flashing to ${port}...`);
    console.log(`[NativeFlasher] Command: ${cmd}`);

    return new Promise((resolve, reject) => {
        exec(cmd, { encoding: 'utf8' }, (error, stdout, stderr) => {
            if (error) {
                console.error('[NativeFlasher] ❌ Flash failed:', error.message);
                if (stderr) console.error(stderr);
                return reject(error);
            }
            if (stdout) process.stdout.write(stdout);
            console.log('[NativeFlasher] ✅ Flashed successfully.');
            resolve();
        });
    });
}

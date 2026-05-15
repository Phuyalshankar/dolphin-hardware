import { exec, execSync } from 'child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pipeline } from 'stream/promises';
import https from 'https';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Pre-compiled firmware release URLs (GitHub Releases).
 * These are the compiled .bin / .hex files for each board.
 * Users never need Arduino IDE — just esptool or avrdude.
 *
 * Firmware source: firmware/dolphin_bridge/dolphin_bridge.ino
 * You can self-host compiled binaries and override FIRMWARE_BASE_URL.
 */
const FIRMWARE_BASE_URL =
    process.env.DOLPHIN_FIRMWARE_URL ||
    'https://github.com/Phuyalshankar/dolphin-hardware/releases/download/v2.1.0';

const FIRMWARE_FILES = {
    esp8266:  { file: 'dolphin_bridge_esp8266.bin',  flasher: 'esptool', address: '0x0'     },
    esp32:    { file: 'dolphin_bridge_esp32.bin',    flasher: 'esptool', address: '0x1000'  },
    uno:      { file: 'dolphin_bridge_uno.hex',      flasher: 'avrdude', mcu: 'atmega328p', protocol: 'arduino'  },
    mega:     { file: 'dolphin_bridge_mega.hex',     flasher: 'avrdude', mcu: 'atmega2560', protocol: 'wiring'   },
};

const LOCAL_FIRMWARE_DIR = join(__dirname, '..', 'firmware', 'precompiled');

// ── Toolchain detection ───────────────────────────────────────────────────────

/**
 * Detect which flasher tools are available on this system.
 * @returns {{ esptool: boolean, avrdude: boolean, pip: boolean }}
 */
export function detectTools() {
    const has = (cmd) => {
        try { execSync(cmd, { stdio: 'ignore' }); return true; } catch { return false; }
    };
    return {
        esptool: has('esptool.py version') || has('esptool version'),
        avrdude: has('avrdude -?'),
        pip:     has('pip --version') || has('pip3 --version'),
    };
}

/**
 * Install esptool via pip (Python package manager).
 * This is the only external install required for ESP boards.
 */
export async function installEsptool() {
    console.log('[Flasher] Installing esptool via pip...');
    return new Promise((resolve, reject) => {
        const pip = process.platform === 'win32' ? 'pip' : 'pip3';
        const proc = exec(`${pip} install esptool`, { encoding: 'utf8' });
        proc.stdout?.pipe(process.stdout);
        proc.stderr?.pipe(process.stderr);
        proc.on('close', (code) =>
            code === 0
                ? resolve()
                : reject(new Error(`pip install esptool failed (code ${code})`))
        );
    });
}

// ── Firmware download ─────────────────────────────────────────────────────────

/**
 * Download a pre-compiled firmware file from GitHub Releases.
 * @param {string} boardId   e.g. 'esp8266', 'uno'
 * @returns {Promise<string>} local file path
 */
export async function downloadFirmware(boardId) {
    const info = FIRMWARE_FILES[boardId];
    if (!info) throw new Error(`No pre-compiled firmware for board: ${boardId}`);

    mkdirSync(LOCAL_FIRMWARE_DIR, { recursive: true });
    const destPath = join(LOCAL_FIRMWARE_DIR, info.file);

    if (existsSync(destPath)) {
        console.log(`[Flasher] Firmware already cached: ${destPath}`);
        return destPath;
    }

    const url = `${FIRMWARE_BASE_URL}/${info.file}`;
    console.log(`[Flasher] Downloading firmware from:\n  ${url}`);

    return new Promise((resolve, reject) => {
        const download = (targetUrl, redirects = 0) => {
            if (redirects > 5) return reject(new Error('Too many redirects'));

            https.get(targetUrl, (res) => {
                if (res.statusCode === 301 || res.statusCode === 302) {
                    return download(res.headers.location, redirects + 1);
                }
                if (res.statusCode !== 200) {
                    return reject(new Error(
                        `HTTP ${res.statusCode} downloading firmware.\n` +
                        `URL: ${targetUrl}\n\n` +
                        `Alternatively, compile dolphin_bridge.ino yourself and place the\n` +
                        `.bin / .hex file at:\n  ${destPath}`
                    ));
                }

                const out = createWriteStream(destPath);
                res.pipe(out);
                out.on('finish', () => {
                    console.log(`[Flasher] ✅ Downloaded to: ${destPath}`);
                    resolve(destPath);
                });
                out.on('error', reject);
            }).on('error', reject);
        };
        download(url);
    });
}

// ── Flash ESP boards (esptool) ────────────────────────────────────────────────

/**
 * Flash an ESP8266 or ESP32 board using esptool.
 * @param {string} port      Serial port
 * @param {string} firmPath  Path to .bin file
 * @param {string} boardId   'esp8266' | 'esp32'
 * @param {object} [opts]
 */
export async function flashESP(port, firmPath, boardId, opts = {}) {
    const info    = FIRMWARE_FILES[boardId];
    const baud    = boardId === 'esp32' ? 921600 : 115200;
    const chip    = boardId === 'esp32' ? 'esp32' : 'esp8266';
    const address = info.address;
    const verbose = opts.verbose ? '' : '--no-stub';

    // Try esptool.py first, then esptool (different package names on some systems)
    const cmd = [
        `esptool.py`,
        `--chip ${chip}`,
        `--port ${port}`,
        `--baud ${baud}`,
        `write_flash`,
        address,
        `"${firmPath}"`,
    ].join(' ');

    console.log(`[Flasher] Flashing ESP board via esptool...`);
    if (opts.verbose) console.log(`  Command: ${cmd}`);

    return new Promise((resolve, reject) => {
        const proc = exec(cmd, { encoding: 'utf8' });
        proc.stdout?.pipe(process.stdout);
        proc.stderr?.pipe(process.stderr);
        proc.on('close', (code) =>
            code === 0 ? resolve() : reject(new Error(`esptool.py exited with code ${code}`))
        );
        proc.on('error', () =>
            reject(new Error(
                'esptool.py not found.\n' +
                'Install it with: pip install esptool\n' +
                'Or run: dolphin-hw setup --install-tools'
            ))
        );
    });
}

// ── Flash AVR boards (avrdude) ────────────────────────────────────────────────

/**
 * Flash an Arduino Uno or Mega using avrdude.
 * avrdude is a standalone tool (no full Arduino IDE needed).
 * Install: https://github.com/avrdudes/avrdude/releases
 *          Windows: winget install avrdudes.avrdude
 *          macOS:   brew install avrdude
 *          Linux:   sudo apt install avrdude
 *
 * @param {string} port      Serial port
 * @param {string} firmPath  Path to .hex file
 * @param {string} boardId   'uno' | 'mega'
 * @param {object} [opts]
 */
export async function flashAVR(port, firmPath, boardId, opts = {}) {
    const info = FIRMWARE_FILES[boardId];
    const cmd  = [
        'avrdude',
        `-c ${info.protocol}`,
        `-p ${info.mcu}`,
        `-P ${port}`,
        `-b 115200`,
        `-U flash:w:"${firmPath}":i`,
        opts.verbose ? '-v' : '',
    ].filter(Boolean).join(' ');

    console.log(`[Flasher] Flashing AVR board via avrdude...`);
    if (opts.verbose) console.log(`  Command: ${cmd}`);

    return new Promise((resolve, reject) => {
        const proc = exec(cmd, { encoding: 'utf8' });
        proc.stdout?.pipe(process.stdout);
        proc.stderr?.pipe(process.stderr);
        proc.on('close', (code) =>
            code === 0 ? resolve() : reject(new Error(`avrdude exited with code ${code}`))
        );
        proc.on('error', () =>
            reject(new Error(
                'avrdude not found.\n' +
                'Install it:\n' +
                '  Windows: winget install avrdudes.avrdude\n' +
                '  macOS:   brew install avrdude\n' +
                '  Linux:   sudo apt install avrdude'
            ))
        );
    });
}

// ── Unified setup flash ───────────────────────────────────────────────────────

/**
 * One-command firmware flash — no Arduino IDE needed.
 * Downloads pre-compiled firmware and flashes via esptool / avrdude.
 *
 * @param {string} boardId  'esp8266' | 'esp32' | 'uno' | 'mega'
 * @param {string} port     Serial port
 * @param {object} [opts]
 * @param {boolean} [opts.verbose]
 * @param {boolean} [opts.installTools]  Auto-install esptool via pip if missing
 */
export async function setupBoard(boardId, port, opts = {}) {
    const supported = Object.keys(FIRMWARE_FILES);
    if (!supported.includes(boardId)) {
        throw new Error(
            `Board "${boardId}" is not supported for one-command setup.\n` +
            `Supported: ${supported.join(', ')}`
        );
    }

    const info  = FIRMWARE_FILES[boardId];
    const tools = detectTools();

    // Auto-install esptool if missing and user agreed
    if (info.flasher === 'esptool' && !tools.esptool) {
        if (opts.installTools || opts.autoInstall) {
            if (!tools.pip) {
                throw new Error(
                    'Python pip not found. Install Python 3 from https://python.org then re-run.'
                );
            }
            await installEsptool();
        } else {
            throw new Error(
                'esptool.py not found.\n' +
                'Auto-install with:  dolphin-hw setup ' + boardId + ' ' + port + ' --install-tools\n' +
                'Or manually:        pip install esptool'
            );
        }
    }

    if (info.flasher === 'avrdude' && !tools.avrdude) {
        throw new Error(
            'avrdude not found.\n' +
            `Install:\n` +
            `  Windows: winget install avrdudes.avrdude\n` +
            `  macOS:   brew install avrdude\n` +
            `  Linux:   sudo apt install avrdude`
        );
    }

    // Download pre-compiled firmware if not already cached
    const firmPath = await downloadFirmware(boardId);

    // Flash
    if (info.flasher === 'esptool') {
        await flashESP(port, firmPath, boardId, opts);
    } else {
        await flashAVR(port, firmPath, boardId, opts);
    }
}

export { FIRMWARE_FILES, LOCAL_FIRMWARE_DIR };

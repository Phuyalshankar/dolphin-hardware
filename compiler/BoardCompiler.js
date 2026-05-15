'use strict';

const { execSync, spawn } = require('child_process');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

/**
 * BoardCompiler — Compiles generated C++ to binary using arduino-cli.
 *
 * Flow:
 *   C++ source
 *     → write to temp sketch folder
 *     → arduino-cli compile --fqbn <board>
 *     → .hex / .bin output
 */
class BoardCompiler {
    constructor(boardConfig) {
        this.board = boardConfig;
        this._tmpDir = null;
    }

    // ─── Check toolchain ─────────────────────────────────────────────────────

    static checkArduinoCLI() {
        try {
            const ver = execSync('arduino-cli version', { encoding: 'utf8' }).trim();
            return { ok: true, version: ver };
        } catch {
            return {
                ok: false,
                error: 'arduino-cli not found. Install from: https://arduino.github.io/arduino-cli/'
            };
        }
    }

    // ─── Compile ─────────────────────────────────────────────────────────────

    /**
     * Compile C++ source code for the target board.
     * @param {string} cppSource  Generated C++ code
     * @param {object} options
     * @param {string} [options.sketchName]  Name for the sketch (default: 'dolphin_sketch')
     * @param {boolean} [options.verbose]    Show compiler output
     * @returns {Promise<{ binaryPath, size }>}
     */
    async compile(cppSource, options = {}) {
        const sketchName = options.sketchName || 'dolphin_sketch';
        const verbose    = options.verbose || false;

        // Create temp sketch directory
        // arduino-cli requires folder name === sketch name
        this._tmpDir = path.join(os.tmpdir(), `dolphin_hw_${Date.now()}`);
        const sketchDir = path.join(this._tmpDir, sketchName);
        fs.mkdirSync(sketchDir, { recursive: true });

        // Write .ino file (arduino-cli accepts .ino or .cpp inside sketch dir)
        const sketchFile = path.join(sketchDir, `${sketchName}.ino`);
        fs.writeFileSync(sketchFile, cppSource, 'utf8');

        console.log(`[DolphinHW] Compiling for ${this.board.name}...`);
        if (verbose) console.log(`  Sketch: ${sketchFile}`);

        // Run arduino-cli compile
        const buildDir = path.join(this._tmpDir, 'build');
        fs.mkdirSync(buildDir, { recursive: true });

        const args = [
            'compile',
            '--fqbn', this.board.fqbn,
            '--build-path', buildDir,
            sketchDir,
        ];
        if (verbose) args.push('--verbose');

        await this._runCommand('arduino-cli', args, verbose);

        // Find output binary
        const ext      = this.board.extensions.binary;
        const binFiles = fs.readdirSync(buildDir).filter(f => f.endsWith(ext));
        if (!binFiles.length) throw new Error(`No ${ext} binary found after compile`);

        const binaryPath = path.join(buildDir, binFiles[0]);
        const size       = fs.statSync(binaryPath).size;

        console.log(`[DolphinHW] ✅ Compiled! Binary: ${binaryPath} (${(size/1024).toFixed(1)} KB)`);
        return { binaryPath, size, sketchDir, buildDir };
    }

    // ─── Flash ───────────────────────────────────────────────────────────────

    /**
     * Flash binary to connected device.
     * @param {string} port       Serial port (e.g. COM3 or /dev/ttyUSB0)
     * @param {string} binaryPath Path to compiled binary
     * @param {object} options
     */
    async flash(port, binaryPath, options = {}) {
        const verbose = options.verbose || false;
        console.log(`[DolphinHW] Flashing to ${port}...`);

        if (this.board.toolchain === 'arduino-cli') {
            // arduino-cli upload handles both AVR and ESP32
            const args = [
                'upload',
                '--fqbn', this.board.fqbn,
                '--port', port,
                '--input-file', binaryPath,
            ];
            if (verbose) args.push('--verbose');
            await this._runCommand('arduino-cli', args, verbose);

        } else if (this.board.flashTool === 'esptool') {
            // Direct esptool.py for ESP32/ESP8266
            const args = [
                '--chip', this.board.mcu,
                '--port', port,
                '--baud', String(this.board.baud),
                'write_flash', '0x0', binaryPath,
            ];
            await this._runCommand('esptool.py', args, verbose);
        }

        console.log(`[DolphinHW] ✅ Flashed! Device is running your code.`);
    }

    // ─── Compile + Flash in one step ─────────────────────────────────────────

    async compileAndFlash(cppSource, port, options = {}) {
        const result = await this.compile(cppSource, options);
        await this.flash(port, result.binaryPath, options);
        return result;
    }

    // ─── Cleanup ─────────────────────────────────────────────────────────────

    cleanup() {
        if (this._tmpDir && fs.existsSync(this._tmpDir)) {
            fs.rmSync(this._tmpDir, { recursive: true, force: true });
        }
    }

    // ─── Internal ────────────────────────────────────────────────────────────

    _runCommand(cmd, args, verbose) {
        return new Promise((resolve, reject) => {
            const proc = spawn(cmd, args, { shell: true });
            const out  = [];
            const err  = [];

            proc.stdout.on('data', d => {
                const s = d.toString();
                out.push(s);
                if (verbose) process.stdout.write(s);
            });
            proc.stderr.on('data', d => {
                const s = d.toString();
                err.push(s);
                if (verbose) process.stderr.write(s);
            });
            proc.on('close', code => {
                if (code === 0) resolve(out.join(''));
                else reject(new Error(
                    `Command failed (exit ${code}):\n${err.join('')}`
                ));
            });
            proc.on('error', e => reject(new Error(`Cannot run ${cmd}: ${e.message}`)));
        });
    }
}

module.exports = { BoardCompiler };

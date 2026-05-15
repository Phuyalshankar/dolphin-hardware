import { execSync, spawn } from 'child_process';
import fs   from 'fs';
import path from 'path';
import os   from 'os';

/**
 * BoardCompiler — Compiles generated C++ to a board binary using arduino-cli.
 *
 * Flow:
 *   C++ source string
 *     → write to temp sketch folder
 *     → arduino-cli compile --fqbn <board>
 *     → binary output (.hex / .bin / .uf2)
 */
export class BoardCompiler {
    constructor(boardConfig) {
        this.board   = boardConfig;
        this._tmpDir = null;
    }

    // ── Toolchain check ───────────────────────────────────────────────────────

    static checkArduinoCLI() {
        try {
            const ver = execSync('arduino-cli version', { encoding: 'utf8' }).trim();
            return { ok: true, version: ver };
        } catch {
            return {
                ok: false,
                error: 'arduino-cli not found. Install from: https://arduino.github.io/arduino-cli/\n  Windows: winget install ArduinoSA.CLI',
            };
        }
    }

    // ── Compile ───────────────────────────────────────────────────────────────

    /**
     * Compile C++ source code for the target board.
     *
     * @param {string} cppSource   Generated C++ code
     * @param {object} [options]
     * @param {string}  [options.sketchName]  Name for the sketch (default: 'dolphin_sketch')
     * @param {boolean} [options.verbose]     Show compiler output
     * @returns {Promise<{ binaryPath: string, size: number, sketchDir: string, buildDir: string }>}
     */
    async compile(cppSource, options = {}) {
        const sketchName = options.sketchName || 'dolphin_sketch';
        const verbose    = options.verbose    || false;

        // arduino-cli requires the folder name === sketch name
        this._tmpDir    = path.join(os.tmpdir(), `dolphin_hw_${Date.now()}`);
        const sketchDir = path.join(this._tmpDir, sketchName);
        fs.mkdirSync(sketchDir, { recursive: true });

        const sketchFile = path.join(sketchDir, `${sketchName}.ino`);
        fs.writeFileSync(sketchFile, cppSource, 'utf8');

        if (verbose) console.log(`[BoardCompiler] Sketch written to: ${sketchFile}`);
        console.log(`[BoardCompiler] Compiling for ${this.board.name} (${this.board.fqbn})...`);

        const buildDir = path.join(this._tmpDir, 'build');
        fs.mkdirSync(buildDir, { recursive: true });

        const args = ['compile', '--fqbn', this.board.fqbn, '--build-path', buildDir, sketchDir];
        if (verbose) args.push('--verbose');

        await this._runCommand('arduino-cli', args, verbose);

        // Locate output binary
        const ext      = this.board.extensions.binary;
        const binFiles = fs.readdirSync(buildDir).filter((f) => f.endsWith(ext));
        if (!binFiles.length) {
            throw new Error(`No ${ext} binary found after compilation. Check compiler output.`);
        }

        const binaryPath = path.join(buildDir, binFiles[0]);
        const size       = fs.statSync(binaryPath).size;

        console.log(`[BoardCompiler] ✅ Compiled! ${(size / 1024).toFixed(1)} KB → ${binaryPath}`);
        return { binaryPath, size, sketchDir, buildDir };
    }

    // ── Flash ─────────────────────────────────────────────────────────────────

    /**
     * Flash compiled binary to a connected device.
     *
     * @param {string} port        Serial port (e.g. COM3 or /dev/ttyUSB0)
     * @param {string} binaryPath  Path to compiled binary
     * @param {object} [options]
     * @param {boolean} [options.verbose]
     */
    async flash(port, binaryPath, options = {}) {
        const verbose = options.verbose || false;
        console.log(`[BoardCompiler] Flashing to ${port}...`);

        if (this.board.toolchain === 'arduino-cli') {
            const args = [
                'upload',
                '--fqbn', this.board.fqbn,
                '--port', port,
                '--input-file', binaryPath,
            ];
            if (verbose) args.push('--verbose');
            await this._runCommand('arduino-cli', args, verbose);

        } else if (this.board.flashTool === 'esptool') {
            const args = [
                '--chip', this.board.mcu,
                '--port', port,
                '--baud', String(this.board.baud),
                'write_flash', '0x0', binaryPath,
            ];
            await this._runCommand('esptool.py', args, verbose);
        }

        console.log('[BoardCompiler] ✅ Flashed! Device is running your code.');
    }

    // ── Compile + Flash ───────────────────────────────────────────────────────

    async compileAndFlash(cppSource, port, options = {}) {
        const result = await this.compile(cppSource, options);
        await this.flash(port, result.binaryPath, options);
        return result;
    }

    // ── Cleanup ───────────────────────────────────────────────────────────────

    cleanup() {
        if (this._tmpDir && fs.existsSync(this._tmpDir)) {
            fs.rmSync(this._tmpDir, { recursive: true, force: true });
        }
        this._tmpDir = null;
    }

    // ── Internal ──────────────────────────────────────────────────────────────

    _runCommand(cmd, args, verbose) {
        return new Promise((resolve, reject) => {
            const proc = spawn(cmd, args, { shell: true });
            const out  = [];
            const err  = [];

            proc.stdout.on('data', (d) => {
                const s = d.toString();
                out.push(s);
                if (verbose) process.stdout.write(s);
            });
            proc.stderr.on('data', (d) => {
                const s = d.toString();
                err.push(s);
                if (verbose) process.stderr.write(s);
            });
            proc.on('close', (code) => {
                if (code === 0) {
                    resolve(out.join(''));
                } else {
                    reject(new Error(`${cmd} exited with code ${code}:\n${err.join('')}`));
                }
            });
            proc.on('error', (e) =>
                reject(new Error(`Cannot execute "${cmd}": ${e.message}`))
            );
        });
    }
}

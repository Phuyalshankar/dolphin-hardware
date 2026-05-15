import { BytecodeCompiler } from '../compiler/BytecodeCompiler.js';
import { SmartUploader }    from '../compiler/SmartUploader.js';

/**
 * DolphinAbsolute — Compile JS bytecode and upload to the board's EEPROM.
 *
 * The board will run the uploaded program autonomously, even after USB is unplugged.
 * Requires the `dolp_vm.ino` firmware to be flashed first.
 *
 * Usage:
 *   const dolphin = new DolphinAbsolute('COM5');
 *   await dolphin.deploy(`gpio.write(2, 1); delay(500); gpio.write(2, 0);`);
 */
export class DolphinAbsolute {
    constructor(portPath) {
        this._portPath = portPath;
        this._uploader = new SmartUploader(portPath);
        this._compiler = new BytecodeCompiler();
    }

    /**
     * Compile JS source to bytecode and upload to the board.
     * @param {string} jsSource  JS code to deploy
     */
    async deploy(jsSource) {
        const binary = this._compiler.compile(jsSource);
        console.log(`[DolphinAbsolute] Compiled ${binary.length} bytes — uploading...`);
        await this._uploader.deploy(binary);
        console.log('[DolphinAbsolute] ✅ Deploy complete. Board will run program on next boot.');
    }
}

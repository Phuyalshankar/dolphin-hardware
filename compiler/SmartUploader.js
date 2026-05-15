import { SerialPort } from 'serialport';

/**
 * SmartUploader — Upload a bytecode binary to the board's EEPROM.
 *
 * Protocol (syncs with dolp_vm.ino):
 *   1. Send magic: [0xCF]
 *   2. Send length: 2 bytes little-endian (max 65535 bytes)
 *   3. Send each byte with a small inter-byte delay for reliability
 *
 * The board responds with "SYNC_OK\r\n" then restarts.
 */
export class SmartUploader {
    constructor(portPath, baud = 115200) {
        this._portPath = portPath;
        this._baud     = baud;
        this._port     = null;
    }

    async _open() {
        if (this._port && this._port.isOpen) return;
        return new Promise((resolve, reject) => {
            this._port = new SerialPort(
                { path: this._portPath, baudRate: this._baud },
                (err) => {
                    if (err) reject(new Error(`Cannot open ${this._portPath}: ${err.message}`));
                    else resolve();
                }
            );
        });
    }

    /**
     * Upload a compiled binary Buffer to the board.
     *
     * @param {Buffer} binary  Output of BytecodeCompiler.compile()
     * @param {object} [opts]
     * @param {number}  [opts.bytedelay]  Delay between bytes in ms (default: 10)
     */
    async deploy(binary, opts = {}) {
        if (!Buffer.isBuffer(binary)) {
            throw new TypeError('binary must be a Buffer');
        }
        if (binary.length === 0) {
            throw new Error('Cannot deploy an empty binary');
        }
        if (binary.length > 0xFFFF) {
            throw new Error(`Binary too large: ${binary.length} bytes (max 65535 for this protocol)`);
        }

        await this._open();

        const byteDelay = opts.bytedelay ?? 10;

        console.log(`[SmartUploader] Uploading ${binary.length} bytes to ${this._portPath}...`);

        return new Promise((resolve, reject) => {
            // Wait for board to signal readiness (or proceed after timeout)
            let ready = false;
            const readyTimer = setTimeout(() => {
                if (!ready) {
                    ready = true;
                    sendPayload();
                }
            }, 1000);

            const lines = [];
            this._port.on('data', (chunk) => {
                lines.push(chunk.toString());
                const full = lines.join('');
                if (full.includes('DOLPHIN_READY') || full.includes('[READY]')) {
                    if (!ready) {
                        clearTimeout(readyTimer);
                        ready = true;
                        sendPayload();
                    }
                }
                if (full.includes('SYNC_OK')) {
                    console.log('[SmartUploader] ✅ Board acknowledged. Rebooting...');
                    resolve();
                }
            });

            const sendPayload = () => {
                // Header: magic byte + 2-byte LE length
                const len = binary.length;
                this._port.write(Buffer.from([0xCF, len & 0xFF, (len >> 8) & 0xFF]));

                // Send body byte-by-byte with delay for reliability
                let i = 0;
                const sendNext = () => {
                    if (i >= binary.length) return;
                    this._port.write(Buffer.from([binary[i]]));
                    i++;
                    if (i < binary.length) setTimeout(sendNext, byteDelay);
                };
                setTimeout(sendNext, 200); // Wait for board to process header
            };

            this._port.on('error', reject);
        });
    }

    async close() {
        if (this._port && this._port.isOpen) {
            await new Promise((res) => this._port.close(res));
        }
    }
}

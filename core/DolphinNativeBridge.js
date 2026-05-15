import { SerialPort } from 'serialport';
import { encode, CMD } from './BinaryProtocol.js';

/**
 * DolphinNativeBridge — Low-level serial bridge using the binary protocol.
 *
 * For most use-cases prefer HardwareRuntime which provides a full async API.
 * This class is kept for compatibility and raw serial access.
 */
export class DolphinNativeBridge {
    constructor(portPath, baud = 115200) {
        this._portPath = portPath;
        this._baud     = baud;
        this._port     = null;
        this.connected = false;
    }

    async connect() {
        return new Promise((resolve, reject) => {
            this._port = new SerialPort(
                { path: this._portPath, baudRate: this._baud },
                (err) => {
                    if (err) return reject(new Error(`Cannot open ${this._portPath}: ${err.message}`));
                    this.connected = true;
                    console.log('[DolphinNativeBridge] Connected to', this._portPath);
                    resolve();
                }
            );
            this._port.on('error', (e) => console.error('[DolphinNativeBridge] Error:', e.message));
        });
    }

    async disconnect() {
        if (this._port && this._port.isOpen) {
            await new Promise((res) => this._port.close(res));
        }
        this.connected = false;
    }

    /**
     * Send a raw binary packet to the board.
     */
    sendPacket(cmd, payload = {}) {
        if (!this.connected) throw new Error('Not connected — call connect() first.');
        const pkt = encode(cmd, payload);
        this._port.write(pkt);
    }

    /** Convenience: write a GPIO pin using the binary protocol. */
    digitalWrite(pin, state) {
        this.sendPacket(CMD.GPIO_WRITE, { pin, value: state ? 1 : 0 });
    }

    /** Convenience: set a pin mode. */
    pinMode(pin, mode) {
        this.sendPacket(CMD.GPIO_SET_MODE, { pin, mode });
    }
}

import { EventEmitter }  from 'events';
import { SerialPort }    from 'serialport';
import { CMD, encode, PacketParser } from './BinaryProtocol.js';

/**
 * HardwareRuntime — Full-duplex binary protocol bridge between Node.js and firmware.
 *
 * Usage:
 *   import { Board } from 'dolphin-hardware';
 *   await Board.connect('/dev/ttyUSB0');
 *   await Board.gpio.write(13, 1);
 */
export class HardwareRuntime extends EventEmitter {
    constructor() {
        super();
        this._port    = null;
        this._parser  = null;
        this._pending = new Map();
        this._reqId   = 0;
        this._portPath = null;
    }

    // ── Connection ────────────────────────────────────────────────────────────

    async connect(portPath, baud = 115200) {
        this._portPath = portPath;
        return new Promise((resolve, reject) => {
            this._port = new SerialPort({ path: portPath, baudRate: baud }, (err) => {
                if (err) return reject(new Error(`Cannot open ${portPath}: ${err.message}`));

                this._parser = new PacketParser((pkt) => this._onPacket(pkt));
                this._port.on('data', (chunk) => this._parser.push(chunk));
                this._port.on('error', (e) => this.emit('error', e));

                console.log(`[DolphinHW] Connected to ${portPath} @ ${baud} baud`);
                // Give firmware 200 ms to settle after port open, then ping
                setTimeout(() => this._ping().then(resolve).catch(reject), 200);
            });
        });
    }

    async disconnect() {
        // Cancel all pending requests
        for (const [, { reject: rej, timer }] of this._pending) {
            clearTimeout(timer);
            rej(new Error('Disconnected'));
        }
        this._pending.clear();

        if (this._port && this._port.isOpen) {
            await new Promise((res) => this._port.close(res));
        }
        this._port = null;
        console.log('[DolphinHW] Disconnected.');
    }

    get isConnected() {
        return !!(this._port && this._port.isOpen);
    }

    // ── Static helpers ────────────────────────────────────────────────────────

    /**
     * List available serial ports.
     * @returns {Promise<Array<{path, manufacturer, serialNumber}>>}
     */
    static async listPorts() {
        return SerialPort.list();
    }

    // ── GPIO ─────────────────────────────────────────────────────────────────

    gpio = {
        /**
         * Set pin mode.
         * @param {number} pin
         * @param {'OUTPUT'|'INPUT'|'INPUT_PULLUP'} mode
         */
        mode: (pin, mode) => this._send(CMD.GPIO_SET_MODE, { pin, mode }),

        /**
         * Write digital value.
         * @param {number} pin
         * @param {0|1|boolean} value
         */
        write: (pin, value) => this._send(CMD.GPIO_WRITE, { pin, value: value ? 1 : 0 }),

        /**
         * Read digital pin.
         * @param {number} pin
         * @returns {Promise<0|1>}
         */
        read: async (pin) => {
            const res = await this._send(CMD.GPIO_READ, { pin });
            return res.value;
        },

        /**
         * Watch a pin for value changes. Emits 'gpio:<pin>' events.
         * @param {number} pin
         */
        watch: (pin) => this._send(CMD.GPIO_WATCH, { pin }),
    };

    // ── PWM ──────────────────────────────────────────────────────────────────

    pwm = {
        /**
         * Set PWM on a pin.
         * @param {number} pin
         * @param {number} frequency  Hz
         * @param {number} duty       0–255
         */
        set: (pin, frequency, duty) =>
            this._send(CMD.PWM_SET, { pin, frequency, duty }),

        stop: (pin) => this._send(CMD.PWM_STOP, { pin }),
    };

    // ── ADC ──────────────────────────────────────────────────────────────────

    adc = {
        /**
         * Read analog pin once.
         * @param {number} pin
         * @returns {Promise<number>} 0–1023 (AVR) or 0–4095 (ESP32)
         */
        read: async (pin) => {
            const res = await this._send(CMD.ADC_READ, { pin });
            return res.value;
        },

        /**
         * Stream analog data. Emits 'adc:<pin>' events.
         * @param {number} pin
         * @param {number} interval  Milliseconds between readings
         * @param {function} cb      Called with each value
         * @returns {Promise}
         */
        stream: (pin, interval, cb) => {
            if (typeof cb === 'function') {
                this.on(`adc:${pin}`, cb);
            }
            return this._send(CMD.ADC_STREAM, { pin, interval });
        },

        stop: (pin) => {
            this.removeAllListeners(`adc:${pin}`);
            return this._send(CMD.ADC_STOP, { pin });
        },
    };

    // ── I2C ──────────────────────────────────────────────────────────────────

    i2c = {
        write: (address, register, data) =>
            this._send(CMD.I2C_WRITE, { address, register, data }),
        read: async (address, register, length) => {
            const res = await this._send(CMD.I2C_READ, { address, register, length });
            return res.data;
        },
    };

    // ── HotPatch ──────────────────────────────────────────────────────────────

    /**
     * Send a JS function to run on the device's embedded interpreter.
     * The firmware must support CMD_HOTPATCH (Duktape / QuickJS build).
     *
     * @param {Function|string} fnOrSource  Function or JS source string
     */
    async hotpatch(fnOrSource) {
        const src = typeof fnOrSource === 'function'
            ? `(${fnOrSource.toString()})();`
            : fnOrSource;
        return this._send(CMD.HOTPATCH, { src });
    }

    // ── Reset ─────────────────────────────────────────────────────────────────

    reset() {
        return this._send(CMD.RESET, {});
    }

    // ── Internal ──────────────────────────────────────────────────────────────

    async _ping() {
        return this._send(CMD.PING, {}, 3000);
    }

    _send(cmd, payload = {}, timeout = 5000) {
        return new Promise((resolve, reject) => {
            if (!this._port || !this._port.isOpen) {
                return reject(new Error('Not connected. Call board.connect(port) first.'));
            }

            const id  = ++this._reqId;
            const pkt = encode(cmd, { ...payload, _id: id });

            const timer = setTimeout(() => {
                this._pending.delete(id);
                reject(new Error(`Command 0x${cmd.toString(16).toUpperCase()} timed out after ${timeout}ms`));
            }, timeout);

            this._pending.set(id, { resolve, reject, timer });
            this._port.write(pkt);
        });
    }

    _onPacket(pkt) {
        const { cmd, payload } = pkt;

        if (cmd === CMD.ACK || cmd === CMD.PONG) {
            const id = payload._id;
            if (this._pending.has(id)) {
                const { resolve, timer } = this._pending.get(id);
                clearTimeout(timer);
                this._pending.delete(id);
                resolve(payload);
            }
            return;
        }

        if (cmd === CMD.ERROR) {
            const id = payload._id;
            if (this._pending.has(id)) {
                const { reject: rej, timer } = this._pending.get(id);
                clearTimeout(timer);
                this._pending.delete(id);
                rej(new Error(`Device error: ${payload.msg || 'unknown'}`));
            }
            return;
        }

        if (cmd === CMD.EVENT_ADC) {
            this.emit(`adc:${payload.pin}`, payload.value);
        }
        if (cmd === CMD.EVENT_GPIO) {
            this.emit(`gpio:${payload.pin}`, payload.value);
        }
    }
}

/** Singleton Board instance — the standard way to use dolphin-hardware. */
export const Board = new HardwareRuntime();

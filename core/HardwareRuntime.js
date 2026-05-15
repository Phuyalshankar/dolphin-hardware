import { EventEmitter } from 'events';
import { SerialPort }   from 'serialport';
import { CMD, encode, PacketParser } from './BinaryProtocol.js';

export class HardwareRuntime extends EventEmitter {
    constructor() {
        super();
        this._port = null;
        this._parser = null;
        this._pending = new Map();
        this._reqId = 0;
    }

    async connect(portPath, baud = 115200) {
        return new Promise((resolve, reject) => {
            this._port = new SerialPort({ path: portPath, baudRate: baud }, (err) => {
                if (err) return reject(err);
                this._parser = new PacketParser((pkt) => this._onPacket(pkt));
                this._port.on('data', (chunk) => this._parser.push(chunk));
                console.log(`[DolphinHW] Linked to ${portPath}`);
                this._ping().then(resolve).catch(reject);
            });
        });
    }

    gpio = {
        mode: (pin, mode) => this._send(CMD.GPIO_SET_MODE, { pin, mode }),
        write: (pin, value) => this._send(CMD.GPIO_WRITE, { pin, value }),
        read: async (pin) => (await this._send(CMD.GPIO_READ, { pin })).value,
    };

    adc = {
        stream: (pin, interval, cb) => {
            this.on(`adc:${pin}`, cb);
            return this._send(CMD.ADC_STREAM, { pin, interval });
        },
        stop: (pin) => this._send(CMD.ADC_STOP, { pin })
    };

    async _ping() { return this._send(CMD.PING, {}, 2000); }

    _send(cmd, payload = {}, timeout = 5000) {
        return new Promise((resolve, reject) => {
            const id = ++this._reqId;
            const pkt = encode(cmd, { ...payload, _id: id });
            const timer = setTimeout(() => reject(new Error('Timeout')), timeout);
            this._pending.set(id, { resolve, timer });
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
        }
        if (cmd === CMD.EVENT_ADC) this.emit(`adc:${payload.pin}`, payload.value);
    }
}

export const Board = new HardwareRuntime();

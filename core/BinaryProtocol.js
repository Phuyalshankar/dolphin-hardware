// ─── Constants ────────────────────────────────────────────────────────────
export const MAGIC = Buffer.from([0xD0, 0x4C]);
export const PROTOCOL_VERSION = 0x01;

export const CMD = {
    PING:           0x01,
    PONG:           0x02,
    RESET:          0x03,
    HOTPATCH:       0x04,
    ACK:            0x05,
    ERROR:          0xFF,

    GPIO_SET_MODE:  0x10,
    GPIO_WRITE:     0x11,
    GPIO_READ:      0x12,
    GPIO_WATCH:     0x13,

    PWM_SET:        0x20,
    ADC_READ:       0x30,
    ADC_STREAM:     0x31,
    ADC_STOP:       0x32,

    EVENT_GPIO:     0xA0,
    EVENT_ADC:      0xA1,
    EVENT_ERROR:    0xAF,
};

export function encode(cmd, payload = {}) {
    const jsonStr = JSON.stringify(payload);
    const jsonBuf = Buffer.from(jsonStr, 'utf8');
    let checksum = 0;
    for (const byte of jsonBuf) checksum ^= byte;

    const packet = Buffer.alloc(MAGIC.length + 6 + jsonBuf.length + 1);
    let off = 0;
    MAGIC.copy(packet, off); off += 2;
    packet.writeUInt8(PROTOCOL_VERSION, off++);
    packet.writeUInt8(cmd, off++);
    packet.writeUInt32LE(jsonBuf.length, off); off += 4;
    jsonBuf.copy(packet, off); off += jsonBuf.length;
    packet.writeUInt8(checksum, off);
    return packet;
}

export function decode(buf) {
    if (buf.length < 9) return { valid: false, error: 'too_short' };
    if (buf[0] !== MAGIC[0] || buf[1] !== MAGIC[1]) return { valid: false, error: 'bad_magic' };
    const cmd = buf.readUInt8(3);
    const payLen = buf.readUInt32LE(4);
    if (buf.length < 8 + payLen + 1) return { valid: false, error: 'incomplete' };
    const payBuf = buf.slice(8, 8 + payLen);
    let payload = {};
    try { payload = JSON.parse(payBuf.toString('utf8')); } catch { }
    return { valid: true, cmd, payload };
}

export class PacketParser {
    constructor(onPacket) {
        this._buf = Buffer.alloc(0);
        this._onPacket = onPacket;
    }
    push(chunk) {
        this._buf = Buffer.concat([this._buf, chunk]);
        this._parse();
    }
    _parse() {
        while (this._buf.length >= 9) {
            if (this._buf[0] !== MAGIC[0] || this._buf[1] !== MAGIC[1]) {
                this._buf = this._buf.slice(1); // Skip one byte and look for MAGIC
                continue;
            }
            const payLen = this._buf.readUInt32LE(4);
            const totalLen = 9 + payLen;
            if (this._buf.length < totalLen) break;
            const packet = this._buf.slice(0, totalLen);
            this._buf = this._buf.slice(totalLen);
            const result = decode(packet);
            if (result.valid) this._onPacket(result);
        }
    }
}

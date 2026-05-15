/**
 * Dolphin Binary Protocol v1
 *
 * Packet layout:
 *   [0xD0][0x4C][VER 1B][CMD 1B][LEN 4B LE][JSON payload][XOR checksum 1B]
 *   Total header: 8 bytes
 */

export const MAGIC            = Buffer.from([0xD0, 0x4C]);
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
    PWM_STOP:       0x21,

    ADC_READ:       0x30,
    ADC_STREAM:     0x31,
    ADC_STOP:       0x32,

    I2C_WRITE:      0x40,
    I2C_READ:       0x41,

    EVENT_GPIO:     0xA0,
    EVENT_ADC:      0xA1,
    EVENT_ERROR:    0xAF,
};

/**
 * Encode a command into a binary packet.
 * @param {number} cmd
 * @param {object} payload  JSON-serialisable object
 * @returns {Buffer}
 */
export function encode(cmd, payload = {}) {
    const jsonStr = JSON.stringify(payload);
    const jsonBuf = Buffer.from(jsonStr, 'utf8');

    let checksum = 0;
    for (const byte of jsonBuf) checksum ^= byte;

    // Header: MAGIC(2) + VER(1) + CMD(1) + LEN(4) = 8 bytes
    const packet = Buffer.alloc(MAGIC.length + 6 + jsonBuf.length + 1);
    let off = 0;
    MAGIC.copy(packet, off);          off += 2;
    packet.writeUInt8(PROTOCOL_VERSION, off++);
    packet.writeUInt8(cmd, off++);
    packet.writeUInt32LE(jsonBuf.length, off); off += 4;
    jsonBuf.copy(packet, off);        off += jsonBuf.length;
    packet.writeUInt8(checksum, off);
    return packet;
}

/**
 * Decode a complete binary packet.
 * @param {Buffer} buf
 * @returns {{ valid: boolean, cmd?: number, payload?: object, error?: string }}
 */
export function decode(buf) {
    if (buf.length < 9) return { valid: false, error: 'too_short' };
    if (buf[0] !== MAGIC[0] || buf[1] !== MAGIC[1]) return { valid: false, error: 'bad_magic' };

    const cmd    = buf.readUInt8(3);
    const payLen = buf.readUInt32LE(4);
    const totalExpected = 9 + payLen; // 8 header + payLen + 1 checksum

    if (buf.length < totalExpected) return { valid: false, error: 'incomplete' };

    const payBuf   = buf.slice(8, 8 + payLen);
    const checksum = buf.readUInt8(8 + payLen);

    // Verify XOR checksum
    let xor = 0;
    for (const b of payBuf) xor ^= b;
    if (xor !== checksum) return { valid: false, error: 'bad_checksum' };

    let payload = {};
    try {
        payload = JSON.parse(payBuf.toString('utf8'));
    } catch {
        return { valid: false, error: 'bad_json' };
    }

    return { valid: true, cmd, payload };
}

/**
 * Streaming packet parser — accumulates bytes and fires onPacket for each
 * complete, valid packet.
 */
export class PacketParser {
    constructor(onPacket) {
        this._buf      = Buffer.alloc(0);
        this._onPacket = onPacket;
    }

    push(chunk) {
        this._buf = Buffer.concat([this._buf, chunk]);
        this._parse();
    }

    _parse() {
        while (this._buf.length >= 9) {
            // Scan for magic bytes
            if (this._buf[0] !== MAGIC[0] || this._buf[1] !== MAGIC[1]) {
                // Discard one byte and try again
                this._buf = this._buf.slice(1);
                continue;
            }

            const payLen      = this._buf.readUInt32LE(4);
            const totalNeeded = 9 + payLen;

            if (this._buf.length < totalNeeded) break; // Wait for more data

            const packet = this._buf.slice(0, totalNeeded);
            this._buf    = this._buf.slice(totalNeeded);

            const result = decode(packet);
            if (result.valid) this._onPacket(result);
            // Invalid packets (bad checksum, bad JSON) are silently dropped
        }
    }
}

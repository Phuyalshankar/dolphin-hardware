/**
 * DolpStore — Virtual register file for low-level MCU state tracking.
 *
 * Format (5-byte packet, simple protocol for dolp_engine.ino):
 *   [0xD0][OP][ADDR][VAL][CHECKSUM]
 *
 * Note: This is the *simple* binary protocol used by dolp_engine.ino.
 *       For the full-featured bridge firmware use BinaryProtocol.js.
 */

export const REG = {
    GPIO_BASE:   0x00, // 0x00–0x1F  GPIO pins
    PWM_BASE:    0x20, // 0x20–0x2F  PWM channels
    ADC_BASE:    0x30, // 0x30–0x3F  Analog inputs
    SYSTEM_CTRL: 0xF0, // System commands (reset, sync…)
    ERROR_LOG:   0xFF,
};

export const OP = {
    WRITE: 0x01,
    READ:  0x02,
    SYNC:  0x03,
    EVENT: 0x04,
};

export class DolpStore {
    constructor() {
        this.registers = new Uint8Array(256);
    }

    /**
     * Create a 5-byte binary packet for a register write.
     */
    createPacket(op, addr, val) {
        const buf = Buffer.alloc(5);
        buf[0] = 0xD0;
        buf[1] = op  & 0xFF;
        buf[2] = addr & 0xFF;
        buf[3] = val  & 0xFF;
        buf[4] = (op ^ addr ^ val) & 0xFF;
        return buf;
    }

    /**
     * Parse a 5-byte packet from the MCU.
     * @param {Buffer} buf
     * @returns {{ op, addr, val } | null}
     */
    parse(buf) {
        if (!buf || buf.length < 5) return null;
        if (buf[0] !== 0xD0) return null;

        const op   = buf[1];
        const addr = buf[2];
        const val  = buf[3];
        const sum  = buf[4];

        if (((op ^ addr ^ val) & 0xFF) !== sum) return null;

        this.registers[addr] = val;
        return { op, addr, val };
    }
}

/**
 * 🌊 Dolphin Binary Store (DolpStore) - Core Engine v2
 * 
 * यो इन्जिनले JS स्टेट र MCU स्टेटलाई 'Virtual Registers' मार्फत सिंक गर्छ।
 */

// Register Address Map (Virtual Registers)
export const REG = {
    GPIO_BASE:   0x00, // 0x00 - 0x1F (GPIO Pins)
    PWM_BASE:    0x20, // 0x20 - 0x2F (PWM Channels)
    ADC_BASE:    0x30, // 0x30 - 0x3F (Analog Inputs)
    SYSTEM_CTRL: 0xF0, // System Commands (Reset, Sync, etc)
    ERROR_LOG:   0xFF
};

// Binary Opcodes
export const OP = {
    WRITE: 0x01, // Write to Register
    READ:  0x02, // Read from Register
    SYNC:  0x03, // Full Memory Sync
    EVENT: 0x04  // Interrupt/Event from MCU
};

export class DolpStore {
    constructor() {
        // २५६ बाइटको भर्चुअल रजिस्टर फाइल (Shared State)
        this.registers = new Uint8Array(256);
    }

    /**
     * Create a Binary Packet for a Register Update
     * Format: [0xD0][OP][ADDR][VAL][CHECKSUM]
     */
    createPacket(op, addr, val) {
        const buf = Buffer.alloc(5);
        buf[0] = 0xD0;         // Magic Header
        buf[1] = op;           // Opcode
        buf[2] = addr;         // Register Address
        buf[3] = val;          // Value
        buf[4] = op ^ addr ^ val; // Simple Checksum
        return buf;
    }

    /**
     * Parse incoming binary data from MCU
     */
    parse(buf) {
        if (buf[0] !== 0xD0) return null;
        const op   = buf[1];
        const addr = buf[2];
        const val  = buf[3];
        const sum  = buf[4];

        if (sum !== (op ^ addr ^ val)) return null;

        // भर्चुअल रजिस्टर अपडेट गर्ने
        this.registers[addr] = val;
        
        return { op, addr, val };
    }
}

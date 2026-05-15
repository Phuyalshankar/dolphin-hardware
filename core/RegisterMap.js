/**
 * 🗺️ Dolphin Register Map (Final Fix)
 */
export const ESP8266_REGS = {
    // Standard GPIO (0-15)
    GPIO_OUT_SET:   0x60000304,
    GPIO_OUT_CLR:   0x60000308,
    
    // Special GPIO 16 (NodeMCU Built-in LED often here)
    GPIO16_OUT:     0x60000704,
    GPIO16_ENABLE:  0x60000700,

    PINS: {
        2:  { addr_set: 0x60000304, addr_clr: 0x60000308, mask: (1 << 2) },
        16: { addr_set: 0x60000704, addr_clr: 0x60000704, mask: 0 } // GPIO 16 is bit-wise differently handled
    }
};

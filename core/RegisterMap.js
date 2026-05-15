/**
 * ESP8266 / NodeMCU direct hardware register addresses.
 *
 * ⚠️  Direct register access bypasses the OS / RTOS.
 *     Use only when you know what you are doing.
 *     Prefer the HardwareRuntime API for safe GPIO control.
 */
export const ESP8266_REGS = {
    // GPIO 0–15 (standard GPIO bank)
    GPIO_OUT:       0x60000300, // Read/write output latch
    GPIO_OUT_SET:   0x60000304, // Write 1 to set bits HIGH
    GPIO_OUT_CLR:   0x60000308, // Write 1 to set bits LOW
    GPIO_IN:        0x6000030C, // Read input values
    GPIO_DIR:       0x60000310, // Direction register (1 = OUTPUT)
    GPIO_DIR_SET:   0x60000314,
    GPIO_DIR_CLR:   0x60000318,

    // GPIO 16 (RTC GPIO — separate bank)
    GPIO16_OUT:     0x60000704,
    GPIO16_ENABLE:  0x60000700,
    GPIO16_IN:      0x60000708,

    /**
     * Per-pin convenience objects.
     * addr_set — write pin's bit mask here to drive HIGH
     * addr_clr — write pin's bit mask here to drive LOW
     * mask      — bit mask for this pin in the GPIO bank
     */
    PINS: {
        2:  { addr_set: 0x60000304, addr_clr: 0x60000308, mask: (1 << 2) },
        4:  { addr_set: 0x60000304, addr_clr: 0x60000308, mask: (1 << 4) },
        5:  { addr_set: 0x60000304, addr_clr: 0x60000308, mask: (1 << 5) },
        12: { addr_set: 0x60000304, addr_clr: 0x60000308, mask: (1 << 12) },
        13: { addr_set: 0x60000304, addr_clr: 0x60000308, mask: (1 << 13) },
        14: { addr_set: 0x60000304, addr_clr: 0x60000308, mask: (1 << 14) },
        // GPIO 16 uses a different bank; mask=1 as it is a single bit
        16: { addr_set: 0x60000704, addr_clr: 0x60000704, mask: 1 },
    },
};

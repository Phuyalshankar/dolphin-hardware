/**
 * 🐬 Dolphin Native Binary Engine (MCU Side)
 * 
 * यो कोडले DolpStore बाट आएको Binary OpCodes लाई 
 * सिधै Hardware Registers मा म्याप गर्छ।
 */

#include <Arduino.h>

#define MAGIC 0xD0

// OpCodes
#define OP_WRITE 0x01
#define OP_READ  0x02
#define OP_SYNC  0x03

void setup() {
    Serial.begin(115200);
}

void processCommand(uint8_t op, uint8_t addr, uint8_t val) {
    switch (op) {
        case OP_WRITE:
            // addr 0x00 - 0x1F लाई सिधै GPIO Pins मा म्याप गर्ने
            if (addr < 0x20) {
                pinMode(addr, OUTPUT);
                digitalWrite(addr, val);
            }
            // 0x20 - 0x2F लाई PWM (analogWrite) मा म्याप गर्ने
            else if (addr < 0x30) {
                analogWrite(addr - 0x20, val);
            }
            break;

        case OP_SYNC:
            // पूर्ण स्टेट सिंक पठाउने
            break;
    }
}

void loop() {
    if (Serial.available() >= 5) {
        if (Serial.read() == MAGIC) {
            uint8_t op   = Serial.read();
            uint8_t addr = Serial.read();
            uint8_t val  = Serial.read();
            uint8_t sum  = Serial.read();

            // Checksum Verification
            if (sum == (op ^ addr ^ val)) {
                processCommand(op, addr, val);
            }
        }
    }
}

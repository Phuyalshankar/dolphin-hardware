/**
 * 🐬 Dolphin Direct Register - Super Simple v3
 */
#include <Arduino.h>

void setup() {
    Serial.begin(115200);
    pinMode(2, OUTPUT);
    pinMode(16, OUTPUT);
    Serial.println("DOLPHIN_READY"); // स्टार्टिङ सिग्नल
}

void loop() {
    // [0xD0][ADDR 4B][VAL 4B] = 9 bytes total
    if (Serial.available() >= 9) {
        if (Serial.read() == 0xD0) {
            uint32_t addr = 0;
            uint32_t val = 0;
            
            Serial.readBytes((char*)&addr, 4);
            Serial.readBytes((char*)&val, 4);

            // सिधै रजिस्टरमा म्याप गर्ने
            if (addr > 0) {
                *((volatile uint32_t *)addr) = val;
                
                // जवाफ पठाउने
                Serial.print("ACK_ADDR_");
                Serial.println(addr, HEX);
            }
        }
    }
}

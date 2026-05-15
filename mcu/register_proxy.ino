/**
 * register_proxy.ino — Dolphin Direct Register Proxy
 *
 * Allows direct ESP8266 memory-mapped register writes from Node.js.
 *
 * ⚠️  ADVANCED USE ONLY — Incorrect register addresses can crash/brick the chip.
 *     Use the dolphin_bridge firmware for safe GPIO control.
 *
 * Protocol (9 bytes):
 *   [0xD0][ADDR 4B LE][VAL 4B LE]
 *
 * Response:
 *   "ACK:<addr_hex>\r\n" on success
 *   "ERR:RANGE\r\n"      if address is outside safe peripheral range
 *   "ERR:MAGIC\r\n"      if magic byte is missing
 */

#include <Arduino.h>

#define MAGIC 0xD0

// Only allow writes to ESP8266 peripheral address space (0x60000000 – 0x6FFFFFFF)
// Writing to arbitrary addresses (e.g. flash area) can cause crashes.
static const uint32_t ADDR_MIN = 0x60000000UL;
static const uint32_t ADDR_MAX = 0x6FFFFFFFUL;

void setup() {
    Serial.begin(115200);
    pinMode(2,  OUTPUT);
    pinMode(16, OUTPUT);
    digitalWrite(2,  HIGH); // Active-LOW LED off
    digitalWrite(16, HIGH);
    Serial.println("[DOLPHIN_READY]");
}

void loop() {
    if (Serial.available() < 9) return;

    if (Serial.read() != MAGIC) {
        Serial.println("ERR:MAGIC");
        return;
    }

    uint32_t addr = 0;
    uint32_t val  = 0;
    Serial.readBytes((char *)&addr, 4);
    Serial.readBytes((char *)&val,  4);

    // Range check — reject addresses outside ESP8266 peripheral space
    if (addr < ADDR_MIN || addr > ADDR_MAX) {
        Serial.println("ERR:RANGE");
        return;
    }

    // Perform the register write
    *((volatile uint32_t *)addr) = val;

    char buf[32];
    snprintf(buf, sizeof(buf), "ACK:%08lX", (unsigned long)addr);
    Serial.println(buf);
}

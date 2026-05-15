/**
 * dolp_engine.ino — Dolphin Native Binary Engine
 *
 * Simple 5-byte binary protocol for direct register/GPIO control.
 * Companion to DolpStore.js in the Node.js layer.
 *
 * Packet format (5 bytes):
 *   [0xD0][OP][ADDR][VAL][XOR_CHECKSUM]
 *
 * Opcodes:
 *   0x01  WRITE — addr 0x00-0x1F maps to GPIO, 0x20-0x2F maps to PWM
 *   0x02  READ  — respond with [0xD0][ACK][ADDR][VALUE][CS]
 *   0x03  SYNC  — send full register dump
 *
 * For full-featured control (PWM freq, ADC, I2C, hotpatch),
 * use dolp_bridge.ino instead.
 */

#include <Arduino.h>

#define MAGIC     0xD0
#define OP_WRITE  0x01
#define OP_READ   0x02
#define OP_SYNC   0x03

// Virtual register → hardware mapping
// 0x00–0x1F → GPIO pins 0–31
// 0x20–0x2F → PWM on pins 0–15 (analogWrite)

static uint8_t regFile[256] = {0};

void sendPacket(uint8_t op, uint8_t addr, uint8_t val) {
    uint8_t cs = op ^ addr ^ val;
    Serial.write(MAGIC);
    Serial.write(op);
    Serial.write(addr);
    Serial.write(val);
    Serial.write(cs);
    Serial.flush();
}

void processCommand(uint8_t op, uint8_t addr, uint8_t val) {
    regFile[addr] = val; // mirror in virtual register file

    switch (op) {
        case OP_WRITE:
            if (addr < 0x20) {
                // GPIO bank
                pinMode(addr, OUTPUT);
                digitalWrite(addr, val ? HIGH : LOW);
            } else if (addr < 0x30) {
                // PWM bank (addr - 0x20 = pin)
                analogWrite(addr - 0x20, val);
            }
            // Send ACK
            sendPacket(0x05 /*ACK*/, addr, val);
            break;

        case OP_READ:
            if (addr < 0x20) {
                val = digitalRead(addr);
            } else if (addr < 0x30) {
                val = regFile[addr]; // last written PWM value
            }
            sendPacket(OP_READ, addr, val);
            break;

        case OP_SYNC:
            // Send all 256 registers (or just GPIO range)
            for (uint16_t i = 0; i < 32; i++) {
                sendPacket(OP_SYNC, (uint8_t)i, regFile[i]);
            }
            break;

        default:
            // Unknown opcode — send NACK
            sendPacket(0xFF /*NACK*/, addr, 0);
            break;
    }
}

void setup() {
    Serial.begin(115200);
    memset(regFile, 0, sizeof(regFile));
    Serial.println("[DOLPHIN_ENGINE] Ready");
}

void loop() {
    if (Serial.available() < 5) return;

    uint8_t magic = Serial.read();
    if (magic != MAGIC) return; // discard non-magic bytes

    uint8_t op   = Serial.read();
    uint8_t addr = Serial.read();
    uint8_t val  = Serial.read();
    uint8_t cs   = Serial.read();

    // Verify checksum
    if (cs != (op ^ addr ^ val)) {
        Serial.println("[ENGINE] Bad checksum — packet dropped");
        return;
    }

    processCommand(op, addr, val);
}

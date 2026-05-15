/**
 * dolp_vm.ino — Dolphin Bytecode Virtual Machine
 *
 * Flash this ONCE to your ESP8266 / NodeMCU board.
 * After flashing, use DolphinAbsolute from Node.js to upload JS programs
 * that run autonomously (USB not needed after upload).
 *
 * EEPROM layout:
 *   Byte 0: Magic (0xD0) — marks valid program
 *   Byte 1: Length low  byte
 *   Byte 2: Length high byte
 *   Bytes 3+: Bytecode
 *
 * Protocol (from Node.js):
 *   [0xCF][LEN_LOW][LEN_HIGH][byte0][byte1]...[byteN]
 *   Board responds: "SYNC_OK\r\n" then restarts.
 *
 * Opcodes:
 *   0x11  REG_WRITE  [addr 4B LE][val 4B LE]  — direct register write
 *   0x22  GPIO_WRITE [pin 1B][val 1B]          — digitalWrite
 *   0x61  DELAY      [ms_lo 1B][ms_hi 1B]      — delay in ms
 */

#include <Arduino.h>
#include <EEPROM.h>

#define EEPROM_SIZE     512
#define MAGIC_BYTE      0xD0
#define UPLOAD_MAGIC    0xCF
#define HEADER_SIZE     3     // magic + len_lo + len_hi

// Opcodes
#define OP_REG_WRITE    0x11
#define OP_GPIO_WRITE   0x22
#define OP_DELAY        0x61

// ── Forward declarations ──────────────────────────────────────────────────────
void runProgram();
void receiveProgram();
uint16_t readStoredLength();

// ── Setup ─────────────────────────────────────────────────────────────────────
void setup() {
    Serial.begin(115200);
    EEPROM.begin(EEPROM_SIZE);

    pinMode(2,  OUTPUT);
    pinMode(16, OUTPUT);

    // Quick startup blink (2x) to signal ready
    for (int i = 0; i < 2; i++) {
        digitalWrite(2, LOW);  delay(150);
        digitalWrite(2, HIGH); delay(150);
    }

    // Check whether a valid program is stored
    if (EEPROM.read(0) == MAGIC_BYTE) {
        uint16_t len = readStoredLength();
        if (len > 0 && len <= (EEPROM_SIZE - HEADER_SIZE)) {
            Serial.printf("\n[VM] Valid program found (%u bytes) — executing.\n", len);
            runProgram();
            return;
        }
    }

    Serial.println("\n[VM] No program found. Waiting for upload...");
    Serial.println("[DOLPHIN_READY]");
}

// ── Loop ──────────────────────────────────────────────────────────────────────
void loop() {
    // Wait for upload magic byte
    if (Serial.available() > 0 && Serial.read() == UPLOAD_MAGIC) {
        receiveProgram();
    }
}

// ── Receive new bytecode program ──────────────────────────────────────────────
void receiveProgram() {
    // Wait for 2-byte length
    unsigned long deadline = millis() + 2000;
    while (Serial.available() < 2 && millis() < deadline) yield();
    if (Serial.available() < 2) {
        Serial.println("[VM] Timeout waiting for length bytes.");
        return;
    }

    uint8_t  lenLo = Serial.read();
    uint8_t  lenHi = Serial.read();
    uint16_t len   = (uint16_t)lenLo | ((uint16_t)lenHi << 8);

    if (len == 0 || len > (EEPROM_SIZE - HEADER_SIZE)) {
        Serial.printf("[VM] Invalid length: %u (max %u)\n", len, EEPROM_SIZE - HEADER_SIZE);
        return;
    }

    // Receive bytecode bytes
    deadline = millis() + 10000; // 10-second timeout for body
    for (uint16_t i = 0; i < len; i++) {
        while (!Serial.available() && millis() < deadline) yield();
        if (!Serial.available()) {
            Serial.println("[VM] Timeout receiving bytecode.");
            return;
        }
        EEPROM.write(HEADER_SIZE + i, Serial.read());
    }

    // Write header LAST so partial writes don't leave a corrupt magic
    EEPROM.write(1, lenLo);
    EEPROM.write(2, lenHi);
    EEPROM.write(0, MAGIC_BYTE);
    EEPROM.commit();

    Serial.printf("[VM] Stored %u bytes. Rebooting.\n", len);
    Serial.println("SYNC_OK");
    Serial.flush();
    delay(200);
    ESP.restart();
}

// ── Execute stored bytecode ───────────────────────────────────────────────────
void runProgram() {
    uint16_t len = readStoredLength();
    uint16_t pc  = HEADER_SIZE; // program counter (EEPROM offset)
    uint16_t end = HEADER_SIZE + len;

    while (pc < end) {
        uint8_t op = EEPROM.read(pc++);

        switch (op) {

            case OP_GPIO_WRITE: {
                if (pc + 2 > end) return;
                uint8_t pin = EEPROM.read(pc++);
                uint8_t val = EEPROM.read(pc++);
                pinMode(pin, OUTPUT);
                digitalWrite(pin, val ? HIGH : LOW);
                break;
            }

            case OP_DELAY: {
                if (pc + 2 > end) return;
                uint8_t lo = EEPROM.read(pc++);
                uint8_t hi = EEPROM.read(pc++);
                uint16_t ms = (uint16_t)lo | ((uint16_t)hi << 8);
                delay(ms);
                // Also listen for a new upload during delay
                if (Serial.available() && Serial.read() == UPLOAD_MAGIC) {
                    receiveProgram();
                    return;
                }
                break;
            }

            case OP_REG_WRITE: {
                if (pc + 8 > end) return;
                uint32_t addr = 0, val = 0;
                for (int b = 0; b < 4; b++) addr |= ((uint32_t)EEPROM.read(pc++) << (b * 8));
                for (int b = 0; b < 4; b++) val  |= ((uint32_t)EEPROM.read(pc++) << (b * 8));
                if (addr >= 0x60000000) { // Only allow ESP8266 peripheral space
                    *((volatile uint32_t *)addr) = val;
                }
                break;
            }

            default:
                // Unknown opcode — skip (fault tolerance)
                Serial.printf("[VM] Unknown opcode 0x%02X at pc=%u\n", op, pc - 1);
                return;
        }
    }

    // Program finished — restart to run it again (loop behavior)
    ESP.restart();
}

uint16_t readStoredLength() {
    return (uint16_t)EEPROM.read(1) | ((uint16_t)EEPROM.read(2) << 8);
}

/*
 * Dolphin Hardware Bridge Firmware
 * 
 * Flash this ONCE to your device (ESP32 / Arduino Uno / Mega).
 * After this, control everything from Node.js — no recompile needed!
 *
 * Supports: ESP32, Arduino Uno/Mega, RP2040
 * Baud:     115200
 *
 * Protocol: Dolphin Binary Protocol
 *   [0xD0][0x4C][VER][CMD][LEN 4B LE][JSON PAYLOAD][XOR CHECKSUM]
 */

#include <Arduino.h>
#include <ArduinoJson.h>   // Install: Arduino Library Manager → ArduinoJson

// ── Protocol constants ────────────────────────────────────────────────────────
#define MAGIC_0       0xD0
#define MAGIC_1       0x4C
#define PROTO_VERSION 0x01

// CMD codes (must match BinaryProtocol.js)
#define CMD_PING          0x01
#define CMD_PONG          0x02
#define CMD_RESET         0x03
#define CMD_HOTPATCH      0x04
#define CMD_ACK           0x05
#define CMD_ERROR         0xFF

#define CMD_GPIO_MODE     0x10
#define CMD_GPIO_WRITE    0x11
#define CMD_GPIO_READ     0x12
#define CMD_GPIO_WATCH    0x13

#define CMD_PWM_SET       0x20
#define CMD_PWM_STOP      0x21

#define CMD_ADC_READ      0x30
#define CMD_ADC_STREAM    0x31
#define CMD_ADC_STOP      0x32

#define CMD_I2C_WRITE     0x40
#define CMD_I2C_READ      0x41

#define CMD_EVENT_GPIO    0xA0
#define CMD_EVENT_ADC     0xA1

#define MAX_PAYLOAD 512

// ── State ─────────────────────────────────────────────────────────────────────
struct AdcStream {
    bool    active;
    uint8_t pin;
    uint32_t interval;
    uint32_t lastMs;
};

struct GpioWatch {
    bool    active;
    uint8_t pin;
    int     lastVal;
};

static AdcStream  adcStreams[4];
static GpioWatch  gpioWatches[8];

// ── Send a binary packet back to host ────────────────────────────────────────
void sendPacket(uint8_t cmd, const char* jsonStr) {
    uint16_t payLen = strlen(jsonStr);
    uint8_t checksum = 0;
    for (uint16_t i = 0; i < payLen; i++) checksum ^= (uint8_t)jsonStr[i];

    Serial.write(MAGIC_0);
    Serial.write(MAGIC_1);
    Serial.write(PROTO_VERSION);
    Serial.write(cmd);
    // Little-endian 4-byte length
    Serial.write((uint8_t)(payLen & 0xFF));
    Serial.write((uint8_t)((payLen >> 8) & 0xFF));
    Serial.write((uint8_t)((payLen >> 16) & 0xFF));
    Serial.write((uint8_t)((payLen >> 24) & 0xFF));
    Serial.print(jsonStr);
    Serial.write(checksum);
    Serial.flush();
}

void sendAck(uint32_t id, const char* extra = "") {
    char buf[128];
    snprintf(buf, sizeof(buf), "{\"_id\":%u%s}", id, extra);
    sendPacket(CMD_ACK, buf);
}

void sendError(uint32_t id, const char* msg) {
    char buf[128];
    snprintf(buf, sizeof(buf), "{\"_id\":%u,\"msg\":\"%s\"}", id, msg);
    sendPacket(CMD_ERROR, buf);
}

// ── Handle incoming command ───────────────────────────────────────────────────
void handleCommand(uint8_t cmd, uint8_t* payload, uint16_t payLen) {
    StaticJsonDocument<256> doc;
    DeserializationError err = deserializeJson(doc, (char*)payload, payLen);
    if (err) return;

    uint32_t id  = doc["_id"] | 0;
    uint8_t  pin = doc["pin"] | 0;

    switch (cmd) {

        case CMD_PING:
            sendPacket(CMD_PONG, "{\"_id\":0,\"ok\":true}");
            break;

        case CMD_RESET:
            sendAck(id);
            delay(100);
#ifdef ESP32
            ESP.restart();
#else
            // soft reset via watchdog on AVR
            asm volatile ("jmp 0");
#endif
            break;

        case CMD_HOTPATCH: {
            // Device receives JS source — forward to optional interpreter
            // (Duktape / QuickJS port) or simply ACK for now
            sendAck(id);
            break;
        }

        case CMD_GPIO_MODE: {
            const char* mode = doc["mode"] | "OUTPUT";
            if (strcmp(mode, "INPUT") == 0)          pinMode(pin, INPUT);
            else if (strcmp(mode, "INPUT_PULLUP") == 0) pinMode(pin, INPUT_PULLUP);
            else                                      pinMode(pin, OUTPUT);
            sendAck(id);
            break;
        }

        case CMD_GPIO_WRITE: {
            int val = doc["value"] | 0;
            digitalWrite(pin, val ? HIGH : LOW);
            sendAck(id);
            break;
        }

        case CMD_GPIO_READ: {
            int val = digitalRead(pin);
            char buf[64];
            snprintf(buf, sizeof(buf), "{\"_id\":%u,\"value\":%d}", id, val);
            sendPacket(CMD_ACK, buf);
            break;
        }

        case CMD_GPIO_WATCH: {
            // Register watch
            for (int i = 0; i < 8; i++) {
                if (!gpioWatches[i].active) {
                    gpioWatches[i] = { true, pin, digitalRead(pin) };
                    break;
                }
            }
            sendAck(id);
            break;
        }

        case CMD_PWM_SET: {
            uint32_t freq = doc["frequency"] | 1000;
            uint8_t  duty = doc["duty"]      | 128;
#ifdef ESP32
            ledcAttachPin(pin, 0);
            ledcSetup(0, freq, 8);
            ledcWrite(0, duty);
#else
            analogWrite(pin, duty);
#endif
            sendAck(id);
            break;
        }

        case CMD_PWM_STOP: {
#ifdef ESP32
            ledcWrite(0, 0);
            ledcDetachPin(pin);
#else
            analogWrite(pin, 0);
#endif
            sendAck(id);
            break;
        }

        case CMD_ADC_READ: {
            int val = analogRead(pin);
            char buf[64];
            snprintf(buf, sizeof(buf), "{\"_id\":%u,\"value\":%d}", id, val);
            sendPacket(CMD_ACK, buf);
            break;
        }

        case CMD_ADC_STREAM: {
            uint32_t interval = doc["interval"] | 100;
            for (int i = 0; i < 4; i++) {
                if (!adcStreams[i].active) {
                    adcStreams[i] = { true, pin, interval, 0 };
                    break;
                }
            }
            sendAck(id);
            break;
        }

        case CMD_ADC_STOP: {
            for (int i = 0; i < 4; i++) {
                if (adcStreams[i].active && adcStreams[i].pin == pin) {
                    adcStreams[i].active = false;
                }
            }
            sendAck(id);
            break;
        }

        default:
            sendError(id, "unknown_cmd");
            break;
    }
}

// ── Packet reader state machine ───────────────────────────────────────────────
enum ReadState { WAIT_MAGIC0, WAIT_MAGIC1, WAIT_VER, WAIT_CMD,
                 WAIT_LEN0, WAIT_LEN1, WAIT_LEN2, WAIT_LEN3,
                 WAIT_PAYLOAD, WAIT_CHECKSUM };

static ReadState  rxState   = WAIT_MAGIC0;
static uint8_t    rxCmd     = 0;
static uint32_t   rxPayLen  = 0;
static uint32_t   rxPayIdx  = 0;
static uint8_t    rxPayload[MAX_PAYLOAD];
static uint8_t    rxLenBuf[4];
static uint8_t    rxLenIdx  = 0;

void processByte(uint8_t b) {
    switch (rxState) {
        case WAIT_MAGIC0:   if (b == MAGIC_0) rxState = WAIT_MAGIC1; break;
        case WAIT_MAGIC1:   if (b == MAGIC_1) rxState = WAIT_VER; else rxState = WAIT_MAGIC0; break;
        case WAIT_VER:      rxState = WAIT_CMD; break;
        case WAIT_CMD:      rxCmd = b; rxState = WAIT_LEN0; rxLenIdx = 0; break;
        case WAIT_LEN0: case WAIT_LEN1: case WAIT_LEN2: case WAIT_LEN3:
            rxLenBuf[rxLenIdx++] = b;
            if (rxLenIdx == 4) {
                rxPayLen = (uint32_t)rxLenBuf[0] | ((uint32_t)rxLenBuf[1] << 8)
                         | ((uint32_t)rxLenBuf[2] << 16) | ((uint32_t)rxLenBuf[3] << 24);
                rxPayIdx = 0;
                rxState  = (rxPayLen > 0) ? WAIT_PAYLOAD : WAIT_CHECKSUM;
            } else {
                rxState = (ReadState)(rxState + 1);
            }
            break;
        case WAIT_PAYLOAD:
            if (rxPayIdx < MAX_PAYLOAD) rxPayload[rxPayIdx] = b;
            rxPayIdx++;
            if (rxPayIdx >= rxPayLen) rxState = WAIT_CHECKSUM;
            break;
        case WAIT_CHECKSUM:
            // Verify XOR checksum
            {
                uint8_t xorVal = 0;
                for (uint32_t i = 0; i < rxPayLen && i < MAX_PAYLOAD; i++) xorVal ^= rxPayload[i];
                if (xorVal == b) {
                    handleCommand(rxCmd, rxPayload, (uint16_t)min(rxPayLen, (uint32_t)MAX_PAYLOAD));
                }
            }
            rxState = WAIT_MAGIC0;
            break;
    }
}

// ── Arduino main ─────────────────────────────────────────────────────────────
void setup() {
    Serial.begin(115200);
    memset(adcStreams, 0, sizeof(adcStreams));
    memset(gpioWatches, 0, sizeof(gpioWatches));
}

void loop() {
    // Read incoming bytes
    while (Serial.available()) {
        processByte(Serial.read());
    }

    // ADC streams
    uint32_t now = millis();
    for (int i = 0; i < 4; i++) {
        if (adcStreams[i].active && (now - adcStreams[i].lastMs >= adcStreams[i].interval)) {
            adcStreams[i].lastMs = now;
            int val = analogRead(adcStreams[i].pin);
            char buf[64];
            snprintf(buf, sizeof(buf), "{\"pin\":%d,\"value\":%d}", adcStreams[i].pin, val);
            sendPacket(CMD_EVENT_ADC, buf);
        }
    }

    // GPIO watches (interrupt-free polling)
    for (int i = 0; i < 8; i++) {
        if (gpioWatches[i].active) {
            int cur = digitalRead(gpioWatches[i].pin);
            if (cur != gpioWatches[i].lastVal) {
                gpioWatches[i].lastVal = cur;
                char buf[64];
                snprintf(buf, sizeof(buf), "{\"pin\":%d,\"value\":%d}", gpioWatches[i].pin, cur);
                sendPacket(CMD_EVENT_GPIO, buf);
            }
        }
    }
}

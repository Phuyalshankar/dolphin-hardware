/*
 * dolphin_bridge.ino — Dolphin Hardware Bridge Firmware v2.1
 *
 * Flash this ONCE to your device (ESP32 / Arduino Uno / Mega / ESP8266).
 * After flashing, control everything from Node.js — no recompile needed!
 *
 * Supports: ESP32, ESP8266, Arduino Uno/Mega, RP2040
 * Baud:     115200
 * Library:  ArduinoJson (install via Library Manager → ArduinoJson by Benoit Blanchon)
 *
 * Protocol: Dolphin Binary Protocol v1
 *   [0xD0][0x4C][VER 1B][CMD 1B][LEN 4B LE][JSON payload][XOR checksum 1B]
 *
 * Full protocol spec: core/BinaryProtocol.js
 */

#include <Arduino.h>
#include <ArduinoJson.h>

// ── Protocol constants ────────────────────────────────────────────────────────
#define MAGIC_0       0xD0
#define MAGIC_1       0x4C
#define PROTO_VERSION 0x01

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

#define MAX_PAYLOAD       512
#define MAX_ADC_STREAMS   4
#define MAX_GPIO_WATCHES  8

// ── State ─────────────────────────────────────────────────────────────────────
struct AdcStream {
    bool     active;
    uint8_t  pin;
    uint32_t interval;
    uint32_t lastMs;
};

struct GpioWatch {
    bool    active;
    uint8_t pin;
    int     lastVal;
};

static AdcStream  adcStreams[MAX_ADC_STREAMS]   = {};
static GpioWatch  gpioWatches[MAX_GPIO_WATCHES] = {};

// ── Packet sender ─────────────────────────────────────────────────────────────
void sendPacket(uint8_t cmd, const char *jsonStr) {
    uint16_t payLen  = strlen(jsonStr);
    uint8_t  checksum = 0;
    for (uint16_t i = 0; i < payLen; i++) checksum ^= (uint8_t)jsonStr[i];

    Serial.write(MAGIC_0);
    Serial.write(MAGIC_1);
    Serial.write(PROTO_VERSION);
    Serial.write(cmd);
    Serial.write((uint8_t)(payLen        & 0xFF));
    Serial.write((uint8_t)((payLen >> 8) & 0xFF));
    Serial.write((uint8_t)0x00);
    Serial.write((uint8_t)0x00);
    Serial.print(jsonStr);
    Serial.write(checksum);
    Serial.flush();
}

void sendAck(uint32_t id, const char *extra = "") {
    char buf[160];
    snprintf(buf, sizeof(buf), "{\"_id\":%lu%s}", (unsigned long)id, extra);
    sendPacket(CMD_ACK, buf);
}

void sendError(uint32_t id, const char *msg) {
    char buf[160];
    snprintf(buf, sizeof(buf), "{\"_id\":%lu,\"msg\":\"%s\"}", (unsigned long)id, msg);
    sendPacket(CMD_ERROR, buf);
}

// ── Command handler ───────────────────────────────────────────────────────────
void handleCommand(uint8_t cmd, uint8_t *payload, uint16_t payLen) {
    StaticJsonDocument<256> doc;
    if (deserializeJson(doc, (char *)payload, payLen) != DeserializationError::Ok) {
        return;
    }

    uint32_t id  = doc["_id"]  | 0;
    uint8_t  pin = doc["pin"]  | 0;

    switch (cmd) {

        case CMD_PING:
            sendPacket(CMD_PONG, "{\"_id\":0,\"ok\":true}");
            break;

        case CMD_RESET:
            sendAck(id);
            delay(100);
#if defined(ESP32) || defined(ESP8266)
            ESP.restart();
#else
            asm volatile ("jmp 0");
#endif
            break;

        case CMD_HOTPATCH:
            // ACK — JS interpreter integration is board-specific
            sendAck(id);
            break;

        case CMD_GPIO_MODE: {
            const char *mode = doc["mode"] | "OUTPUT";
            if      (strcmp(mode, "INPUT")        == 0) pinMode(pin, INPUT);
            else if (strcmp(mode, "INPUT_PULLUP") == 0) pinMode(pin, INPUT_PULLUP);
            else                                        pinMode(pin, OUTPUT);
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
            snprintf(buf, sizeof(buf), ",\"value\":%d", val);
            sendAck(id, buf);
            break;
        }

        case CMD_GPIO_WATCH: {
            for (int i = 0; i < MAX_GPIO_WATCHES; i++) {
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
            char buf[32];
            snprintf(buf, sizeof(buf), ",\"value\":%d", val);
            sendAck(id, buf);
            break;
        }

        case CMD_ADC_STREAM: {
            uint32_t interval = doc["interval"] | 100;
            for (int i = 0; i < MAX_ADC_STREAMS; i++) {
                if (!adcStreams[i].active) {
                    adcStreams[i] = { true, pin, interval, 0 };
                    break;
                }
            }
            sendAck(id);
            break;
        }

        case CMD_ADC_STOP: {
            for (int i = 0; i < MAX_ADC_STREAMS; i++) {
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
enum ReadState {
    WAIT_MAGIC0, WAIT_MAGIC1, WAIT_VER, WAIT_CMD,
    WAIT_LEN0, WAIT_LEN1, WAIT_LEN2, WAIT_LEN3,
    WAIT_PAYLOAD, WAIT_CHECKSUM
};

static ReadState rxState  = WAIT_MAGIC0;
static uint8_t   rxCmd    = 0;
static uint32_t  rxPayLen = 0;
static uint32_t  rxPayIdx = 0;
static uint8_t   rxPayload[MAX_PAYLOAD];
static uint8_t   rxLenBuf[4];
static uint8_t   rxLenIdx = 0;

void processByte(uint8_t b) {
    switch (rxState) {
        case WAIT_MAGIC0:
            if (b == MAGIC_0) rxState = WAIT_MAGIC1;
            break;
        case WAIT_MAGIC1:
            rxState = (b == MAGIC_1) ? WAIT_VER : WAIT_MAGIC0;
            break;
        case WAIT_VER:
            rxState = WAIT_CMD;
            break;
        case WAIT_CMD:
            rxCmd = b; rxLenIdx = 0; rxState = WAIT_LEN0;
            break;
        case WAIT_LEN0: case WAIT_LEN1: case WAIT_LEN2: case WAIT_LEN3:
            rxLenBuf[rxLenIdx++] = b;
            if (rxLenIdx == 4) {
                rxPayLen = (uint32_t)rxLenBuf[0]
                         | ((uint32_t)rxLenBuf[1] << 8)
                         | ((uint32_t)rxLenBuf[2] << 16)
                         | ((uint32_t)rxLenBuf[3] << 24);
                rxPayIdx = 0;
                rxState  = (rxPayLen > 0) ? WAIT_PAYLOAD : WAIT_CHECKSUM;
            } else {
                rxState = (ReadState)(rxState + 1);
            }
            break;
        case WAIT_PAYLOAD:
            if (rxPayIdx < MAX_PAYLOAD) rxPayload[rxPayIdx] = b;
            if (++rxPayIdx >= rxPayLen) rxState = WAIT_CHECKSUM;
            break;
        case WAIT_CHECKSUM: {
            uint8_t xorVal = 0;
            uint32_t safeLen = min(rxPayLen, (uint32_t)MAX_PAYLOAD);
            for (uint32_t i = 0; i < safeLen; i++) xorVal ^= rxPayload[i];
            if (xorVal == b) {
                handleCommand(rxCmd, rxPayload, (uint16_t)safeLen);
            }
            rxState = WAIT_MAGIC0;
            break;
        }
    }
}

// ── Arduino main ──────────────────────────────────────────────────────────────
void setup() {
    Serial.begin(115200);
    memset(adcStreams,  0, sizeof(adcStreams));
    memset(gpioWatches, 0, sizeof(gpioWatches));
    // Send ping to signal readiness to host
    sendPacket(CMD_PONG, "{\"_id\":0,\"ok\":true,\"fw\":\"dolphin_bridge_v2.1\"}");
}

void loop() {
    while (Serial.available()) {
        processByte((uint8_t)Serial.read());
    }

    uint32_t now = millis();

    // ADC streams
    for (int i = 0; i < MAX_ADC_STREAMS; i++) {
        AdcStream &s = adcStreams[i];
        if (s.active && (now - s.lastMs >= s.interval)) {
            s.lastMs = now;
            int val = analogRead(s.pin);
            char buf[48];
            snprintf(buf, sizeof(buf), "{\"pin\":%d,\"value\":%d}", s.pin, val);
            sendPacket(CMD_EVENT_ADC, buf);
        }
    }

    // GPIO watches (polling)
    for (int i = 0; i < MAX_GPIO_WATCHES; i++) {
        GpioWatch &w = gpioWatches[i];
        if (w.active) {
            int cur = digitalRead(w.pin);
            if (cur != w.lastVal) {
                w.lastVal = cur;
                char buf[48];
                snprintf(buf, sizeof(buf), "{\"pin\":%d,\"value\":%d}", w.pin, cur);
                sendPacket(CMD_EVENT_GPIO, buf);
            }
        }
    }
}

# Pre-compiled Dolphin Bridge Firmware

यो directory मा pre-compiled firmware files राख्नु पर्छ ता कि
`dolphin-hw setup` command ले Arduino IDE बिना नै board flash गर्न सकोस्।

## Files expected here:

| File | Board |
|------|-------|
| `dolphin_bridge_esp8266.bin` | ESP8266 / NodeMCU |
| `dolphin_bridge_esp32.bin`   | ESP32 |
| `dolphin_bridge_uno.hex`     | Arduino Uno |
| `dolphin_bridge_mega.hex`    | Arduino Mega 2560 |

## आफैं compile गर्ने तरिका:

यदि arduino-cli छ भने एकपटक compile गर्नुस् र files यहाँ राख्नुस्:

```bash
# ESP8266
arduino-cli compile --fqbn esp8266:esp8266:nodemcuv2 \
  --output-dir firmware/precompiled \
  firmware/dolphin_bridge/dolphin_bridge.ino

# ESP32
arduino-cli compile --fqbn esp32:esp32:esp32 \
  --output-dir firmware/precompiled \
  firmware/dolphin_bridge/dolphin_bridge.ino

# Arduino Uno
arduino-cli compile --fqbn arduino:avr:uno \
  --output-dir firmware/precompiled \
  firmware/dolphin_bridge/dolphin_bridge.ino
```

## GitHub Releases मा upload गर्ने:

Compiled files GitHub Release v2.1.0 मा upload गर्नुस्:
  https://github.com/Phuyalshankar/dolphin-hardware/releases/new

Tag: `v2.1.0`
Files: माथिका सबै .bin र .hex files

त्यसपछि `dolphin-hw setup esp8266 COM5` ले automatically download + flash गर्नेछ।

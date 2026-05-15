# 🐬 Dolphin Hardware v2.1

A production-grade JavaScript-to-Hardware framework that lets you control microcontrollers from Node.js using a clean, async API — no C++ required.

## ✨ Features

| Feature | Description |
|---------|-------------|
| **Zero C++** | Write JS, deploy to hardware |
| **Standalone Mode** | Flash a program to EEPROM — runs without USB |
| **Full Async API** | GPIO, PWM, ADC, I2C — all async/await |
| **CLI Pipeline** | `dolphin-hw flash blink.js esp32 COM3` |
| **HotPatch** | Update device logic at runtime, no reflash |
| **Binary Protocol** | Reliable framed binary protocol with XOR checksum |
| **Multi-board** | Arduino Uno/Mega, ESP32, ESP8266, Pi Pico, STM32 |

## 📂 Project Structure

```
dolphin-hardware/
├── index.js                  Main entry — exports Board, DolphinAbsolute, etc.
├── DolphinIoT.js             Unified hardware + HTTP server class
├── monitor.js                Serial monitor utility
├── bootstrap.js              First-time board setup helper
├── bin/
│   └── cli.js                CLI tool (dolphin-hw)
├── compiler/
│   ├── boards.js             Supported board configs
│   ├── JSToCpp.js            JS → Arduino C++ transpiler (regex-based)
│   ├── StandaloneCompiler.js JS → Arduino C++ (AST-based)
│   ├── BytecodeCompiler.js   JS → compact opcodes (for Standalone Mode)
│   ├── SmartUploader.js      Upload bytecode to EEPROM
│   └── BoardCompiler.js      arduino-cli wrapper (compile + flash)
├── core/
│   ├── HardwareRuntime.js    Full async board API (GPIO, PWM, ADC, I2C)
│   ├── BinaryProtocol.js     Packet encode/decode + streaming parser
│   ├── DolphinAbsolute.js    Compile + upload standalone programs
│   ├── DolphinNativeBridge.js Low-level raw serial bridge
│   ├── DolpStore.js          Virtual register file (simple 5-byte protocol)
│   ├── NativeFlasher.js      esptool wrapper for direct .bin flashing
│   └── RegisterMap.js        ESP8266 hardware register addresses
├── firmware/
│   └── dolphin_bridge/
│       └── dolphin_bridge.ino  ← Flash this to your board (recommended)
├── mcu/
│   ├── dolp_vm.ino           Standalone bytecode VM (for EEPROM programs)
│   ├── dolp_engine.ino       Simple 5-byte protocol engine
│   └── register_proxy.ino    Direct register proxy (advanced)
└── examples/
    ├── blink.js              Simple LED blink (CLI transpile target)
    ├── analog_stream.js      Live ADC streaming
    ├── hotpatch_demo.js      Runtime logic injection
    ├── all_in_one.js         Hardware + REST API
    ├── smart_hub.js          GPIO over HTTP
    ├── smart_sensor.js       Sensor with threshold alerts
    └── full_stack_hw.js      Board + REST API + PostgreSQL
```

## 🛠️ Quick Start — Arduino IDE कहिल्यै चाहिँदैन!

### 1. Install

```bash
npm install dolphin-hardware
```

### 2. Board Setup — एक command मात्र! (No Arduino IDE)

```bash
# ESP8266 / NodeMCU
dolphin-hw setup esp8266 COM5

# ESP32
dolphin-hw setup esp32 /dev/ttyUSB0

# Arduino Uno
dolphin-hw setup uno COM3

# Arduino Mega
dolphin-hw setup mega COM3

# esptool नभए auto-install गर्न:
dolphin-hw setup esp8266 COM5 --install-tools
```

यो command ले:
1. Pre-compiled firmware download गर्छ
2. esptool / avrdude मार्फत board मा flash गर्छ
3. Arduino IDE, arduino-cli — **कुनै पनि चाहिँदैन**

### Required tools (एउटा मात्र):

| Board | Tool | Install |
|-------|------|---------|
| ESP8266, ESP32 | `esptool.py` | `pip install esptool` |
| Arduino Uno, Mega | `avrdude` | `winget install avrdudes.avrdude` |

### 3. Control from Node.js

```js
import { Board } from 'dolphin-hardware';

await Board.connect('COM5');          // or '/dev/ttyUSB0' on Linux/macOS

await Board.gpio.mode(13, 'OUTPUT');
await Board.gpio.write(13, 1);        // HIGH
console.log(await Board.gpio.read(2)); // digitalRead

const val = await Board.adc.read(0);  // analogRead A0

await Board.adc.stream(0, 100, (v) => console.log('A0:', v)); // stream every 100ms

await Board.disconnect();
```

## 🖥️ CLI Reference

```bash
# Check toolchain
dolphin-hw check

# List supported boards
dolphin-hw boards

# List connected serial ports
dolphin-hw ports

# Preview generated C++ without compiling
dolphin-hw preview examples/blink.js uno

# Compile JS to board binary
dolphin-hw build examples/blink.js esp32

# Compile + Flash in one step
dolphin-hw flash examples/blink.js uno COM3
dolphin-hw flash examples/blink.js esp32 /dev/ttyUSB0
dolphin-hw flash examples/blink.js esp8266 COM5 --verbose
```

## 🚀 Standalone Mode (Unplug & Run)

Flash `mcu/dolp_vm.ino` to your ESP8266, then:

```js
import { DolphinAbsolute } from 'dolphin-hardware';

const dolphin = new DolphinAbsolute('COM5');
await dolphin.deploy(`
    gpio.write(2, 1);
    delay(500);
    gpio.write(2, 0);
    delay(500);
`);
// Board now runs this program autonomously — USB not required!
```

## 🌐 Unified IoT (Hardware + HTTP)

```js
import { DolphinIoT } from 'dolphin-hardware/DolphinIoT.js';

const iot = new DolphinIoT({ port: 'COM5', serverPort: 8080 });

iot.hardware((gpio, adc) => {
    gpio.mode(2, 'OUTPUT');
});

iot.api((app, board) => {
    app.post('/led', async (req, res) => {
        await board.gpio.write(2, req.body.on ? 0 : 1);
        res.json({ ok: true });
    });
});

await iot.start();
// Hardware connected + HTTP server running at http://localhost:8080
```

## 📡 Serial Monitor

```bash
node monitor.js COM5
node monitor.js /dev/ttyUSB0 9600
```

## 🔧 Supported Boards

| ID | Board | Notes |
|----|-------|-------|
| `uno` | Arduino Uno | `arduino:avr:uno` |
| `mega` | Arduino Mega 2560 | `arduino:avr:mega` |
| `esp32` | ESP32 | `esp32:esp32:esp32` |
| `esp8266` | ESP8266 / NodeMCU | `esp8266:esp8266:nodemcuv2` |
| `pico` | Raspberry Pi Pico | `rp2040:rp2040:rpipico` |
| `stm32` | STM32 Blue Pill | `STMicroelectronics:stm32:...` |

## ⚙️ CI/CD Pipeline (GitHub Actions)

Repository मा push गरेपछि automatically:

### 1. `ci.yml` — हरेक push/PR मा run हुन्छ:
- ESM consistency check (कुनै `require()` छैन भनेर verify)
- सबै exports काम गर्छन् भनेर check
- `JSToCpp` transpiler test (gpio → C++ सही भयो कि भएन)
- `BinaryProtocol` encode/decode roundtrip + checksum test
- `BytecodeCompiler` opcode test
- Board configs validate

### 2. `build-firmware.yml` — `v*` tag push गर्दा run हुन्छ:
- ESP8266, ESP32, Uno, Mega — **४ boards parallel मा compile**
- Pre-compiled `.bin` / `.hex` files GitHub Release मा automatically upload
- Release notes automatically generate

### Release बनाउने तरिका:
```bash
git tag v2.1.0
git push origin v2.1.0
# → GitHub Actions ले automatically सबै boards compile गरेर Release बनाउँछ
# → dolphin-hw setup esp8266 COM5 ले त्यही Release बाट download गर्छ
```

### Manual trigger पनि हुन्छ:
GitHub → Actions → "Build & Release Firmware" → "Run workflow" → tag नाम हाल्नुस्

## 🐛 Bugs Fixed in v2.1

- **CLI crash**: `bin/cli.js` used `require()` in an ESM package — converted to ESM imports
- **DolphinIoT crash**: `DolphinNative` not exported from `index.js`; missing `hardware()` and `api()` methods
- **DolphinIoT crash**: Imported non-existent `dolphin-server-modules` package
- **SmartUploader data corruption**: Binary length stored in 1 byte (max 255), now uses 2 bytes LE (max 65535)
- **dolp_vm.ino data loss**: EEPROM was wiped on every boot — standalone programs were erased on power cycle
- **HardwareRuntime**: Missing `disconnect()`, static `listPorts()`, and `hotpatch()` methods
- **HardwareRuntime**: Timed-out requests leaked from `_pending` Map — now cleaned up
- **BinaryProtocol**: `decode()` did not verify XOR checksum — now validates
- **Missing dependency**: `@serialport/parser-readline` not in `package.json`
- **Module mismatch**: `compiler/BoardCompiler.js`, `compiler/JSToCpp.js`, `compiler/boards.js` used CJS `module.exports` in an ESM package
- **RegisterMap**: Missing pin entries (4, 5, 12, 13, 14)

## 📜 License

MIT — Dolphin Framework, built for the next generation of IoT developers.

# 🐬 Dolphin Native IoT Framework (v2.0)

A high-performance JavaScript-to-Hardware framework that compiles JS logic into compact binary opcodes for direct register manipulation on microcontrollers.

## 🚀 Features
- **Zero Arduino IDE:** Write logic in JS, deploy via Node.js.
- **Standalone Mode:** Flash logic to the board's internal memory. Unplug the USB and it still runs!
- **100% Native Control:** Direct hardware register access from JavaScript.
- **Ultra-Lightweight:** Compiled bytecode is extremely small and fast.
- **Integrated Server:** Seamlessly connects with `dolphin-server-modules`.

## 📂 Project Structure
- `core/`: Binary store and register mapping logic.
- `compiler/`: AST-based JS to Bytecode compiler.
- `mcu/`: The C++ Virtual Machine (Dolphin Engine).
- `index.js`: Unified API for developers.

## 🛠️ How to Use

### 1. Flash the Dolphin Engine (One-time)
Flash `mcu/dolp_vm.ino` to your NodeMCU using Arduino IDE or the provided flasher.

### 2. Deploy your JS Logic
Create a script like `app.js`:

```javascript
import { DolphinAbsolute } from './dolphin-hardware';

const dolphin = new DolphinAbsolute('COM5');

const myLogic = `
    reg.write(0x60000704, 1); // Direct Register Write
    delay(1000);
    digitalWrite(2, 0);       // High-level API
`;

await dolphin.deploy(myLogic);
```

### 3. Run and Unplug
```bash
node app.js
```
Once deployed, the board runs autonomously from its own internal **Binary Store**.

## 📜 License
Dolphin Framework - Developed for the next generation of IoT developers.

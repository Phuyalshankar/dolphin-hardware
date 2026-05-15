import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

async function setup() {
    const port = "COM5";
    const fqbn = "esp8266:esp8266:nodemcuv2"; // NodeMCU
    const sketchPath = path.resolve("./firmware/dolphin_bridge/dolphin_bridge.ino");

    console.log("🛠️ Dolphin Hardware Auto-Setup Starting...");

    try {
        // १. ESP8266 को कोर इन्स्टल गर्ने (यदि छैन भने)
        console.log("📥 Checking/Installing ESP8266 Core...");
        execSync(`arduino-cli core install esp8266:esp8266`, { stdio: 'inherit' });

        // २. ArduinoJson लाइब्रेरी इन्स्टल गर्ने
        console.log("📥 Installing ArduinoJson Library...");
        execSync(`arduino-cli lib install ArduinoJson`, { stdio: 'inherit' });

        // ३. कम्पाइल गर्ने
        console.log("⚙️ Compiling Firmware...");
        execSync(`arduino-cli compile --fqbn ${fqbn} ${path.dirname(sketchPath)}`, { stdio: 'inherit' });

        // ४. अपलोड गर्ने
        console.log(`🚀 Flashing Firmware to ${port}...`);
        execSync(`arduino-cli upload -p ${port} --fqbn ${fqbn} ${path.dirname(sketchPath)}`, { stdio: 'inherit' });

        console.log("\n✅ Board is Ready! Now you can run the server.");
    } catch (err) {
        console.error("\n❌ Setup Failed:", err.message);
        console.log("\nसुझाव: 'arduino-cli' इन्स्टल छ कि छैन चेक गर्नुहोस्।");
    }
}

setup();

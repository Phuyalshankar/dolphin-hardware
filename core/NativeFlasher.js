import { exec } from 'child_process';
import path from 'path';

/**
 * Dolphin Native Flasher
 * 
 * यसले कुनै पनि Arduino IDE बिना सिधै .bin फाइल 
 * बोर्डमा (ESP8266/NodeMCU) अपलोड गर्छ।
 */
export async function flashNative(port, binPath) {
    console.log(`🚀 Flashing Dolphin Native Engine to ${port}...`);
    
    // हामी esptool प्रयोग गर्छौँ (जुन Node.js बाट सिधै चल्छ)
    const cmd = `esptool.py --port ${port} --baud 115200 write_flash 0x0 ${binPath}`;
    
    return new Promise((resolve, reject) => {
        exec(cmd, (error, stdout, stderr) => {
            if (error) {
                console.error(`❌ Flash Failed: ${error.message}`);
                return reject(error);
            }
            console.log(stdout);
            console.log("✅ Native Engine Uploaded Successfully!");
            resolve();
        });
    });
}

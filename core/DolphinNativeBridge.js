import { SerialPort } from 'serialport';

/**
 * Dolphin Native Bridge
 * 
 * यसले तपाईंको JS कोडलाई सिधै बोर्डमा पठाउँछ र रन गर्छ।
 * कुनै कम्पाइलेसनको जरुरत पर्दैन।
 */
export class DolphinNativeBridge {
    constructor(portPath) {
        this.port = new SerialPort({ path: portPath, baudRate: 115200 });
        this.connected = false;
    }

    async connect() {
        return new Promise((resolve) => {
            this.port.on('open', () => {
                this.connected = true;
                console.log("🔗 Native Link Established!");
                resolve();
            });
        });
    }

    /**
     * बोर्डमा सिधै JS कोड पठाउने
     */
    execute(jsCode) {
        if (!this.connected) throw new Error("Not connected to board");
        
        // बोर्डको इन्टरप्रेटरले बुझ्ने गरी कोड पठाउने
        this.port.write(jsCode + '\n');
        console.log("⚡ Code Injected Successfully!");
    }

    /**
     * सिधै पिन कन्ट्रोल गर्ने (Native Commands)
     */
    digitalWrite(pin, state) {
        const cmd = `digitalWrite(${pin}, ${state});`;
        this.execute(cmd);
    }
}

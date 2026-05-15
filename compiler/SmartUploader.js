import { SerialPort } from 'serialport';

export class SmartUploader {
    constructor(portPath) {
        this.port = new SerialPort({ path: portPath, baudRate: 115200 });
    }

    async deploy(binary) {
        console.log("🛠️ Starting Precise Sync...");
        
        return new Promise((resolve) => {
            // १. [0xCF][Length (1 byte)]
            this.port.write(Buffer.from([0xCF, binary.length]));
            
            let i = 0;
            const sendNext = () => {
                if (i >= binary.length) {
                    console.log("\n✨ Sync Complete!");
                    resolve();
                    return;
                }
                this.port.write(Buffer.from([binary[i]]));
                i++;
                setTimeout(sendNext, 10);
            };

            setTimeout(sendNext, 500);
        });
    }
}

import { EventEmitter } from 'events';

export class MockHardware extends EventEmitter {
    constructor() {
        super();
        this.pins = {};
    }

    async connect(port) {
        console.log(`[MOCK] Simulated connection to ${port} ✅`);
        return true;
    }

    gpio = {
        mode: (pin, mode) => console.log(`[MOCK] Pin ${pin} mode set to ${mode}`),
        write: (pin, val) => {
            this.pins[pin] = val;
            console.log(`[MOCK] Pin ${pin} is now ${val ? 'HIGH' : 'LOW'}`);
        }
    };

    adc = {
        stream: (pin, interval, cb) => {
            console.log(`[MOCK] Starting ADC stream on pin ${pin}`);
            setInterval(() => cb(Math.floor(Math.random() * 1024)), interval);
        }
    };
}

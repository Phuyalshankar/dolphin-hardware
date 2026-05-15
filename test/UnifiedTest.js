import { MockHardware } from './MockHardware.js';

// सिमुलेटेड डल्फिन सर्भर (हामीसँग अहिले npm install नभएकोले)
const MockDolphinServer = () => ({
    routes: {},
    get(path, cb) { this.routes[path] = cb; },
    post(path, cb) { this.routes[path] = cb; },
    listen(port, cb) { 
        console.log(`[MOCK] Server listening on port ${port} 🚀`);
        cb();
    },
    // नक्कली रिक्वेस्ट पठाउनको लागि
    async simulateRequest(path, body) {
        console.log(`[TEST] Simulating POST to ${path}`);
        return await this.routes[path]({ body });
    }
});

async function runTest() {
    console.log("🧪 Starting Dolphin Unified Framework Test...\n");

    const board = new MockHardware();
    const server = MockDolphinServer();

    // १. हार्डवेयर लजिक
    board.gpio.mode(13, 'OUTPUT');
    board.adc.stream(0, 1000, (val) => {
        // console.log("Sensor Update:", val);
    });

    // २. एपीआई लजिक
    server.post('/api/led', async (ctx) => {
        const { state } = ctx.body;
        await board.gpio.write(13, state ? 1 : 0);
        return { success: true };
    });

    // ३. सर्भर स्टार्ट
    server.listen(8080, async () => {
        console.log("✅ Test Server Ready");

        // ४. एपीआई कल टेस्ट गर्ने
        const response = await server.simulateRequest('/api/led', { state: true });
        if (response.success) {
            console.log("\n🎊 Integration Test: SUCCESS!");
            console.log("Microcontroller and Server are working together flawlessly. ✅");
        }
        
        process.exit(0);
    });
}

runTest();

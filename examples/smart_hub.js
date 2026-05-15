import { DolphinIoT } from '../DolphinIoT.js';

const iot = new DolphinIoT({
    port: 'COM5',
    serverPort: 8080
});

async function run() {
    const { app, board } = await iot.start();

    // API Endpoint (Hardware Control)
    app.post('/api/light', async (ctx) => {
        const { on } = ctx.body;
        await board.digitalWrite(2, on ? 0 : 1); // NodeMCU active LOW
        return { success: true, status: on ? 'ON' : 'OFF' };
    });

    app.get('/api/status', () => {
        return { platform: "Dolphin Native IoT", status: "Running" };
    });

    console.log("✅ Smart Hub is ready!");
}

run().catch(console.error);

import { DolphinIoT } from '../DolphinIoT.js';

// १. फ्रेमवर्क इन्स्ट्यान्स
const iot = new DolphinIoT({
    port: 'COM5',       // NodeMCU Port
    serverPort: 8080    // API Port
});

// २. माइक्रो-कन्ट्रोलर लजिक (Microcontroller Programming)
iot.hardware((gpio, adc) => {
    // NodeMCU built-in LED
    const led = 2;
    gpio.mode(led, 'OUTPUT');
    
    // LED लाई हरेक २ सेकेन्डमा टगल गर्ने (Autonomous logic)
    let state = 0;
    setInterval(async () => {
        state = state === 0 ? 1 : 0;
        await gpio.write(led, state);
        console.log(`[BOARD] LED Toggled: ${state === 0 ? 'ON' : 'OFF'}`);
    }, 2000);
});

// ३. सर्भर र API लजिक
iot.api((app, board) => {
    
    app.get('/', () => {
        return { 
            status: "Dolphin IoT Gateway: ACTIVE",
            board: "NodeMCU (ESP8266)",
            port: "COM5"
        };
    });

    // API बाट LED कन्ट्रोल गर्ने
    app.post('/led', async (ctx) => {
        const { on } = ctx.body;
        await board.gpio.write(2, on ? 0 : 1); // NodeMCU active LOW
        return { success: true, led: on ? "ON" : "OFF" };
    });
});

// ४. स्टार्ट
iot.start();

import { createDolphinServer } from 'dolphin-server-modules/server';
import { DolphinNative } from './index.js';

/**
 * 🐬 Dolphin IoT Unified Engine (v2)
 * Server + Database + Native Hardware Register Access
 */
export class DolphinIoT {
    constructor(config = {}) {
        this.config = config;
        this.board = new DolphinNative(config.port || 'COM5');
        this.server = createDolphinServer();
    }

    async start() {
        console.log("🌊 Dolphin IoT Unified Engine: Starting...");

        // १. बोर्ड कनेक्ट गर्ने
        await this.board.connect();
        console.log("🔗 Native Hardware Linked!");

        // २. सर्भर स्टार्ट गर्ने
        const port = this.config.serverPort || 3000;
        this.server.listen(port, () => {
            console.log(`🚀 Unified Dashboard running on http://localhost:${port}`);
        });

        return { app: this.server, board: this.board };
    }
}

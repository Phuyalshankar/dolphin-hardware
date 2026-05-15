import { HardwareRuntime } from './core/HardwareRuntime.js';

/**
 * DolphinIoT — Unified IoT engine: hardware + HTTP server in one class.
 *
 * Usage:
 *   import { DolphinIoT } from 'dolphin-hardware/DolphinIoT.js';
 *
 *   const iot = new DolphinIoT({ port: 'COM5', serverPort: 8080 });
 *
 *   iot.hardware((gpio, adc) => {
 *       gpio.mode(2, 'OUTPUT');
 *       setInterval(() => gpio.write(2, 1), 2000);
 *   });
 *
 *   iot.api((app, board) => {
 *       app.get('/status', (req, res) => res.json({ ok: true }));
 *   });
 *
 *   await iot.start();
 */
export class DolphinIoT {
    constructor(config = {}) {
        this.config        = config;
        this.board         = new HardwareRuntime();
        this._hwCallback   = null;
        this._apiCallback  = null;
        this._app          = null;
    }

    /**
     * Register hardware logic (runs once the board is connected).
     * @param {function(gpio, adc): void} fn
     */
    hardware(fn) {
        this._hwCallback = fn;
        return this;
    }

    /**
     * Register Express API routes.
     * @param {function(app, board): void} fn
     */
    api(fn) {
        this._apiCallback = fn;
        return this;
    }

    /**
     * Connect to hardware and start the HTTP server.
     * @returns {Promise<{ app, board }>}
     */
    async start() {
        console.log('🌊 Dolphin IoT Unified Engine: Starting...');

        // 1. Connect to board
        const port = this.config.port || 'COM5';
        await this.board.connect(port);
        console.log(`🔗 Hardware linked on ${port}`);

        // 2. Run hardware callback
        if (this._hwCallback) {
            try {
                this._hwCallback(this.board.gpio, this.board.adc);
            } catch (e) {
                console.error('[DolphinIoT] Hardware callback error:', e.message);
            }
        }

        // 3. Start HTTP server (lazy import Express so it's optional)
        const serverPort = this.config.serverPort || 3000;
        let app;
        try {
            const express = (await import('express')).default;
            app = express();
            app.use(express.json());

            if (this._apiCallback) {
                this._apiCallback(app, this.board);
            }

            await new Promise((resolve) => {
                app.listen(serverPort, () => {
                    console.log(`🚀 Dolphin API running on http://localhost:${serverPort}`);
                    resolve();
                });
            });
        } catch (e) {
            if (e.code === 'ERR_MODULE_NOT_FOUND' || e.message.includes('Cannot find module')) {
                console.warn('[DolphinIoT] express not installed — skipping HTTP server.');
                console.warn('             Run: npm install express');
            } else {
                throw e;
            }
        }

        this._app = app;
        return { app, board: this.board };
    }

    /** Gracefully disconnect from the board. */
    async stop() {
        await this.board.disconnect();
        console.log('🌊 Dolphin IoT stopped.');
    }
}

/**
 * 🐬 Dolphin Hardware — Main Entry Point
 *
 * Exports:
 *   - Board           : Singleton HardwareRuntime instance (ready to .connect())
 *   - HardwareRuntime : Class for creating custom instances
 *   - DolphinAbsolute : Bytecode compile + upload pipeline
 *   - DolphinNative   : Alias for HardwareRuntime (back-compat)
 *   - setupBoard      : One-command firmware flash (no Arduino IDE needed)
 */

export { HardwareRuntime, Board } from './core/HardwareRuntime.js';
export { DolphinAbsolute }        from './core/DolphinAbsolute.js';
export { JSToCpp }                from './compiler/JSToCpp.js';
export { BoardCompiler }          from './compiler/BoardCompiler.js';
export { getBoard, listBoards, BOARDS } from './compiler/boards.js';
export { setupBoard, detectTools, downloadFirmware } from './core/FirmwareFlasher.js';

// Back-compat alias
export { HardwareRuntime as DolphinNative } from './core/HardwareRuntime.js';

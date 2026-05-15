'use strict';

/**
 * Board configs — compiler flags, toolchain paths, flash commands
 * 
 * Each board defines:
 *   - name        : display name
 *   - mcu         : microcontroller ID
 *   - fqbn        : Arduino CLI Fully Qualified Board Name
 *   - toolchain   : 'arduino-cli' | 'esptool' | 'arm-gcc'
 *   - flashTool   : flashing method
 *   - extensions  : C++ file extensions
 */

const BOARDS = {

    // ── Arduino Uno ──────────────────────────────────────────────────────────
    'uno': {
        name:       'Arduino Uno',
        mcu:        'atmega328p',
        fqbn:       'arduino:avr:uno',
        toolchain:  'arduino-cli',
        flashTool:  'arduino-cli',
        protocol:   'arduino',
        baud:       115200,
        extensions: { source: '.cpp', header: '.h', binary: '.hex' },
        notes:      'Requires arduino-cli installed',
    },

    // ── Arduino Mega ─────────────────────────────────────────────────────────
    'mega': {
        name:       'Arduino Mega 2560',
        mcu:        'atmega2560',
        fqbn:       'arduino:avr:mega',
        toolchain:  'arduino-cli',
        flashTool:  'arduino-cli',
        protocol:   'wiring',
        baud:       115200,
        extensions: { source: '.cpp', header: '.h', binary: '.hex' },
    },

    // ── ESP32 ─────────────────────────────────────────────────────────────────
    'esp32': {
        name:       'ESP32',
        mcu:        'esp32',
        fqbn:       'esp32:esp32:esp32',
        toolchain:  'arduino-cli',
        flashTool:  'esptool',
        protocol:   'esp32',
        baud:       921600,
        extensions: { source: '.cpp', header: '.h', binary: '.bin' },
        extra: {
            partitionScheme: 'default',
            flashMode:       'dio',
            flashFreq:       '80m',
        },
    },

    // ── ESP8266 ───────────────────────────────────────────────────────────────
    'esp8266': {
        name:       'ESP8266 (NodeMCU)',
        mcu:        'esp8266',
        fqbn:       'esp8266:esp8266:nodemcuv2',
        toolchain:  'arduino-cli',
        flashTool:  'esptool',
        protocol:   'esp8266',
        baud:       115200,
        extensions: { source: '.cpp', header: '.h', binary: '.bin' },
    },

    // ── Raspberry Pi Pico (RP2040) ────────────────────────────────────────────
    'pico': {
        name:       'Raspberry Pi Pico',
        mcu:        'rp2040',
        fqbn:       'rp2040:rp2040:rpipico',
        toolchain:  'arduino-cli',
        flashTool:  'picotool',
        protocol:   'picotool',
        baud:       1200,
        extensions: { source: '.cpp', header: '.h', binary: '.uf2' },
    },

    // ── STM32 (Blue Pill) ────────────────────────────────────────────────────
    'stm32': {
        name:       'STM32 (Blue Pill)',
        mcu:        'stm32f103c8',
        fqbn:       'STMicroelectronics:stm32:GenF1:pnum=BLUEPILL_F103C8',
        toolchain:  'arduino-cli',
        flashTool:  'stlink',
        protocol:   'stlink',
        baud:       115200,
        extensions: { source: '.cpp', header: '.h', binary: '.bin' },
    },
};

function getBoard(id) {
    const board = BOARDS[id.toLowerCase()];
    if (!board) {
        const valid = Object.keys(BOARDS).join(', ');
        throw new Error(`Unknown board: "${id}". Valid boards: ${valid}`);
    }
    return board;
}

function listBoards() {
    return Object.entries(BOARDS).map(([id, b]) => ({ id, ...b }));
}

module.exports = { BOARDS, getBoard, listBoards };

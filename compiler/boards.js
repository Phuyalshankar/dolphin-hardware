/**
 * Board configurations — compiler flags, toolchain paths, flash commands.
 *
 * Each board object defines:
 *   name        Display name
 *   mcu         Microcontroller identifier
 *   fqbn        Arduino CLI Fully Qualified Board Name
 *   toolchain   'arduino-cli' | 'esptool'
 *   flashTool   Flashing method
 *   extensions  File extensions used during compilation
 */

export const BOARDS = {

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
        notes:      'Requires arduino-cli with arduino:avr core',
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
        notes:      'Requires arduino-cli with arduino:avr core',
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
        notes: 'Requires arduino-cli with esp32:esp32 core',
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
        notes:      'Requires arduino-cli with esp8266:esp8266 core',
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
        notes:      'Requires arduino-cli with rp2040:rp2040 core',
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
        notes:      'Requires STM32 support in arduino-cli',
    },
};

/**
 * Get a board config by its short ID.
 * @param {string} id  e.g. 'uno', 'esp32', 'pico'
 * @returns {object}
 * @throws {Error} if the board is not found
 */
export function getBoard(id) {
    const board = BOARDS[id.toLowerCase()];
    if (!board) {
        const valid = Object.keys(BOARDS).join(', ');
        throw new Error(`Unknown board: "${id}". Valid options: ${valid}`);
    }
    return { id: id.toLowerCase(), ...board };
}

/**
 * List all supported boards.
 * @returns {Array<object>}
 */
export function listBoards() {
    return Object.entries(BOARDS).map(([id, b]) => ({ id, ...b }));
}

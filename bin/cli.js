#!/usr/bin/env node
/**
 * Dolphin Hardware CLI — Full Compiler + Setup Pipeline
 *
 * Commands:
 *   dolphin-hw setup  <board> <port>          Flash firmware — NO Arduino IDE needed!
 *   dolphin-hw boards                          List supported boards
 *   dolphin-hw check                           Check toolchain status
 *   dolphin-hw preview <file> [board]          Transpile JS → C++ and print
 *   dolphin-hw build   <file> <board>          Compile JS → board binary
 *   dolphin-hw flash   <file> <board> <port>   Build + Flash to device
 *   dolphin-hw ports                           List connected serial devices
 */

import fs   from 'fs';
import path from 'path';

import { JSToCpp }       from '../compiler/JSToCpp.js';
import { BoardCompiler } from '../compiler/BoardCompiler.js';
import { getBoard, listBoards } from '../compiler/boards.js';

const [,, cmd, ...rawArgs] = process.argv;
const args           = rawArgs.filter((a) => !a.startsWith('--'));
const verbose        = rawArgs.includes('--verbose');
const installTools   = rawArgs.includes('--install-tools');

async function main() {
    switch (cmd) {

        // ── setup ─────────────────────────────────────────────────────────────
        // ONE command to flash firmware — Arduino IDE not needed, ever!
        case 'setup': {
            const [boardId, port] = args;
            if (!boardId || !port) {
                console.error('Usage: dolphin-hw setup <board> <port>');
                console.error('Example: dolphin-hw setup esp8266 COM5');
                console.error('Example: dolphin-hw setup esp32   /dev/ttyUSB0');
                console.error('Example: dolphin-hw setup uno     COM3');
                console.error('\nAdd --install-tools to auto-install esptool via pip.');
                process.exit(1);
            }

            const { setupBoard, detectTools } = await import('../core/FirmwareFlasher.js');

            console.log('\n🐬 Dolphin Hardware — One-Command Board Setup\n');
            console.log(`  Board : ${boardId}`);
            console.log(`  Port  : ${port}\n`);

            // Show tool status
            const tools = detectTools();
            console.log('🔍 Tool status:');
            console.log(`  esptool.py : ${tools.esptool ? '✅ found' : '❌ not found'}`);
            console.log(`  avrdude    : ${tools.avrdude ? '✅ found' : '❌ not found'}`);
            console.log();

            try {
                await setupBoard(boardId, port, { verbose, installTools, autoInstall: installTools });
                console.log('\n🎉 Board is ready! You can now use dolphin-hardware from Node.js.\n');
                console.log('Quick test:');
                console.log(`  import { Board } from 'dolphin-hardware';`);
                console.log(`  await Board.connect('${port}');`);
                console.log(`  await Board.gpio.write(2, 1);\n`);
            } catch (e) {
                console.error('\n❌ Setup failed:', e.message);
                process.exit(1);
            }
            break;
        }

        // ── boards ────────────────────────────────────────────────────────────
        case 'boards': {
            console.log('\n🐬 Supported Boards:\n');
            console.log(`  ${'ID'.padEnd(12)} ${'Name'.padEnd(30)} FQBN`);
            console.log('  ' + '─'.repeat(74));
            listBoards().forEach((b) => {
                console.log(`  ${b.id.padEnd(12)} ${b.name.padEnd(30)} ${b.fqbn}`);
            });
            console.log();
            break;
        }

        // ── check ─────────────────────────────────────────────────────────────
        case 'check': {
            console.log('\n🔍 Toolchain Check:\n');

            // esptool (for ESP boards — the only requirement for most users)
            const { detectTools, FIRMWARE_FILES } = await import('../core/FirmwareFlasher.js');
            const tools = detectTools();

            console.log('  ESP boards (esp8266, esp32):');
            if (tools.esptool) {
                console.log('    ✅ esptool.py  — available');
            } else {
                console.log('    ❌ esptool.py  — not found');
                console.log('       Install:  pip install esptool');
                console.log('       Or run:   dolphin-hw setup esp8266 <port> --install-tools');
            }
            console.log();
            console.log('  AVR boards (uno, mega):');
            if (tools.avrdude) {
                console.log('    ✅ avrdude     — available');
            } else {
                console.log('    ❌ avrdude     — not found');
                console.log('       Windows: winget install avrdudes.avrdude');
                console.log('       macOS:   brew install avrdude');
                console.log('       Linux:   sudo apt install avrdude');
            }

            console.log();
            console.log('  JS → C++ compile (optional, only for dolphin-hw build/flash):');
            const cli = BoardCompiler.checkArduinoCLI();
            if (cli.ok) {
                console.log(`    ✅ arduino-cli — ${cli.version}`);
            } else {
                console.log('    ⚠️  arduino-cli — not found (not needed for dolphin-hw setup)');
            }
            console.log();
            break;
        }

        // ── preview ───────────────────────────────────────────────────────────
        case 'preview': {
            const [file, boardId = 'uno'] = args;
            if (!file) {
                console.error('Usage: dolphin-hw preview <file.js> [board]');
                process.exit(1);
            }
            const src   = readSource(file);
            const board = getBoard(boardId);
            const cpp   = new JSToCpp(board).transpile(src);

            console.log(`\n// ── Generated C++ for ${board.name} ──────────────────────\n`);
            console.log(cpp);
            console.log('\n// ──────────────────────────────────────────────────────────\n');
            break;
        }

        // ── build ─────────────────────────────────────────────────────────────
        case 'build': {
            const [file, boardId = 'uno'] = args;
            if (!file) {
                console.error('Usage: dolphin-hw build <file.js> <board>');
                process.exit(1);
            }
            requireArduinoCLI();

            const src     = readSource(file);
            const board   = getBoard(boardId);
            const cpp     = new JSToCpp(board).transpile(src);
            const outCpp  = path.resolve(file).replace(/\.js$/, '.generated.cpp');
            fs.writeFileSync(outCpp, cpp, 'utf8');
            console.log(`[DolphinHW] C++ written to: ${outCpp}`);

            const compiler = new BoardCompiler(board);
            try {
                const result = await compiler.compile(cpp, { verbose });
                console.log(`[DolphinHW] Binary: ${result.binaryPath}`);
            } finally {
                if (!verbose) compiler.cleanup();
            }
            break;
        }

        // ── flash ─────────────────────────────────────────────────────────────
        case 'flash': {
            const [file, boardId, port] = args;
            if (!file || !boardId || !port) {
                console.error('Usage: dolphin-hw flash <file.js> <board> <port>');
                console.error('Example: dolphin-hw flash blink.js uno COM3');
                process.exit(1);
            }
            requireArduinoCLI();

            console.log('\n🐬 Dolphin Hardware — Build & Flash Pipeline\n');
            console.log(`  Source : ${file}`);
            console.log(`  Board  : ${boardId}`);
            console.log(`  Port   : ${port}\n`);

            console.log('Step 1/3  JS → C++ transpile...');
            const src    = readSource(file);
            const board  = getBoard(boardId);
            const cpp    = new JSToCpp(board).transpile(src);
            const outCpp = path.resolve(file).replace(/\.js$/, '.generated.cpp');
            fs.writeFileSync(outCpp, cpp, 'utf8');
            console.log(`          ✅ Generated: ${outCpp}\n`);

            console.log('Step 2/3  Compiling with arduino-cli...');
            const compiler = new BoardCompiler(board);
            const result   = await compiler.compile(cpp, { verbose });
            console.log(`          ✅ Binary ready (${(result.size / 1024).toFixed(1)} KB)\n`);

            console.log(`Step 3/3  Flashing to ${port}...`);
            await compiler.flash(port, result.binaryPath, { verbose });
            console.log('          ✅ Done!\n');
            console.log('🎉 Your JS is now running on the board!\n');
            if (!verbose) compiler.cleanup();
            break;
        }

        // ── ports ─────────────────────────────────────────────────────────────
        case 'ports': {
            let portList = [];
            try {
                const { HardwareRuntime } = await import('../core/HardwareRuntime.js');
                portList = await HardwareRuntime.listPorts();
            } catch (e) {
                console.error('Error listing ports:', e.message);
                process.exit(1);
            }
            if (!portList.length) {
                console.log('\nNo serial devices found.\n');
            } else {
                console.log('\nAvailable ports:\n');
                portList.forEach((p) =>
                    console.log(`  ${p.path.padEnd(16)} ${p.manufacturer || ''}`)
                );
                console.log();
            }
            break;
        }

        // ── help ──────────────────────────────────────────────────────────────
        default: {
            console.log(`
   🐬 \x1b[1m\x1b[35mDOLPHIN HARDWARE CLI\x1b[0m  v2.1
   \x1b[90mArduino IDE? Never needed.\x1b[0m

   \x1b[1mSETUP (no Arduino IDE needed):\x1b[0m
     \x1b[32msetup\x1b[0m   <board> <port>          Flash firmware automatically
       \x1b[90mdolphin-hw setup esp8266 COM5\x1b[0m
       \x1b[90mdolphin-hw setup esp32   /dev/ttyUSB0\x1b[0m
       \x1b[90mdolphin-hw setup uno     COM3\x1b[0m
       \x1b[90mdolphin-hw setup esp8266 COM5 --install-tools  # auto-install esptool\x1b[0m

   \x1b[1mCOMPILER COMMANDS (optional, needs arduino-cli):\x1b[0m
     \x1b[32mpreview\x1b[0m <file.js> [board]        Show generated C++
     \x1b[32mbuild\x1b[0m   <file.js> <board>        Compile JS → binary
     \x1b[32mflash\x1b[0m   <file.js> <board> <port> Compile + Flash

   \x1b[1mUTILITIES:\x1b[0m
     \x1b[32mboards\x1b[0m                           List supported boards
     \x1b[32mcheck\x1b[0m                            Check all tools
     \x1b[32mports\x1b[0m                            List serial ports

   \x1b[1mBOARDS:\x1b[0m  \x1b[90muno · mega · esp32 · esp8266 · pico · stm32\x1b[0m
   \x1b[1mFLAGS:\x1b[0m   \x1b[90m--verbose · --install-tools\x1b[0m
`);
        }
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function readSource(file) {
    const abs = path.resolve(file);
    if (!fs.existsSync(abs)) {
        console.error(`File not found: ${abs}`);
        process.exit(1);
    }
    return fs.readFileSync(abs, 'utf8');
}

function requireArduinoCLI() {
    const check = BoardCompiler.checkArduinoCLI();
    if (!check.ok) {
        console.error('❌ arduino-cli not found.');
        console.error('   This command needs arduino-cli for JS→C++ compilation.');
        console.error('   To just flash firmware without compiling, use:');
        console.error('     dolphin-hw setup <board> <port>');
        process.exit(1);
    }
}

main().catch((e) => {
    console.error('\n❌ ' + e.message);
    if (verbose) console.error(e.stack);
    process.exit(1);
});

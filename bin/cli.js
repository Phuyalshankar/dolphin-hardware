#!/usr/bin/env node
'use strict';

/**
 * Dolphin Hardware CLI — Full Compiler Pipeline
 *
 * Commands:
 *   dolphin-hw boards               List supported boards
 *   dolphin-hw build <file> <board> Transpile JS → C++ → binary
 *   dolphin-hw flash <file> <board> <port>  Build + Flash to device
 *   dolphin-hw preview <file>       Show generated C++ without compiling
 *   dolphin-hw ports                List connected serial devices
 *   dolphin-hw check                Check toolchain (arduino-cli, esptool)
 */

const fs   = require('fs');
const path = require('path');

// Compiler modules (no serial dependency)
const { JSToCpp }       = require('../compiler/JSToCpp');
const { BoardCompiler } = require('../compiler/BoardCompiler');
const { getBoard, listBoards } = require('../compiler/boards');
// HardwareRuntime is lazy-loaded only when needed (requires serialport)

const [,, cmd, ...rawArgs] = process.argv;
// Extract flags and positional arguments
const args = rawArgs.filter(a => !a.startsWith('--'));
const verbose = rawArgs.includes('--verbose');

async function main() {
    switch (cmd) {

        // ── boards ───────────────────────────────────────────────────────────
        case 'boards': {
            console.log('\n🐬 Supported Boards:\n');
            console.log(`  ${'ID'.padEnd(12)} ${'Name'.padEnd(28)} FQBN`);
            console.log('  ' + '─'.repeat(70));
            listBoards().forEach(b => {
                console.log(`  ${b.id.padEnd(12)} ${b.name.padEnd(28)} ${b.fqbn}`);
            });
            console.log();
            break;
        }

        // ── check ────────────────────────────────────────────────────────────
        case 'check': {
            console.log('\n🔍 Toolchain Check:\n');
            const r = BoardCompiler.checkArduinoCLI();
            if (r.ok) {
                console.log(`  ✅ arduino-cli: ${r.version}`);
            } else {
                console.log(`  ❌ arduino-cli: NOT FOUND`);
                console.log(`     Install: https://arduino.github.io/arduino-cli/`);
                console.log(`     Windows: winget install ArduinoSA.CLI`);
            }
            console.log();
            break;
        }

        // ── preview ──────────────────────────────────────────────────────────
        case 'preview': {
            const [file, boardId = 'uno'] = args;
            if (!file) { console.error('Usage: dolphin-hw preview <file.js> [board]'); process.exit(1); }

            const src  = fs.readFileSync(path.resolve(file), 'utf8');
            const board = getBoard(boardId);
            const cpp  = new JSToCpp(board).transpile(src);

            console.log(`\n// ── Generated C++ for ${board.name} ──────────────────────\n`);
            console.log(cpp);
            console.log(`\n// ─────────────────────────────────────────────────────────\n`);
            break;
        }

        // ── build ────────────────────────────────────────────────────────────
        case 'build': {
            const [file, boardId = 'uno'] = args;
            if (!file) { console.error('Usage: dolphin-hw build <file.js> <board>'); process.exit(1); }

            // Check arduino-cli
            const check = BoardCompiler.checkArduinoCLI();
            if (!check.ok) {
                console.error('❌ arduino-cli not found. Run: dolphin-hw check');
                process.exit(1);
            }

            const src    = fs.readFileSync(path.resolve(file), 'utf8');
            const board  = getBoard(boardId);
            const cpp    = new JSToCpp(board).transpile(src);

            // Save generated C++ alongside source (for inspection)
            const outCpp = path.resolve(file).replace(/\.js$/, '.generated.cpp');
            fs.writeFileSync(outCpp, cpp, 'utf8');
            console.log(`[DolphinHW] C++ written to: ${outCpp}`);

            const compiler = new BoardCompiler(board);
            try {
                const result = await compiler.compile(cpp, { verbose });
                console.log(`[DolphinHW] Binary: ${result.binaryPath}`);
            } finally {
                // Don't cleanup — user might want to inspect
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

            const check = BoardCompiler.checkArduinoCLI();
            if (!check.ok) {
                console.error('❌ arduino-cli not found. Run: dolphin-hw check');
                process.exit(1);
            }

            console.log('\n🐬 Dolphin Hardware — Build & Flash Pipeline\n');
            console.log(`  Source : ${file}`);
            console.log(`  Board  : ${boardId}`);
            console.log(`  Port   : ${port}`);
            console.log();

            // Step 1: JS → C++
            console.log('Step 1/3  JS → C++ transpile...');
            const src   = fs.readFileSync(path.resolve(file), 'utf8');
            const board = getBoard(boardId);
            const cpp   = new JSToCpp(board).transpile(src);

            // Save generated C++ for inspection
            const outCpp = path.resolve(file).replace(/\.js$/, '.generated.cpp');
            fs.writeFileSync(outCpp, cpp, 'utf8');
            console.log(`          ✅ Generated: ${outCpp}\n`);

            // Step 2: C++ → Binary
            console.log('Step 2/3  Compiling with arduino-cli...');
            const compiler = new BoardCompiler(board);
            const result   = await compiler.compile(cpp, { verbose });
            console.log(`          ✅ Binary ready (${(result.size/1024).toFixed(1)} KB)\n`);

            // Step 3: Flash
            console.log(`Step 3/3  Flashing to ${port}...`);
            await compiler.flash(port, result.binaryPath);
            console.log(`          ✅ Done!\n`);

            console.log('🎉 Your JS is now running on the board!\n');
            break;
        }

        // ── ports ─────────────────────────────────────────────────────────────
        case 'ports': {
            let portList = [];
            try {
                const { HardwareRuntime } = require('../core/HardwareRuntime');
                portList = await HardwareRuntime.listPorts();
            } catch {
                console.error('serialport not installed. Run: npm install inside dolphin-hardware/');
                process.exit(1);
            }
            if (!portList.length) {
                console.log('No devices found.');
            } else {
                console.log('\nAvailable ports:');
                portList.forEach(p => console.log(`  ${p.path}  ${p.manufacturer || ''}`));
                console.log();
            }
            break;
        }

        // ── help ──────────────────────────────────────────────────────────────
        default: {
            console.log(`
   🐬 \x1b[1m\x1b[35mDOLPHIN HARDWARE CLI\x1b[0m
   \x1b[90mJS to Binary Pipeline • Zero C++ Boilerplate\x1b[0m

   \x1b[1mCOMMANDS:\x1b[0m
     \x1b[32mboards\x1b[0m                      List supported boards
     \x1b[32mcheck\x1b[0m                       Check toolchain status
     \x1b[32mpreview\x1b[0m <file> [board]      Transpile & show C++
     \x1b[32mbuild\x1b[0m   <file> <board>      Compile JS to board binary
     \x1b[32mflash\x1b[0m   <file> <board> <p>  Build + Flash to device
     \x1b[32mports\x1b[0m                       List connected serial ports

   \x1b[1mBOARDS:\x1b[0m
     \x1b[90muno · mega · esp32 · esp8266 · pico · stm32\x1b[0m

   \x1b[1mPIPELINE:\x1b[0m
     \x1b[90mJS Source → C++ Transpile → Native Binary → Hardware Flash\x1b[0m
`);
        }
    }
}

main().catch(e => { console.error('\n❌ ' + e.message); process.exit(1); });
